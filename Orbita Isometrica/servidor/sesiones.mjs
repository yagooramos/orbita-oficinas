// Las sesiones que abre la oficina: las empieza, les escribe, las interrumpe y las cierra, y convierte sus permisos,
// preguntas y planes en peticiones de la lista. No sabe nada de la página ni de qué IA hay detrás de cada una.
//
// Nada se aprueba sin una decisión tuya: si algo falla con una petición, la respuesta es que no.
// Procede de Claude Office, de W17ant (MIT). La licencia está en LICENSE-Claude-Office.
import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import { entornoLimpio } from './ias/programas.mjs'
import { requestCard, requestDecision, requestSummary } from './tarjetas.mjs'

/** The office's modes, in Claude Code's words. The one that skips every permission is not among them. `read` and `own` are for the AIs that cannot ask. */
const PERMISSION_MODES = new Map([['ask', 'default'], ['edits', 'acceptEdits'], ['plan', 'plan'], ['auto', 'auto'], ['read', 'read'], ['own', 'own']])
const MODES = new Map(Array.from(PERMISSION_MODES, ([mode, permissionMode]) => [permissionMode, mode]))
/** The rest of what a session does is read from its messages. */
const HOOKS = ['SubagentStart', 'SubagentStop']
const TITLE_MAX = 80
const STDERR_MAX = 2000
const WITHDRAWN = { behavior: 'deny', message: 'The request was withdrawn before it was answered.' }

/** @typedef {'ask' | 'edits' | 'plan' | 'auto' | 'read' | 'own'} Mode */
/** @typedef {{ sessionId: string, ia: string, cwd: string, title?: string, model?: string, mode: Mode, state: 'starting' | 'running' | 'idle' | 'closed' | 'failed', apiKeySource?: string, error?: string, replaces?: string }} OfficeSession */

/** An error with a code the routes answer with. */
export const officeError = code => Object.assign(new Error(code), { code })

export const isMode = mode => PERMISSION_MODES.has(mode)

function permissionModeOf(mode) {
  const permissionMode = PERMISSION_MODES.get(mode)
  if (!permissionMode) throw officeError('bad-mode')
  return permissionMode
}

/** What the SDK reads the user's messages from: open until close(). */
function inbox() {
  const waiting = []
  let wake = () => {}
  let open = true
  return {
    push(message) { waiting.push(message); wake() },
    close() { open = false; wake() },
    async *[Symbol.asyncIterator]() {
      while (open) {
        if (waiting.length) yield waiting.shift()
        else await new Promise(resolve => { wake = resolve })
      }
    },
  }
}

/** Does this message of the SDK mean Claude is at work in the main conversation? */
const showsWork = m => !m.parent_tool_use_id && (m.type === 'stream_event' || m.type === 'assistant' || (m.type === 'system' && m.subtype === 'init'))

/**
 * @param {{
 *   queryOf: (ia: string) => Function,
 *   store: { create: Function, settle: Function },
 *   onHook?: (payload: object) => void,
 *   onMessage?: (sessionId: string, message: object) => void,
 *   onChange?: (session: OfficeSession) => void,
 *   onSent?: (sessionId: string, message: { id: string, text: string, queued: boolean }) => void,
 *   onModels?: (ia: string, models: object[]) => void,
 *   env?: Record<string, string | undefined>,
 *   uuid?: () => string,
 * }} deps
 */
export function createSessionManager({ queryOf, store, onHook = () => {}, onMessage = () => {}, onChange = () => {}, onSent = () => {}, onModels = () => {}, env = process.env, uuid = randomUUID }) {
  /** sessionId -> { info, query, inbox, requests, stderr, closing } */
  const live = new Map()
  /** The AIs that already said which models they have */
  const askedModels = new Set()

  // The marks tell the hook of the terminals, this office's and the older one's, to leave these sessions alone
  const sessionEnv = { ...entornoLimpio(env), ORBITA_SESION: '1', AGENT_OFFICE_SESSION: '1' }

  /** A listener's failure is ours, never Claude Code's. */
  function tell(listener, ...args) {
    try { listener(...args) } catch (err) { console.error(`[office] a listener failed: ${err?.message ?? err}`) }
  }

  function entryOf(sessionId) {
    const entry = live.get(sessionId)
    if (!entry) throw officeError('unknown-session')
    return entry
  }
  function runningOf(sessionId) {
    const entry = entryOf(sessionId)
    if (entry.info.state === 'failed') throw officeError('session-ended')
    return entry
  }

  function change(entry, fields) {
    if (Object.entries(fields).every(([key, value]) => entry.info[key] === value)) return
    Object.assign(entry.info, fields)
    tell(onChange, entry.info)
  }

  const hook = (entry, name, fields) => tell(onHook, { hook_event_name: name, session_id: entry.info.sessionId, cwd: entry.info.cwd, ...fields })

  function withdrawAll(entry) {
    for (const id of Array.from(entry.requests)) store.settle(id)
  }

  /** Claude Code asks: the answer is whatever becomes of the request in the store. */
  function ask(entry, toolName, input, options) {
    const { signal, suggestions } = options
    return new Promise(resolve => {
      if (signal?.aborted) return resolve(WITHDRAWN)
      let id = null
      const withdraw = () => { if (id) store.settle(id) }
      try {
        const { info } = entry
        ;({ permission: { id } } = store.create({
          origin: 'office',
          sessionId: info.sessionId,
          cwd: info.cwd,
          project: basename(info.cwd) || info.cwd,
          sessionTitle: info.title,
          toolName,
          summary: requestSummary(toolName, input),
          ...requestCard(toolName, input),
          suggestions,
          permissionMode: PERMISSION_MODES.get(info.mode),
          defaultToNo: options.defaultToNo,
          suppressRemember: options.suppressAlwaysAllowRule,
          agentId: options.agentID,
          onSettled(_record, answer) {
            entry.requests.delete(id)
            signal?.removeEventListener('abort', withdraw)
            resolve((answer && requestDecision(toolName, input, suggestions, answer)) ?? WITHDRAWN)
          },
        }))
        entry.requests.add(id)
        signal?.addEventListener('abort', withdraw, { once: true })
      } catch (err) {
        console.error(`[office] a request could not be shown: ${err?.message ?? err}`)
        resolve({ behavior: 'deny', message: 'The office could not show the request.' })
      }
    })
  }

  /** /clear goes on in a new conversation, under a new id: the old session leaves and another takes its place. */
  function rename(entry, sessionId) {
    const { info } = entry
    withdrawAll(entry)
    live.delete(info.sessionId)
    hook(entry, 'SessionEnd', { reason: 'clear' })
    tell(onChange, { ...info, state: 'closed' })
    entry.info = { ...info, sessionId, replaces: info.sessionId }
    live.set(sessionId, entry)
    hook(entry, 'SessionStart', { source: 'clear' })
  }

  function accept(entry, message) {
    if (message.type === 'system' && message.subtype === 'init' && message.session_id && message.session_id !== entry.info.sessionId) {
      rename(entry, message.session_id)
      tell(onChange, entry.info)
    }
    if (message.type === 'system' && message.subtype === 'init') change(entry, { state: 'running', apiKeySource: message.apiKeySource })
    else if (message.type === 'result') change(entry, { state: 'idle' })
    else if (showsWork(message)) change(entry, { state: 'running' })
    if (message.type === 'system' && MODES.has(message.permissionMode)) change(entry, { mode: MODES.get(message.permissionMode) })
    tell(onMessage, entry.info.sessionId, message)
  }

  function fail(entry, err) {
    if (entry.closing) return
    entry.inbox.close()
    withdrawAll(entry)
    const error = [err?.message, entry.stderr.trim()].filter(Boolean).join('\n')
    change(entry, { state: 'failed', ...(error ? { error } : {}) })
  }

  async function follow(entry) {
    try {
      for await (const message of entry.query) accept(entry, message)
      fail(entry)
    } catch (err) {
      fail(entry, err)
    }
  }

  async function learnModels(entry) {
    const { ia } = entry.info
    if (askedModels.has(ia) || !entry.query.supportedModels) return
    askedModels.add(ia)
    try {
      tell(onModels, ia, await entry.query.supportedModels())
    } catch {
      askedModels.delete(ia)
    }
  }

  function write(entry, text, queued) {
    const id = uuid()
    entry.inbox.push({ type: 'user', uuid: id, parent_tool_use_id: null, message: { role: 'user', content: text } })
    tell(onSent, entry.info.sessionId, { id, text, queued })
    return id
  }

  function shut(entry) {
    entry.closing = true
    withdrawAll(entry)
    entry.inbox.close()
    try { entry.query?.close() } catch { /* already gone */ }
  }

  return {
    /**
     * Opens a session. `resume` goes on with an earlier conversation, or with
     * `fork` copies it; only then may the prompt be empty. A session that
     * cannot be opened comes back as `failed`.
     * @param {{ ia: string, cwd: string, prompt: string, title?: string, model?: string, mode?: Mode, resume?: string, fork?: boolean }} options
     * @returns {OfficeSession}
     */
    start({ ia, cwd, prompt, title, model, mode = 'ask', resume, fork = false }) {
      const permissionMode = permissionModeOf(mode)
      const keepsId = !!resume && !fork
      if (keepsId && live.has(resume) && live.get(resume).info.state !== 'failed') throw officeError('session-open')
      const sessionId = keepsId ? resume : uuid()
      const text = prompt?.trim() ? prompt : ''
      const entry = {
        info: {
          sessionId, ia, cwd, mode, state: text ? 'starting' : 'idle',
          title: title || text.trim().split('\n')[0].slice(0, TITLE_MAX) || undefined,
          ...(model ? { model } : {}),
        },
        inbox: inbox(), requests: new Set(), stderr: '', closing: false, query: null,
      }
      live.set(sessionId, entry)
      if (text) write(entry, text, false)
      hook(entry, 'SessionStart', { source: resume ? 'resume' : 'startup' })
      tell(onChange, entry.info)
      try {
        entry.query = queryOf(ia)({
          prompt: entry.inbox,
          options: {
            cwd,
            permissionMode,
            ...(model ? { model } : {}),
            ...(resume ? { resume } : {}),
            ...(keepsId ? {} : { sessionId }),
            ...(fork && resume ? { forkSession: true } : {}),
            env: sessionEnv,
            hooks: Object.fromEntries(HOOKS.map(name => [name, [{ hooks: [async payload => { tell(onHook, { ...payload, session_id: entry.info.sessionId }); return {} }] }]])),
            canUseTool: (toolName, input, options) => ask(entry, toolName, input, options),
            stderr: data => { entry.stderr = (entry.stderr + data).slice(-STDERR_MAX) },
          },
        })
        void follow(entry)
        void learnModels(entry)
      } catch (err) {
        fail(entry, err)
      }
      return entry.info
    },

    /** Writes to a session. `queued`: it is busy, and will read it when it can. */
    send(sessionId, text) {
      const entry = runningOf(sessionId)
      const queued = entry.info.state !== 'idle'
      const id = write(entry, text, queued)
      if (!queued) change(entry, { state: 'running' })
      return { id, queued }
    },

    async interrupt(sessionId) {
      await runningOf(sessionId).query.interrupt()
    },

    async setMode(sessionId, mode) {
      const permissionMode = permissionModeOf(mode)
      const entry = runningOf(sessionId)
      await entry.query.setPermissionMode(permissionMode)
      change(entry, { mode })
    },

    async close(sessionId) {
      const entry = entryOf(sessionId)
      shut(entry)
      live.delete(sessionId)
      hook(entry, 'SessionEnd', { reason: 'other' })
      change(entry, { state: 'closed' })
    },

    get: sessionId => live.get(sessionId)?.info,
    list: () => Array.from(live.values(), entry => entry.info),

    /** The office stops: close every session, without a word, so that it still knows which ones were open. */
    async shutdown() {
      for (const entry of live.values()) shut(entry)
      live.clear()
    },
  }
}
