/** Permissions, questions and plans on their cards: what they show, and what each answer sends. */

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import RequestCard, { sendAnswer } from '../src/components/RequestCard'
import PermissionCards from '../src/components/PermissionCard'
import { answerRequest, answersOf, keyAnswer, keysAreForCards, reducePermissions, setUiToken, type PermissionCardState, type QuestionChoice } from '../src/permissions'
import type { CardQuestion, PendingPermission, SessionInfo } from '../src/types'

const card = (extra: Partial<PermissionCardState> = {}): PermissionCardState => ({
  id: 'r', sessionId: 's', origin: 'external', kind: 'permission', project: 'tienda', toolName: 'Bash', summary: 'Bash', detail: 'npm i', suggestions: [],
  permissionMode: 'default', createdAt: 1000, deadline: 16_000, status: 'pending', ...extra,
})
const q = (question: string, extra: Partial<CardQuestion> = {}): CardQuestion => ({
  question, header: 'H', multiSelect: false, options: [{ label: 'A', description: 'la primera' }, { label: 'B', description: '' }], ...extra,
})
const draw = (c: PermissionCardState, props: object = {}) => renderToStaticMarkup(createElement(RequestCard, { card: c, onAnswer: () => {}, ...props }))
const REMEMBER = [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }]

afterEach(() => { vi.unstubAllGlobals(); setUiToken(null) })

describe('a question', () => {
  const choice = (picked: string[], other = ''): QuestionChoice => ({ picked, other })

  it('is answered when every one of its questions is', () => {
    const questions = [q('¿Uno?'), q('¿Dos?')]
    expect(answersOf(questions, {})).toBeNull()
    expect(answersOf(questions, { '¿Uno?': choice(['A']) })).toBeNull()
    expect(answersOf(questions, { '¿Uno?': choice(['A']), '¿Dos?': choice([], '  ') })).toBeNull()
    expect(answersOf(questions, { '¿Uno?': choice(['A']), '¿Dos?': choice([], ' otra cosa ') })).toEqual({ '¿Uno?': 'A', '¿Dos?': 'otra cosa' })
  })

  it('several choices go together, in the order they are offered, the free one last', () => {
    expect(answersOf([q('¿Cuáles?', { multiSelect: true })], { '¿Cuáles?': choice(['B', 'A']) })).toEqual({ '¿Cuáles?': 'A, B' })
    expect(answersOf([q('¿Cuáles?', { multiSelect: true })], { '¿Cuáles?': choice(['A'], 'C') })).toEqual({ '¿Cuáles?': 'A, C' })
  })

  it('shows each question with its options and room for another answer, and waits for the answers', () => {
    const html = draw(card({ kind: 'question', toolName: 'AskUserQuestion', questions: [q('¿Uno?'), q('¿Dos?', { multiSelect: true })] }))
    for (const part of ['¿Uno?', '¿Dos?', 'la primera', 'type="radio"', 'type="checkbox"']) expect(html).toContain(part)
    expect(html.match(/<input type="text"/g)).toHaveLength(2)
    expect(html).toMatch(/<button[^>]*class="perm-btn allow"[^>]*disabled=""/)
    expect(html).not.toContain('perm-btn remember')
  })
})

describe('a plan', () => {
  it('is read as Markdown, approved, or sent back with a comment', () => {
    const html = draw(card({ kind: 'plan', toolName: 'ExitPlanMode', plan: '## Pasos\n\n1. Crear **hola.txt**', suggestions: REMEMBER }))
    for (const part of ['<h2>Pasos</h2>', '<strong>hola.txt</strong>', 'Approve', 'Keep planning', '<textarea']) expect(html).toContain(part)
    expect(html).not.toContain('perm-btn remember')
  })
})

describe('a permission', () => {
  it('can be remembered only when Claude Code offers it', () => {
    expect(draw(card({ suggestions: REMEMBER }))).toContain('perm-btn remember')
    expect(draw(card())).not.toContain('perm-btn remember')
    expect(draw(card({ suggestions: REMEMBER, suppressRemember: true }))).not.toContain('perm-btn remember')
  })

  it('says when what it shows is not the whole of it', () => {
    expect(draw(card({ detailTruncated: true }))).toContain('perm-cut')
    expect(draw(card())).not.toContain('perm-cut')
  })

  it('only counts the time where there is a limit', () => {
    expect(draw(card())).toContain('perm-timebar')
    expect(draw(card({ deadline: null }))).not.toContain('perm-timebar')
  })

  it('cannot be answered from a page that only watches', () => {
    expect(draw(card(), { readOnly: true })).not.toContain('<button')
    expect(draw(card({ kind: 'question', questions: undefined }), { readOnly: true })).not.toContain('<button')
  })
})

describe('the keys', () => {
  it('y and n answer the only permission there is', () => {
    expect(keyAnswer([card()], 'y')).toMatchObject({ answer: { decision: 'allow' } })
    expect(keyAnswer([card()], 'N')).toMatchObject({ answer: { decision: 'deny' } })
    expect(keyAnswer([card()], 'x')).toBeNull()
    expect(keyAnswer([card(), card({ id: 'r2' })], 'y')).toBeNull()
    expect(keyAnswer([card({ sent: 'allow' })], 'y')).toBeNull()
  })

  it('while writing, or with a dialog open, a key is not an answer', () => {
    const page = (dialog: object | null) => ({ querySelector: () => dialog }) as unknown as Document
    const key = (tagName: string, extra: object = {}) => ({ key: 'y', target: { tagName }, ...extra }) as unknown as KeyboardEvent
    expect(keysAreForCards(key('BODY'), page(null))).toBe(true)
    expect(keysAreForCards(key('TEXTAREA'), page(null))).toBe(false)
    expect(keysAreForCards(key('BODY', { ctrlKey: true }), page(null))).toBe(false)
    expect(keysAreForCards(key('BUTTON'), page({}))).toBe(false)
  })

  it('a delicate permission is not given with one key', () => {
    expect(keyAnswer([card({ defaultToNo: true })], 'y')).toBeNull()
    expect(keyAnswer([card({ defaultToNo: true })], 'n')).toMatchObject({ answer: { decision: 'deny' } })
  })

  it.each(['question', 'plan'] as const)('a %s is not answered with a key', kind => {
    expect(keyAnswer([card({ kind })], 'y')).toBeNull()
    expect(keyAnswer([card({ kind })], 'n')).toBeNull()
  })
})

describe('one the office was too late for', () => {
  const late = () => reducePermissions([card(), card({ id: 'z', sessionId: 'z' })], { type: 'permission_resolved', permissionId: 'r', status: 'expired', decidedBy: 'timeout' })
  const session = (state: string): SessionInfo => ({ id: 's', state: 'active', main: { state } as SessionInfo['main'] })

  it('stays, and sends to the terminal, for as long as the session waits', () => {
    const cards = late()
    expect(cards[0]).toMatchObject({ id: 'r', late: true })
    expect(cards[0].resolved).toBeUndefined()
    const html = draw(cards[0])
    expect(html).toContain('terminal')
    expect(html).not.toContain('<button')
    expect(html).not.toContain('perm-timebar')
    expect(keyAnswer([cards[0]], 'y')).toBeNull()
    expect(reducePermissions(cards, { type: 'sessions', sessions: [session('needs-you')] })).toBe(cards)
  })

  it.each([['works again', [session('working')]], ['is gone', []], ['ended', [{ ...session('needs-you'), state: 'ended' } as SessionInfo]]])('leaves when the session %s', (_name, sessions) => {
    expect(reducePermissions(late(), { type: 'sessions', sessions }).map(c => c.id)).toEqual(['z'])
  })

  it('gives way to what the same session asks next', () => {
    expect(reducePermissions(late(), { type: 'permission_request', permission: card({ id: 'next' }) }).map(c => c.id)).toEqual(['z', 'next'])
  })

  it('is still there after the page reconnects', () => {
    expect(reducePermissions(late(), { type: 'snapshot', activeAgents: [], pendingPermissions: [] }).map(c => c.id)).toEqual(['r'])
  })
})

describe('sending an answer', () => {
  const pending = (): PendingPermission => card()

  it('posts it whole, with the key of the page', async () => {
    const fetched = vi.fn(async () => ({ ok: true }))
    vi.stubGlobal('fetch', fetched)
    setUiToken('ui')
    expect(await answerRequest('r', { decision: 'answer', answers: { '¿Uno?': 'A' } })).toBe(true)
    const [url, init] = fetched.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/permission\/r$/)
    expect(JSON.parse(String(init.body))).toEqual({ decision: 'answer', answers: { '¿Uno?': 'A' } })
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer ui')
  })

  it('when it does not get there, the buttons come back and it says so', async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('down') })
    setUiToken('ui')
    let cards = reducePermissions([], { type: 'permission_request', permission: pending() })
    const states: PermissionCardState[] = []
    await sendAnswer(cards[0], { decision: 'deny', message: 'no' }, action => { cards = reducePermissions(cards, action); states.push(cards[0]) })
    expect(states[0].sent).toBe('deny')
    expect(cards[0]).toMatchObject({ unsent: true })
    expect(cards[0].sent).toBeUndefined()
    const html = draw(cards[0])
    expect(html).toContain('perm-unsent')
    expect(html).not.toContain('disabled')
  })
})

it('the stack leaves out the ones their own conversation shows', () => {
  const html = renderToStaticMarkup(createElement(PermissionCards, { cards: [card({ detail: 'uno' }), card({ id: 'z', sessionId: 'z', detail: 'dos' })], dispatch: () => {}, shownElsewhere: 's' }))
  expect(html).toContain('dos')
  expect(html).not.toContain('uno')
})

describe('the folded stack', () => {
  const stack = (cards: PermissionCardState[], props: object = {}) =>
    renderToStaticMarkup(createElement(PermissionCards, { cards, dispatch: () => {}, openId: null, onOpen: () => {}, ...props }))

  it('one line per request: its sign, what it wants and where; no buttons to answer unseen', () => {
    const html = stack([card({ detail: 'npm i' }), card({ id: 'q', sessionId: 'z', kind: 'question', project: 'blog', questions: [q('¿Uno?')] })])
    expect(html.match(/class="perm-pill/g)).toHaveLength(2)
    expect(html).toContain('>!<')
    expect(html).toContain('>?<')
    expect(html).toContain('tienda')
    expect(html).toContain('blog')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('perm-btn')
    expect(html).not.toContain('npm i')
  })

  it('opens the picked one whole, with a button to fold it back; the rest stay folded', () => {
    const html = stack([card({ detail: 'uno' }), card({ id: 'z', sessionId: 'z', detail: 'dos' })], { openId: 'z' })
    expect(html).toContain('dos')
    expect(html).toContain('perm-fold')
    expect(html).not.toContain('uno')
    expect(html.match(/class="perm-pill/g)).toHaveLength(1)
  })

  it('a folded one still shows the time left, and how it ended', () => {
    expect(stack([card()])).toMatch(/perm-pill.*perm-timebar/)
    const ended = stack([card({ resolved: { status: 'dismissed', decidedBy: 'terminal', at: Date.now() } })])
    expect(ended).toMatch(/perm-pill.*answered in the terminal/)
    expect(ended).not.toContain('perm-timebar')
  })

  it('without onOpen (the phone) the cards are whole and do not fold', () => {
    const html = renderToStaticMarkup(createElement(PermissionCards, { cards: [card()], dispatch: () => {} }))
    expect(html).toContain('perm-btn')
    expect(html).not.toContain('perm-fold')
  })

  it('no key answers a request nobody can see', () => {
    expect(keyAnswer([card()], 'y', () => false)).toBeNull()
    expect(keyAnswer([card()], 'n', () => false)).toBeNull()
    expect(keyAnswer([card()], 'y', () => true)).toMatchObject({ answer: { decision: 'allow' } })
  })
})
