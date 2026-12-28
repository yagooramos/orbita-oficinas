import { useSyncExternalStore } from 'react'
import { activity, type Agent, type Status } from './model.ts'

// Lo que cuenta el programa local. Sin él, la página es la demo de siempre.
export type Ai = { id: string; nombre: string; lista: boolean; propia: boolean; comando?: string; instalar: string }
export type Permission = { id: string; titulo: string; detalle: string }
export type Worker = {
  ia: string
  carpeta: string
  permiso: 'leer' | 'editar'
  estado: Status
  tarea: string
  permisos: Permission[]
  mensajes: string
}
export type Message = { id: string; de: 'tu' | 'agente' | 'paso' | 'aviso' | 'error'; texto: string; hora: number }
export type Live = {
  habitual: string
  ias: Ai[]
  agentes: Record<string, Worker>
  actividad: { id: string; agente: string; texto: string; estado: Status; hora: number }[]
  unida: boolean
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
  if (!r.ok) throw new Error(data?.error || 'La oficina no ha aceptado la orden.')
  return data
}
/** Pregunta si hay una oficina de verdad detrás de la página. */
export async function connect() {
  if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') return
  try {
    const { guardado, ...estado } = await ask<Live & { guardado: Record<string, unknown> }>('GET', 'estado')
    if (!estado.agentes) return
    saved = guardado
    live = { ...estado, unida: true }
  } catch {
    return
  }
  const events = new EventSource('/api/eventos')
  events.onmessage = (e) => change({ ...JSON.parse(e.data), unida: true })
  events.onerror = () => change({ unida: false })
}
// Los cambios de la sala se guardan de uno en uno y en orden.
let queue: Promise<unknown> = Promise.resolve()
export function keep(id: string, value: unknown) {
  saved[id] = value
  queue = queue.then(() => ask('PUT', 'guardado/' + id, value)).catch(() => {})
}
export const aiName = (w: Live, id: string) => {
  const a = w.agentes[id]
  return a ? (w.ias.find((x) => x.id === a.ia)?.nombre ?? 'IA quitada') : 'Sin preparar'
}
/** Qué hace cada agente: de verdad con la oficina abierta, de ejemplo en la demo. */
export function crewNow(w: Live | null, agents: Agent[], step: number) {
  return agents.map((a, i) => {
    if (!w) return activity(i, step)
    const now = w.agentes[a.id]
    return { state: now?.estado ?? ('idle' as Status), task: now ? now.tarea || 'Sin tareas' : 'Sin preparar' }
  })
}
