// Las conversaciones que ya guarda Claude Code en este ordenador, para retomarlas. Aquí solo se leen.
import { closeSync, fstatSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PRINCIPIO = 96 * 1024
const ID = /^[\w-]{1,80}$/
const raiz = () => join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects')
const lineas = (texto) =>
  texto.split('\n').flatMap((l) => {
    try {
      return l ? [JSON.parse(l)] : []
    } catch {
      return []
    }
  })
const listar = (dir) => {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}
function trozo(archivo) {
  const fd = openSync(archivo, 'r')
  try {
    const bytes = Buffer.alloc(Math.min(PRINCIPIO, fstatSync(fd).size))
    readSync(fd, bytes, 0, bytes.length, 0)
    return lineas(bytes.toString('utf8'))
  } finally {
    closeSync(fd)
  }
}
/** Lo primero que escribió la persona, que hace de título. */
function describir(entradas) {
  const cwd = entradas.find((e) => typeof e.cwd === 'string')?.cwd
  if (!cwd || entradas.some((e) => e.isSidechain)) return null
  for (const e of entradas) {
    if (e.type !== 'user' || e.isMeta || e.isCompactSummary) continue
    const c = e.message?.content
    const texto = (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b?.type === 'text').map((b) => b.text).join('\n') : '').trim()
    if (texto && !texto.startsWith('<')) return { cwd, summary: texto.split('\n')[0].slice(0, 80) }
  }
  return null
}
function archivos() {
  return listar(raiz()).flatMap((proyecto) =>
    listar(join(raiz(), proyecto))
      .filter((n) => n.endsWith('.jsonl') && ID.test(n.slice(0, -6)))
      .flatMap((n) => {
        const archivo = join(raiz(), proyecto, n)
        try {
          return [{ sessionId: n.slice(0, -6), archivo, lastModified: statSync(archivo).mtimeMs }]
        } catch {
          return []
        }
      }),
  )
}
const buscarArchivo = (id) => (ID.test(id) ? archivos().find((a) => a.sessionId === id)?.archivo : undefined)

export async function listSessions({ limit }) {
  const salida = []
  for (const { sessionId, archivo, lastModified } of archivos().sort((a, b) => b.lastModified - a.lastModified)) {
    if (salida.length >= limit) break
    let sobre
    try {
      sobre = describir(trozo(archivo))
    } catch {
      continue
    }
    if (sobre) salida.push({ sessionId, lastModified, ...sobre })
  }
  return salida
}
export async function getSessionInfo(id) {
  const archivo = buscarArchivo(id)
  const sobre = archivo && describir(trozo(archivo))
  return sobre ? { sessionId: id, ...sobre } : undefined
}
export async function getSessionMessages(id) {
  const archivo = buscarArchivo(id)
  if (!archivo) return []
  return lineas(readFileSync(archivo, 'utf8'))
    .filter((e) => (e.type === 'user' || e.type === 'assistant') && e.message && !e.isSidechain)
    .map((e) => ({ ...e, is_meta: e.isMeta }))
}
