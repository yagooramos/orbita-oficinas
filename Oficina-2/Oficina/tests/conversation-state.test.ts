/** src/conversation.ts: the office's own sessions as the page keeps them. */

import { describe, expect, it } from 'vitest'
import { initialConversationState as empty, reduceConversation as reduce, type ConversationAction, type ConversationState } from '../src/conversation'
import type { ConversationItem, OfficeSession } from '../src/officeSessions'

const session = (sessionId: string, extra: Partial<OfficeSession> = {}): OfficeSession => ({ sessionId, cwd: '/a', mode: 'ask', state: 'running', ...extra })
const says = (id: string, text: string, done = false): ConversationItem => ({ kind: 'assistant', id, text, at: 1, done })
const asks = (id: string, text: string, queued?: boolean): ConversationItem => ({ kind: 'user', id, text, at: 1, ...(queued ? { queued } : {}) })
const item = (i: ConversationItem, sessionId = 's'): ConversationAction => ({ type: 'conversation_item', sessionId, item: i })
const delta = (text: string, offset: number, id = 'm'): ConversationAction => ({ type: 'conversation_delta', sessionId: 's', id, text, offset })
const run = (state: ConversationState, ...actions: ConversationAction[]) => actions.reduce(reduce, state)
const talk = (state: ConversationState, id = 's') => state.talks[id]
const texts = (state: ConversationState) => talk(state).items.map(i => (i as { text: string }).text)

/** The page with `s` open and what the server had of it. */
const opened = (items: ConversationItem[] = []) => {
  const asked = run(empty, { type: 'snapshot', officeSessions: [session('s'), session('z')] }, { type: 'open', sessionId: 's' })
  return run(asked, { type: 'loaded', sessionId: 's', epoch: talk(asked).epoch, items })
}

describe('a conversation', () => {
  it('is asked for when it is opened, and is stale until it comes', () => {
    const state = run(empty, { type: 'snapshot', officeSessions: [session('s')] }, { type: 'open', sessionId: 's' })
    expect(talk(state)).toMatchObject({ stale: true, items: [] })
    expect(talk(opened([says('m', 'hola')]))).toMatchObject({ stale: false, items: [{ text: 'hola' }] })
  })

  it('adds what is new and replaces what it has, by id', () => {
    const state = run(opened(), item(asks('u', 'arregla')), item(says('m', 'ho')), item(says('m', 'hola', true)))
    expect(talk(state).items).toEqual([asks('u', 'arregla'), says('m', 'hola', true)])
  })

  it('a queued message stays last, and takes its place when Claude reads it', () => {
    const state = run(opened(), item(asks('q', 'luego', true)), item(asks('q2', 'y luego', true)), item(says('m', 'sigo')))
    expect(texts(state)).toEqual(['sigo', 'luego', 'y luego'])
    expect(texts(run(state, item(asks('q', 'luego')), item(says('n', 'voy'))))).toEqual(['sigo', 'luego', 'voy', 'y luego'])
  })

  it('a reply grows piece by piece, and a piece it already has is not said twice', () => {
    const state = run(opened([says('m', 'hola ')]), delta('mun', 5), delta('la mun', 2), delta('do', 8))
    expect(texts(state)).toEqual(['hola mundo'])
    expect(talk(state).stale).toBe(false)
  })

  it.each([['a gap', delta('do', 8)], ['a reply it never heard of', delta('x', 0, 'otro')]])('%s asks for the conversation again', (_name, action) => {
    const before = opened([says('m', 'hola ')])
    const state = run(before, action)
    expect(talk(state)).toMatchObject({ stale: true, epoch: talk(before).epoch + 1 })
    // What was there is still read meanwhile
    expect(texts(state)).toEqual(['hola '])
  })

  it('what happens while it is being asked for is not lost, nor told twice', () => {
    // The server read its answer after « mun», which the page also heard by itself
    const asked = run(empty, { type: 'snapshot', officeSessions: [session('s')] }, { type: 'open', sessionId: 's' },
      item(says('m', 'hola')), delta(' mun', 4), delta('do', 8))
    const state = run(asked, { type: 'loaded', sessionId: 's', epoch: talk(asked).epoch, items: [asks('u', 'saluda'), says('m', 'hola mun')] })
    expect(texts(state)).toEqual(['saluda', 'hola mundo'])
    expect(talk(state).stale).toBe(false)
  })

  it('reconnecting half way through a reply ends with the whole of it', () => {
    let state = run(opened([says('m', 'hola ')]), delta('que ', 5))
    // The line drops: « tal, José» is never heard
    state = run(state, { type: 'snapshot', officeSessions: [session('s')] }, delta('. Dime', 18))
    expect(talk(state).stale).toBe(true)
    state = run(state, { type: 'loaded', sessionId: 's', epoch: talk(state).epoch, items: [says('m', 'hola que tal, José')] })
    expect(texts(state)).toEqual(['hola que tal, José. Dime'])
  })

  it('an answer to an older question is not taken', () => {
    const first = run(empty, { type: 'snapshot', officeSessions: [session('s')] }, { type: 'open', sessionId: 's' })
    const again = run(first, { type: 'snapshot', officeSessions: [session('s')] })
    expect(run(again, { type: 'loaded', sessionId: 's', epoch: talk(first).epoch, items: [says('m', 'vieja')] })).toBe(again)
  })

  it('a session nobody opened keeps nothing', () => {
    const state = opened()
    expect(run(state, item(says('m', 'x'), 'z'))).toBe(state)
  })
})

describe('the sessions', () => {
  it('come with the snapshot and follow their changes', () => {
    const state = run(empty, { type: 'snapshot', officeSessions: [session('s')] }, { type: 'office_session', session: session('s', { state: 'idle' }) }, { type: 'office_session', session: session('t') })
    expect(state.sessions.map(s => [s.sessionId, s.state])).toEqual([['s', 'idle'], ['t', 'running']])
    // A page that may not have them has none
    expect(run(state, { type: 'snapshot' }).sessions).toEqual([])
  })

  it('one that closes leaves, its conversation with it, and nothing stays open', () => {
    const state = run(opened(), { type: 'office_session', session: session('s', { state: 'closed' }) })
    expect(state).toMatchObject({ sessions: [{ sessionId: 'z' }], openId: null, talks: {} })
  })

  it('one that goes on under another id (/clear) stays open under it', () => {
    const state = run(opened([says('m', 'x')]),
      { type: 'office_session', session: session('s', { state: 'closed' }) },
      { type: 'office_session', session: session('n', { replaces: 's' }) })
    expect(state.openId).toBe('n')
    expect(talk(state, 'n')).toMatchObject({ stale: true, items: [] })
  })

  it('one that was not open does not open by going on', () => {
    const state = run(opened(), { type: 'office_session', session: session('z', { state: 'closed' }) }, { type: 'office_session', session: session('n', { replaces: 'z' }) })
    expect(state.openId).toBe('s')
  })

  it('opening another closes the first, and coming back asks for it again', () => {
    const away = run(opened([says('m', 'x')]), { type: 'open', sessionId: 'z' })
    expect(Object.keys(away.talks)).toEqual(['z'])
    expect(talk(run(away, { type: 'open', sessionId: 's' })).stale).toBe(true)
    expect(run(away, { type: 'open', sessionId: null })).toMatchObject({ openId: null, talks: {} })
  })

  it('one that is gone when the page reconnects closes', () => {
    expect(run(opened(), { type: 'snapshot', officeSessions: [session('z')] }).openId).toBeNull()
  })
})
