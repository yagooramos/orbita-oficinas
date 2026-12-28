/**
 * /office/*: what the page does with the office's own sessions. Every route
 * needs the page's key, because each one runs, steers or reads a Claude Code
 * session on this computer.
 *
 * Errors are { error: <code> }, which the page puts into words.
 */
import { stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { isMode, officeError } from './manager.js'

export const PROMPT_MAX = 100_000
const RECENT_MAX = 50
/** The start of a long conversation stays in Claude Code's own file. */
const HISTORY_MAX = 2000
const SESSION_ID = /^[\w-]{1,80}$/
/** A model's name goes on a command line: nothing that could read as an option. */
const MODEL = /^[a-z0-9][\w.:[\]/@-]{0,99}$/i
const STATUS = {
  'folder-missing': 400, 'empty-prompt': 400, 'too-long': 400, 'bad-mode': 400, 'bad-model': 400,
  'no-key': 409, 'unknown-session': 404, 'untrusted-folder': 409, 'session-open': 409, 'session-ended': 409,
}

async function isFolder(path) {
  try { return (await stat(path)).isDirectory() } catch { return false }
}

/** The folder somebody typed, in full: `~` is theirs, and a relative path means nothing here. */
async function folderFrom(typed) {
  if (typeof typed !== 'string' || !typed.trim()) throw officeError('folder-missing')
  // Windows copies a path with quotes around it
  const path = typed.trim().replace(/^"(.*)"$/, '$1').replace(/^~(?=$|[\\/])/, () => homedir())
  if (!isAbsolute(path) || !await isFolder(path)) throw officeError('folder-missing')
  return resolve(path)
}

function promptFrom(text, { optional = false } = {}) {
  if (text === undefined && optional) return ''
  if (typeof text !== 'string' || (!text.trim() && !optional)) throw officeError('empty-prompt')
  if (text.length > PROMPT_MAX) throw officeError('too-long')
  return text
}

/**
 * @param {import('express').Express} app
 * @param {{
 *   requireUi: Function,
 *   manager: ReturnType<import('./manager.js').createSessionManager>,
 *   conversations: ReturnType<import('./conversation.js').createConversations>,
 *   prefs: ReturnType<import('./prefs.js').createPrefs>,
 *   sdk: { listSessions: Function, getSessionInfo: Function, getSessionMessages: Function },
 *   models: { list: () => object[], pick: (...wanted: (string | undefined)[]) => string },
 *   hasKey: () => boolean,
 *   externals: () => { id: string, cwd?: string }[],
 * }} deps `externals`: the sessions open outside the office
 */
export function mountOfficeSessions(app, { requireUi, manager, conversations, prefs, sdk, models, hasKey, externals }) {
  const isOpen = id => externals().some(s => s.id === id) || (manager.get(id) && manager.get(id).state !== 'failed')

  const route = handler => async (req, res) => {
    try {
      await handler(req, res)
    } catch (err) {
      const status = STATUS[err.code]
      // Never the message of an unknown failure in the log: it may quote what was said
      if (!status) console.error(`[office] ${req.method} ${req.route.path} failed (${err.code ?? err.name})`)
      res.status(status ?? 500).json({ error: status ? err.code : 'error', ...err.details })
    }
  }

  app.post('/office/sessions', requireUi, route(async (req, res) => {
    const { cwd, prompt, model, mode = 'ask', resume, fork, trust } = req.body ?? {}
    if (!hasKey()) throw officeError('no-key')
    const text = promptFrom(prompt, { optional: !!resume })
    if (!isMode(mode)) throw officeError('bad-mode')
    if (model !== undefined && (typeof model !== 'string' || !MODEL.test(model))) throw officeError('bad-model')

    let saved
    if (resume !== undefined) {
      if (typeof resume !== 'string' || !SESSION_ID.test(resume)) throw officeError('unknown-session')
      if (fork !== true && isOpen(resume)) throw officeError('session-open')
      saved = await sdk.getSessionInfo(resume)
      if (!saved) throw officeError('unknown-session')
    }
    // A conversation goes on in the folder it belongs to: Claude Code looks for it there
    const folder = await folderFrom(saved?.cwd ?? cwd)
    if (!prefs.isTrusted(folder)) {
      if (trust !== true) throw Object.assign(officeError('untrusted-folder'), { details: { cwd: folder } })
      prefs.trust(folder)
    }
    prefs.used(folder)

    const history = saved ? await sdk.getSessionMessages(resume, { dir: folder }) : []
    const sharedFolder = [...externals(), ...manager.list().filter(s => s.state !== 'failed')].some(s => s.cwd && prefs.sameFolder(s.cwd, folder))
    if (saved && fork !== true) conversations.forget(resume)
    const { sessionId } = manager.start({ cwd: folder, prompt: text, title: saved?.summary, model: models.pick(model, saved?.model), mode, resume, fork: fork === true })
    conversations.load(sessionId, history.slice(-HISTORY_MAX))
    res.status(201).json({ sessionId, sharedFolder })
  }))

  app.get('/office/sessions', requireUi, route((_req, res) => {
    res.json({ sessions: manager.list(), recentFolders: prefs.recentFolders(), models: models.list() })
  }))

  app.get('/office/recent', requireUi, route(async (_req, res) => {
    const before = new Map(prefs.open().map(s => [s.sessionId, s]))
    const saved = (await sdk.listSessions({ limit: RECENT_MAX + manager.list().length + externals().length })).filter(s => !isOpen(s.sessionId))
    const wasOpen = s => before.has(s.sessionId)
    const sorted = [...saved].sort((a, b) => Number(wasOpen(b)) - Number(wasOpen(a)) || b.lastModified - a.lastModified).slice(0, RECENT_MAX)
    res.json({
      sessions: await Promise.all(sorted.map(async ({ sessionId, summary, cwd, lastModified }) => ({
        sessionId, title: summary, cwd, lastModified,
        folderExists: !!cwd && await isFolder(cwd),
        ...(before.has(sessionId) ? { wasOpen: true, mode: before.get(sessionId).mode, model: before.get(sessionId).model } : {}),
      }))),
    })
  }))

  app.get('/office/sessions/:id/conversation', requireUi, route((req, res) => {
    if (!manager.get(req.params.id)) throw officeError('unknown-session')
    res.json({ items: conversations.items(req.params.id) })
  }))

  app.post('/office/sessions/:id/messages', requireUi, route((req, res) => {
    if (!manager.get(req.params.id)) throw officeError('unknown-session')
    res.json(manager.send(req.params.id, promptFrom(req.body?.text)))
  }))

  app.post('/office/sessions/:id/interrupt', requireUi, route(async (req, res) => {
    await manager.interrupt(req.params.id)
    res.status(204).end()
  }))

  app.post('/office/sessions/:id/mode', requireUi, route(async (req, res) => {
    await manager.setMode(req.params.id, req.body?.mode)
    res.status(204).end()
  }))

  app.delete('/office/sessions/:id', requireUi, route(async (req, res) => {
    await manager.close(req.params.id)
    res.status(204).end()
  }))
}

/** Where the preferences live, beside the office's other files. */
export const prefsFile = officeHome => join(officeHome, 'office-sessions.json')
