// Procede de Claude Office, de W17ant (MIT). La licencia está en LICENSE-Claude-Office.
/**
 * The conversations of the robots, one file each, on this computer and
 * nowhere else: ~/.orbita/conversaciones/<IA>/<session id>.jsonl. A line is a
 * message in Claude Code's shape, which is what the page reads, or what is
 * known of the session ({ type: 'meta' }).
 */
import { appendFileSync, closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const SESSION_ID = /^[\w-]{1,80}$/
const HEAD_BYTES = 64 * 1024
const SUMMARY_MAX = 80

/** @typedef {{ type: 'user' | 'assistant', uuid: string, timestamp: string, message: { role: string, content: any }, isCompactSummary?: boolean, is_meta?: boolean, reasoning?: string }} Entry */

/** The lines that can be read: the last one may be cut in half. */
function parse(text) {
  return text.split('\n').flatMap(line => {
    try { return line ? [JSON.parse(line)] : [] } catch { return [] }
  })
}

const isMessage = e => (e.type === 'user' || e.type === 'assistant') && e.message
const typed = e => e.type === 'user' && !e.is_meta && !e.isCompactSummary && typeof e.message?.content === 'string'

function describe(lines) {
  const meta = Object.assign({}, ...lines.filter(l => l.type === 'meta'))
  const first = lines.find(typed)
  if (!meta.cwd || !first) return null
  return { cwd: meta.cwd, model: meta.model, summary: first.message.content.trim().split('\n')[0].slice(0, SUMMARY_MAX) }
}

/** @param {{ dir: string }} options */
export function createHistory({ dir }) {
  /** Files whose last line is known to be whole. */
  const whole = new Set()

  function fileOf(sessionId) {
    if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) throw new Error('not a session id')
    return join(dir, `${sessionId}.jsonl`)
  }

  function write(sessionId, line) {
    const file = fileOf(sessionId)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    let start = ''
    if (!whole.has(file)) {
      // Whatever was cut in half stays on a line of its own
      if (existsSync(file)) start = '\n'
      whole.add(file)
    }
    appendFileSync(file, `${start}${JSON.stringify(line)}\n`, { mode: 0o600 })
  }

  function read(sessionId) {
    try { return parse(readFileSync(fileOf(sessionId), 'utf8')) } catch { return [] }
  }

  /** Only the start: enough for its title, however long it grew. */
  function head(file) {
    const fd = openSync(file, 'r')
    try {
      const bytes = Buffer.alloc(Math.min(HEAD_BYTES, fstatSync(fd).size))
      readSync(fd, bytes, 0, bytes.length, 0)
      return parse(bytes.toString('utf8'))
    } finally {
      closeSync(fd)
    }
  }

  return {
    /** A conversation starts, or is taken up again. */
    begin: (sessionId, { cwd, model, hilo }) => write(sessionId, { type: 'meta', sessionId, cwd, model, hilo }),
    /** What is known of the session, the latest of each thing. */
    meta: sessionId => Object.assign({}, ...read(sessionId).filter(l => l.type === 'meta')),
    /** @param {string} sessionId @param {Entry} entry */
    append: (sessionId, entry) => write(sessionId, entry),
    /** @returns {Entry[]} */
    messages: sessionId => read(sessionId).filter(isMessage),
    copy(from, to) {
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      writeFileSync(fileOf(to), readFileSync(fileOf(from)), { mode: 0o600, flag: 'wx' })
    },

    // What the office's routes ask, as the Agent SDK answers it
    async listSessions({ limit }) {
      let names
      try { names = readdirSync(dir).filter(n => n.endsWith('.jsonl') && SESSION_ID.test(n.slice(0, -6))) } catch { return [] }
      const files = names.flatMap(name => {
        try { return [{ sessionId: name.slice(0, -6), file: join(dir, name), lastModified: statSync(join(dir, name)).mtimeMs }] } catch { return [] }
      }).sort((a, b) => b.lastModified - a.lastModified)
      const found = []
      for (const { sessionId, file, lastModified } of files) {
        if (found.length >= limit) break
        let about
        try { about = describe(head(file)) } catch { continue }
        if (about) found.push({ sessionId, lastModified, ...about })
      }
      return found
    },
    async getSessionInfo(sessionId) {
      const about = describe(read(sessionId))
      return about ? { sessionId, ...about } : undefined
    },
    getSessionMessages: async sessionId => read(sessionId).filter(isMessage),
  }
}
