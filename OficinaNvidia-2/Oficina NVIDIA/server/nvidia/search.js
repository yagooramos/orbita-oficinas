/**
 * Looks for files and for text in them. It runs in a thread of its own: a
 * large folder, or an expression that never ends, must not stop the office.
 *
 * The robot's helpers never follow a link, nor look inside dependencies, nor
 * search in files that may hold passwords.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { isSecret } from './paths.js'

const SKIPPED = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.next', '.cache', '.svn', '.hg'])
const FILES_MAX = 50_000
const FILE_SIZE_MAX = 5_000_000
const LISTED_MAX = 200
const LINE_MAX = 400

/** `**`, `*`, `?`, `[a-z]` and `{a,b}`, as an expression for a path written with `/`. */
export function globToRegExp(glob) {
  let out = '', depth = 0
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*' && glob[i + 1] === '*') {
      i++
      if (glob[i + 1] === '/') { i++; out += '(?:.*/)?' } else out += '.*'
    } else if (c === '*') out += '[^/]*'
    else if (c === '?') out += '[^/]'
    else if (c === '{') { depth++; out += '(?:' }
    else if (c === '}' && depth) { depth--; out += ')' }
    else if (c === ',' && depth) out += '|'
    else if (c === '[' && glob.indexOf(']', i + 2) > 0) {
      const end = glob.indexOf(']', i + 2)
      out += `[${glob.slice(i + 1, end).replace(/^!/, '^').replace(/\\/g, '\\\\')}]`
      i = end
    } else out += c.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')
  }
  return new RegExp(`^${out}${')'.repeat(depth)}$`, process.platform === 'win32' ? 'i' : '')
}

/** Every file under a folder, with its path from there. */
function* walk(root) {
  const pending = ['']
  let count = 0
  while (pending.length) {
    const folder = pending.pop()
    let entries
    try { entries = readdirSync(join(root, folder), { withFileTypes: true }) } catch { continue }
    for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : 1)) {
      const path = folder ? `${folder}/${entry.name}` : entry.name
      if (entry.isDirectory()) { if (!SKIPPED.has(entry.name)) pending.push(path) }
      else if (entry.isFile()) {
        yield path
        if (++count >= FILES_MAX) return
      }
    }
  }
}

const matcherOf = glob => {
  const regexp = globToRegExp(glob.replace(/^\.\//, ''))
  // A name with no folder means that name anywhere, as in ripgrep
  return glob.includes('/') ? path => regexp.test(path) : path => regexp.test(path.slice(path.lastIndexOf('/') + 1))
}
const listed = (items, max, nothing) => items.length ? items.slice(0, max).join('\n') + (items.length > max ? `\n(${items.length - max} more: narrow the search)` : '') : nothing

function glob({ cwd, root, pattern }) {
  const regexp = globToRegExp(pattern.replaceAll('\\', '/').replace(/^\.\//, ''))
  const found = []
  for (const path of walk(root)) if (regexp.test(path)) found.push(shown(cwd, root, path))
  return listed(found, LISTED_MAX, 'No files found')
}

const shown = (cwd, root, path) => {
  const full = path ? join(root, path) : root
  const fromHere = relative(cwd, full)
  return (fromHere.startsWith('..') ? full : fromHere).split(sep).join('/')
}

function grep({ cwd, root, pattern, glob: only, output_mode: mode = 'files_with_matches', case_insensitive: loose, context = 0, head_limit: limit }) {
  const inline = /^\(\?i\)/.test(pattern)
  const regexp = new RegExp(inline ? pattern.slice(4) : pattern, loose || inline ? 'i' : '')
  const wanted = only ? matcherOf(only) : () => true
  const around = Math.max(0, Math.min(20, Math.trunc(context) || 0))
  const max = Math.max(1, Math.min(1000, Math.trunc(limit) || LISTED_MAX))
  const out = []
  const single = statSync(root).isFile()
  for (const path of single ? [''] : walk(root)) {
    if (out.length > max) break
    const full = path ? join(root, path) : root
    if (!wanted(path || root) || isSecret(full)) continue
    let bytes
    try { if (statSync(full).size > FILE_SIZE_MAX) continue; bytes = readFileSync(full) } catch { continue }
    if (bytes.subarray(0, 8000).includes(0)) continue
    const lines = bytes.toString('utf8').split(/\r?\n/)
    const hits = lines.flatMap((line, i) => regexp.test(line) ? [i] : [])
    if (!hits.length) continue
    const name = shown(cwd, root, path)
    if (mode === 'count') out.push(`${name}:${hits.length}`)
    else if (mode !== 'content') out.push(name)
    else {
      const matched = new Set(hits)
      const near = new Set(hits.flatMap(i => Array.from({ length: around * 2 + 1 }, (_, k) => i - around + k)).filter(i => i >= 0 && i < lines.length && (i < lines.length - 1 || lines[i])))
      for (const i of [...near].sort((a, b) => a - b)) {
        const mark = matched.has(i) ? ':' : '-'
        out.push(`${name}${mark}${i + 1}${mark}${lines[i].length > LINE_MAX ? `${lines[i].slice(0, LINE_MAX)}…` : lines[i]}`)
      }
    }
  }
  return listed(out, max, 'No matches found')
}

/**
 * @param {'glob' | 'grep'} kind
 * @param {{ cwd: string, root: string, pattern: string }} input
 * @param {{ signal?: AbortSignal, ms?: number }} [options]
 * @returns {Promise<string>}
 */
export function search(kind, input, { signal, ms = 20_000 } = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { search: kind, input } })
    const end = (settle, value) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
      void worker.terminate()
      settle(value)
    }
    const stop = () => end(reject, new Error('The search was stopped'))
    const timer = setTimeout(() => end(reject, new Error(`The search took more than ${Math.round(ms / 1000)} seconds: use a simpler pattern or a smaller folder`)), ms)
    signal?.addEventListener('abort', stop, { once: true })
    worker.once('message', ({ text, error }) => error ? end(reject, new Error(error)) : end(resolve, text))
    worker.once('error', err => end(reject, err))
  })
}

if (!isMainThread && workerData?.search) {
  try {
    parentPort.postMessage({ text: (workerData.search === 'glob' ? glob : grep)(workerData.input) })
  } catch (err) {
    parentPort.postMessage({ error: err.message })
  }
}
