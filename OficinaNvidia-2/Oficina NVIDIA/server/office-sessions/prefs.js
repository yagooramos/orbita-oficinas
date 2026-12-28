/**
 * What the office remembers about its own sessions between runs, in
 * <office home>/office-sessions.json: the folders used and trusted, the
 * sessions that were open and the models of the account. No conversation:
 * Claude Code already keeps those.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const RECENT_MAX = 12
const OPEN_MAX = 50

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v)
const strings = v => Array.isArray(v) ? v.filter(s => typeof s === 'string' && s) : []
const objects = v => Array.isArray(v) ? v.filter(isObject) : []

/**
 * @typedef {{ sessionId: string, cwd: string, mode: string, model?: string }} OpenSession
 * @param {{ file: string, platform?: NodeJS.Platform }} options
 */
export function createPrefs({ file, platform = process.platform }) {
  const saved = read()
  let recentFolders = strings(saved.recentFolders)
  const trustedFolders = strings(saved.trustedFolders)
  /** @type {OpenSession[]} */
  let open = objects(saved.open).filter(s => typeof s.sessionId === 'string' && typeof s.cwd === 'string')
  let models = objects(saved.models)

  /** One folder has one name, except on Windows, where the letter case is only looks. */
  const sameFolder = (a, b) => platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b

  function read() {
    let text
    try { text = readFileSync(file, 'utf8') } catch { return {} }
    try {
      const parsed = JSON.parse(text)
      if (isObject(parsed)) return parsed
    } catch { /* told below */ }
    console.warn(`[office] ${file} is damaged: starting afresh, the old one is kept as ${file}.corrupt`)
    try { renameSync(file, `${file}.corrupt`) } catch { /* it will be written over */ }
    return {}
  }

  function save() {
    try {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
      // Written beside it and moved into place: a crash half way never damages it
      writeFileSync(`${file}.tmp`, JSON.stringify({ recentFolders, trustedFolders, open, models }, null, 2) + '\n', { mode: 0o600 })
      renameSync(`${file}.tmp`, file)
    } catch (err) {
      console.warn(`[office] could not save ${file}: ${err.message}`)
    }
  }

  return {
    sameFolder,
    recentFolders: () => recentFolders,
    used(folder) {
      recentFolders = [folder, ...recentFolders.filter(f => !sameFolder(f, folder))].slice(0, RECENT_MAX)
      save()
    },
    isTrusted: folder => trustedFolders.some(f => sameFolder(f, folder)),
    trust(folder) {
      if (this.isTrusted(folder)) return
      trustedFolders.push(folder)
      save()
    },
    /** The sessions open now or when the office last stopped, newest first. */
    open: () => open,
    opened({ sessionId, cwd, mode, model }) {
      const entry = { sessionId, cwd, mode, ...(model ? { model } : {}) }
      if (open.some(s => JSON.stringify(s) === JSON.stringify(entry))) return
      open = [entry, ...open.filter(s => s.sessionId !== sessionId)].slice(0, OPEN_MAX)
      save()
    },
    closed(sessionId) {
      if (!open.some(s => s.sessionId === sessionId)) return
      open = open.filter(s => s.sessionId !== sessionId)
      save()
    },
    models: () => models,
    setModels(list) {
      models = objects(list)
      save()
    },
  }
}
