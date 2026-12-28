import { useSyncExternalStore } from 'react'

// La conversación que está abierta. Va aparte del resto: mientras alguien contesta, la sala no se vuelve a dibujar.
export type Item =
  | { kind: 'user'; id: string; text: string; at: number; queued?: boolean }
  | { kind: 'assistant'; id: string; text: string; at: number; done: boolean }
  | {
      kind: 'tool'
      id: string
      name: string
      summary: string
      detail?: string
      detailTruncated?: boolean
      status: 'running' | 'ok' | 'failed' | 'denied'
      output?: string
      outputTruncated?: boolean
      at: number
    }
  | { kind: 'notice'; id: string; level: 'info' | 'error'; code: string; text?: string; at: number }
export type TalkEvent =
  | { type: 'conversation_item'; sessionId: string; item: Item }
  | { type: 'conversation_delta'; sessionId: string; id: string; text: string; offset: number }
type Talk = {
  id: string
  items: Item[]
  loaded: boolean
  /** Mientras se pide entera, lo que va llegando */
  missed: TalkEvent[] | null
}
let talk: Talk | null = null
const listeners = new Set<() => void>()
const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => listeners.delete(f)
}
export const useTalk = () => useSyncExternalStore(subscribe, () => talk)
/** Solo cuál está abierta, sin avisar de cada palabra */
export const useOpenTalk = () => useSyncExternalStore(subscribe, () => talk?.id ?? '')
function change(next: Talk | null) {
  talk = next
  listeners.forEach((f) => f())
}

const waits = (i: Item) => i.kind === 'user' && !!i.queued
/** Lo nuevo va al final, pero antes de los mensajes que esperan su turno. */
function put(items: Item[], item: Item) {
  const at = items.findIndex((i) => i.id === item.id)
  if (at >= 0 && waits(items[at]) === waits(item)) return items.map((i, n) => (n === at ? item : i))
  const rest = items.filter((i) => i.id !== item.id)
  const n = waits(item) ? -1 : rest.findIndex(waits)
  return n < 0 ? [...rest, item] : [...rest.slice(0, n), item, ...rest.slice(n)]
}
/** Nada si falta un trozo anterior: entonces hay que pedirla entera. */
function apply(items: Item[], ev: TalkEvent) {
  if (ev.type === 'conversation_item') return put(items, ev.item)
  const item = items.find((i) => i.id === ev.id)
  if (item?.kind !== 'assistant' || ev.offset > item.text.length) return null
  if (ev.offset + ev.text.length <= item.text.length) return items
  return items.map((i) => (i === item ? { ...item, text: item.text.slice(0, ev.offset) + ev.text } : i))
}
export function hear(ev: TalkEvent) {
  if (talk?.id !== ev.sessionId) return
  if (talk.missed) {
    talk.missed.push(ev)
    return
  }
  const items = apply(talk.items, ev)
  if (items) change({ ...talk, items })
  else reload()
}
export async function reload() {
  if (!talk || talk.missed) return
  const { id } = talk
  talk = { ...talk, missed: [] }
  let items: Item[] | null = null
  try {
    const r = await fetch('/api/sesiones/' + encodeURIComponent(id))
    if (r.ok) items = (await r.json()).items
  } catch {}
  if (talk?.id !== id) return
  const missed: TalkEvent[] = talk.missed ?? []
  if (!items) return change({ ...talk, missed: null, loaded: true })
  for (const ev of missed) items = apply(items!, ev) ?? items
  change({ id, items, loaded: true, missed: null })
}
export function openTalk(id: string) {
  if (talk?.id === id) return
  change(id ? { id, items: [], loaded: false, missed: null } : null)
  reload()
}
