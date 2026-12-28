import { useSyncExternalStore } from 'react'
import { activity, type Agent, type Status } from './model.ts'
import { hear, reload, type TalkEvent } from './talk'

// Lo que cuenta el programa local. Sin él, la página es la demo de siempre.
export type Mode = 'ask' | 'edits' | 'plan' | 'auto' | 'read' | 'own'
export type Choice = { value: string; displayName: string; about?: string; quiet?: boolean }
export type Ai = {
  id: string
  nombre: string
  lista: boolean
  propia: boolean
  /** La persona no quiere verla en la oficina */
  quitada: boolean
  comando?: string
  instalar: string
  modos: Mode[]
  modelos: Choice[]
}
export type Session = {
  id: string
  ia: string
  carpeta: string
  titulo?: string
  modo?: Mode
  modelo?: string
  estado: Status | 'failed'
  haciendo: string
  /** Espera a que NVIDIA le deje pasar */
  turno?: boolean
  error?: string
  reemplaza?: string
  ayudantes: { id: string; tipo: string; tarea?: string }[]
  /** Abierta en una terminal, no aquí */
  externa?: boolean
}
export type Question = {
  question: string
  header: string
  multiSelect: boolean
  options: { label: string; description: string; preview?: string }[]
}
export type Request = {
  id: string
  sessionId: string
  origin: 'office' | 'external'
  kind: 'permission' | 'question' | 'plan'
  toolName: string
  summary: string
  detail: string
  detailTruncated?: boolean
  questions?: Question[]
  plan?: string
  suggestions: Record<string, unknown>[]
  suppressRemember?: boolean
  createdAt: number
  deadline: number | null
}
export type Live = {
  habitual: string
  ias: Ai[]
  nvidiaAnterior: boolean
  terminales: boolean
  recientes: string[]
  sesiones: Session[]
  solicitudes: Request[]
  actividad: { id: string; sesion: string; quien: string; texto: string; estado: Status; hora: number }[]
  unida: boolean
  /** Quién está entrando por la puerta y quién se está marchando */
  entran: string[]
  salen: Session[]
}
let live: Live | null = null
let saved: Record<string, unknown> = {}
const listeners = new Set<() => void>()
const change = (next: Partial<Live>) => {
  live = { ...live!, ...next }
  listeners.forEach((f) => f())
}
const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => listeners.delete(f)
}
export const useLive = () => useSyncExternalStore(subscribe, () => live)
export const isLive = () => !!live
export const savedHere = (id: string) => saved[id]
export const folderName = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path

export class Refusal extends Error {
  constructor(
    message: string,
    public data: { falta?: string; carpeta?: string } = {},
  ) {
    super(message)
  }
}
export async function ask<T = unknown>(method: string, path: string, value?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch('/api/' + path, {
      method,
      headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(value ?? {}),
    })
  } catch {
    if (live) change({ unida: false })
    throw new Error('La oficina está cerrada. Abre Orbita.cmd y vuelve a intentarlo.')
  }
  const data = await r.json().catch(() => null)
  if (!r.ok) throw new Refusal(data?.error || 'La oficina no ha aceptado la orden.', data ?? {})
  return data
}

/** Lo que tarda en cruzar la sala. Igual que `arrive` en office.css. */
const WALK_MS = 2600
function receive(next: Omit<Live, 'unida' | 'entran' | 'salen'>) {
  const before = live!.sesiones
  const heirs = next.sesiones.map((s) => s.reemplaza)
  const come = next.sesiones.filter((s) => !before.some((b) => b.id === s.id || b.id === s.reemplaza)).map((s) => s.id)
  const go = before.filter((b) => !next.sesiones.some((s) => s.id === b.id) && !heirs.includes(b.id))
  change({
    ...next,
    unida: true,
    entran: [...live!.entran, ...come],
    salen: [...live!.salen.filter((s) => !come.includes(s.id)), ...go],
  })
  if (come.length || go.length)
    setTimeout(
      () =>
        change({
          entran: live!.entran.filter((id) => !come.includes(id)),
          salen: live!.salen.filter((s) => !go.includes(s)),
        }),
      WALK_MS,
    )
}
/** Pregunta si hay una oficina de verdad detrás de la página. */
export async function connect() {
  if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') return
  try {
    const { guardado, ...estado } = await ask<Live & { guardado: Record<string, unknown> }>('GET', 'estado')
    if (!estado.sesiones) return
    saved = guardado
    live = { ...estado, unida: true, entran: [], salen: [] }
  } catch {
    return
  }
  const events = new EventSource('/api/eventos')
  events.addEventListener('estado', (e) => receive(JSON.parse(e.data)))
  events.addEventListener('charla', (e) => hear(JSON.parse(e.data) as TalkEvent))
  // Tras un corte puede faltar algo de lo que se dijo.
  events.onopen = reload
  events.onerror = () => change({ unida: false })
}
// Los cambios de la sala se guardan de uno en uno y en orden.
let queue: Promise<unknown> = Promise.resolve()
export function keep(id: string, value: unknown) {
  saved[id] = value
  queue = queue.then(() => ask('PUT', 'guardado/' + id, value)).catch(() => {})
}
export const aiName = (w: Live, s: Session) => w.ias.find((x) => x.id === s.ia)?.nombre ?? 'IA quitada'
export const modelName = (w: Live, s: Session) =>
  s.modelo && s.modelo !== 'default'
    ? (w.ias.find((x) => x.id === s.ia)?.modelos.find((m) => m.value === s.modelo)?.displayName ?? s.modelo)
    : ''
export function doing(s: Session, asks?: Request) {
  if (asks) return asks.kind === 'question' ? 'Tiene una pregunta' : asks.kind === 'plan' ? 'Tiene un plan' : 'Pide permiso'
  if (s.estado === 'failed') return 'Se ha detenido'
  if (s.turno) return 'Espera su turno'
  return s.estado === 'working' ? s.haciendo || 'Pensando' : 'Libre'
}
/** Qué hace cada agente: de verdad con la oficina abierta, de ejemplo en la demo. */
export function crewNow(w: Live | null, agents: Agent[], step: number): { state: Status; task: string }[] {
  return agents.map((a, i) => {
    if (!w) return activity(i, step)
    const s = w.sesiones.find((s) => s.id === a.id)
    if (!s) return { state: 'idle', task: '' }
    const asks = w.solicitudes.find((r) => r.sessionId === s.id)
    return { state: s.estado === 'failed' ? 'waiting' : s.estado, task: doing(s, asks) }
  })
}
