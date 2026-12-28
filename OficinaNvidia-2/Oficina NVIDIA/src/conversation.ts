/**
 * conversation.ts — the office's own sessions and the conversation on screen.
 *
 * The server sends a conversation in pieces (server/office-sessions/
 * conversation.js); this puts them together. A conversation is asked for when
 * it is opened, when the line drops and when a piece is missing. Until the
 * answer comes it is `stale`: what arrives meanwhile is kept and applied on
 * top of the answer, which may already include some of it.
 *
 * A store outside React, like the meters: a reply being written must not
 * redraw the whole office twenty times a second.
 */

import { useSyncExternalStore } from 'react'
import type { ConversationItem, OfficeSession } from './officeSessions'

export type ConversationEvent =
  | { type: 'conversation_item'; sessionId: string; item: ConversationItem }
  | { type: 'conversation_delta'; sessionId: string; id: string; text: string; offset: number }

export type ConversationAction =
  | ConversationEvent
  | { type: 'office_session'; session: OfficeSession }
  | { type: 'snapshot'; officeSessions?: OfficeSession[] }
  | { type: 'open'; sessionId: string | null }
  | { type: 'loaded'; sessionId: string; epoch: number; items: ConversationItem[] }

export interface Talk {
  items: ConversationItem[]
  stale: boolean
  /** Goes up each time it has to be asked for; the answer says which time it answers */
  epoch: number
  /** What arrived since it was asked for */
  missed: ConversationEvent[]
}

export interface ConversationState {
  sessions: OfficeSession[]
  openId: string | null
  /** The one that was open when it closed: /clear brings it back under another id */
  closedId: string | null
  talks: Record<string, Talk>
}

export const initialConversationState: ConversationState = { sessions: [], openId: null, closedId: null, talks: {} }

let epochs = 0
const ask = (items: ConversationItem[] = [], missed: ConversationEvent[] = []): Talk => ({ items, stale: true, epoch: ++epochs, missed })
const isQueued = (item: ConversationItem) => item.kind === 'user' && !!item.queued

/** A new item goes at the end, but before the messages still waiting their turn. */
function put(items: ConversationItem[], item: ConversationItem): ConversationItem[] {
  const at = items.findIndex(i => i.id === item.id)
  if (at >= 0 && isQueued(items[at]) === isQueued(item)) return items.map((i, n) => (n === at ? item : i))
  const rest = items.filter(i => i.id !== item.id)
  const waiting = isQueued(item) ? -1 : rest.findIndex(isQueued)
  return waiting < 0 ? [...rest, item] : [...rest.slice(0, waiting), item, ...rest.slice(waiting)]
}

/** The items after an event, or null when a piece before it is missing. */
function apply(items: ConversationItem[], event: ConversationEvent): ConversationItem[] | null {
  if (event.type === 'conversation_item') return put(items, event.item)
  const { id, text, offset } = event
  const item = items.find(i => i.id === id)
  if (item?.kind !== 'assistant' || offset > item.text.length) return null
  if (offset + text.length <= item.text.length) return items
  return items.map(i => (i === item ? { ...item, text: item.text.slice(0, offset) + text } : i))
}

function hear(talk: Talk, event: ConversationEvent): Talk {
  if (talk.stale) return { ...talk, missed: [...talk.missed, event] }
  const items = apply(talk.items, event)
  return items ? { ...talk, items } : ask(talk.items, [event])
}

function open(state: ConversationState, sessionId: string | null): ConversationState {
  return { ...state, openId: sessionId, closedId: null, talks: sessionId ? { [sessionId]: state.talks[sessionId] ?? ask() } : {} }
}

export function reduceConversation(state: ConversationState, action: ConversationAction): ConversationState {
  switch (action.type) {
    case 'conversation_item':
    case 'conversation_delta': {
      const talk = state.talks[action.sessionId]
      return talk ? { ...state, talks: { ...state.talks, [action.sessionId]: hear(talk, action) } } : state
    }
    case 'loaded': {
      const talk = state.talks[action.sessionId]
      if (!talk?.stale || talk.epoch !== action.epoch) return state
      const fresh: Talk = { ...talk, items: action.items, stale: false, missed: [] }
      return { ...state, talks: { ...state.talks, [action.sessionId]: talk.missed.reduce(hear, fresh) } }
    }
    case 'office_session': {
      const { session } = action
      const rest = { ...state, sessions: state.sessions.filter(s => s.sessionId !== session.sessionId) }
      if (session.state === 'closed') return state.openId === session.sessionId ? { ...open(rest, null), closedId: session.sessionId } : rest
      const known = state.sessions.some(s => s.sessionId === session.sessionId)
      const next = { ...state, sessions: known ? state.sessions.map(s => (s.sessionId === session.sessionId ? session : s)) : [...state.sessions, session] }
      return session.replaces && session.replaces === state.closedId ? open(next, session.sessionId) : next
    }
    case 'snapshot': {
      const sessions = action.officeSessions ?? []
      const { openId } = state
      if (!openId || !sessions.some(s => s.sessionId === openId)) return { ...open(state, null), sessions }
      return { ...state, sessions, talks: { [openId]: ask(state.talks[openId]?.items) } }
    }
    case 'open':
      return action.sessionId === state.openId ? state : open(state, action.sessionId)
  }
}

// ---------------------------------------------------------------------------
// The store
// ---------------------------------------------------------------------------

let current = initialConversationState
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

export function dispatchConversation(action: ConversationAction): void {
  const next = reduceConversation(current, action)
  if (next === current) return
  current = next
  for (const listener of listeners) listener()
}

export const openConversation = (sessionId: string | null) => dispatchConversation({ type: 'open', sessionId })

const NONE: OfficeSession[] = []
export const useOfficeSessions = () => useSyncExternalStore(subscribe, () => current.sessions, () => NONE)
export const useOpenConversation = () => useSyncExternalStore(subscribe, () => current.openId, () => null)
export const useTalk = (sessionId: string): Talk | undefined => useSyncExternalStore(subscribe, () => current.talks[sessionId], () => undefined)
