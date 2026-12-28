/**
 * server/permissions.js as the one store of requests: permissions, questions
 * and plans, from terminal sessions (origin 'external') and from the ones the
 * office runs itself (origin 'office').
 */

import { createHmac } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { loadOffice, postEvent, removeOffice, type Office } from './helpers'
import { MESSAGE_MAX, createPermissionStore, redactPermission } from '../server/permissions.js'

const KEY = 'clave-de-prueba'
const sign = (text: string) => createHmac('sha256', KEY).update(text).digest('hex')
const QUESTIONS = [
  { question: '¿Qué base de datos?', header: 'BD', multiSelect: false, options: [{ label: 'Postgres', description: '' }, { label: 'SQLite', description: '' }] },
  { question: '¿Qué extras?', header: 'Extras', multiSelect: true, options: [{ label: 'Docker', description: '' }, { label: 'CI', description: '' }] },
]
const ANSWERS = { '¿Qué base de datos?': 'Postgres, pero en Docker\nversión 16', '¿Qué extras?': 'Docker, CI' }

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

function office(fields: Record<string, unknown> = {}, opts: Record<string, unknown> = {}) {
  const settled = vi.fn()
  const events: any[] = []
  const store = createPermissionStore({ sign, broadcast: (e: any) => events.push(e), ...opts })
  const { permission, wait } = store.create({ sessionId: 's1', origin: 'office', toolName: 'Bash', summary: 'ls', onSettled: settled, ...fields })
  return { store, settled, events, permission, wait, id: permission.id }
}

describe('requests of the office’s own sessions', () => {
  it('never expire', () => {
    vi.useFakeTimers()
    const { store, permission, wait, id, settled } = office()
    expect(permission).toMatchObject({ status: 'pending', origin: 'office', kind: 'permission', deadline: null })
    expect(wait).toBeNull()
    store.markInteractive('s1')
    vi.advanceTimersByTime(24 * 60 * 60_000)
    expect(store.get(id)).toMatchObject({ status: 'pending', deadline: null })
    expect(settled).not.toHaveBeenCalled()
  })

  it('later activity of the session does not touch them, only settle() withdraws them', () => {
    const { store, id, settled } = office()
    expect(store.resolveSession('s1', 'activity')).toBe(0)
    expect(store.get(id)?.status).toBe('pending')
    store.settle(id, 'resolved_elsewhere')
    expect(store.get(id)?.status).toBe('resolved_elsewhere')
    expect(settled).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id }), null)
    expect(store.decide(id, 'allow')).toMatchObject({ code: 409 })
  })

  it('the first answer wins, and is delivered once', () => {
    const { store, id, settled } = office()
    expect(store.decide(id, { decision: 'allow' }).permission).toMatchObject({ status: 'allowed' })
    expect(store.decide(id, { decision: 'deny' })).toMatchObject({ code: 409 })
    expect(settled).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id }), { decision: 'allow' })
  })

  it('a denial carries its reason; one too long is refused', () => {
    const { store, id, settled } = office()
    expect(store.decide(id, { decision: 'deny', message: 'x'.repeat(MESSAGE_MAX + 1) })).toMatchObject({ code: 400 })
    expect(store.decide(id, { decision: 'deny', message: 7 as any })).toMatchObject({ code: 400 })
    expect(store.decide(id, { decision: 'deny', message: 'usa pnpm' }).permission.status).toBe('denied')
    expect(settled).toHaveBeenCalledWith(expect.anything(), { decision: 'deny', message: 'usa pnpm' })
  })

  it('allow-remember needs suggestions and is refused when Claude Code suppresses it', () => {
    const suggestions = [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }]
    const a = office({ suggestions, suppressRemember: true })
    expect(a.store.decide(a.id, 'allow-remember')).toMatchObject({ code: 400 })
    const b = office({ suggestions })
    expect(b.store.decide(b.id, 'allow-remember').permission.status).toBe('allowed')
  })

  it('a listener that throws does not stop the others or the broadcast', () => {
    const { store, events, id } = office({ onSettled: () => { throw new Error('boom') } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(store.decide(id, 'allow').permission.status).toBe('allowed')
    expect(events.at(-1)).toMatchObject({ type: 'permission_resolved', status: 'allowed' })
  })

  it('nothing of what they ask or answer is printed', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const { store, id } = office({ summary: 'SECRETO-1', detail: 'SECRETO-2' })
    store.decide(id, { decision: 'deny', message: 'SECRETO-3' })
    expect(log.mock.calls.flat().join('\n')).not.toContain('SECRETO')
  })
})

describe('questions and plans', () => {
  it('a question wants every answer, and a free one arrives untouched', () => {
    const { store, id, settled } = office({ kind: 'question', toolName: 'AskUserQuestion', questions: QUESTIONS })
    expect(store.decide(id, 'allow')).toMatchObject({ code: 400 })
    expect(store.decide(id, 'allow-remember')).toMatchObject({ code: 400 })
    expect(store.decide(id, { decision: 'answer' })).toMatchObject({ code: 400 })
    expect(store.decide(id, { decision: 'answer', answers: { '¿Qué extras?': 'CI' } })).toMatchObject({ code: 400 })
    expect(store.decide(id, { decision: 'answer', answers: { ...ANSWERS, '¿Qué extras?': '  ' } })).toMatchObject({ code: 400 })
    expect(store.get(id)?.status).toBe('pending')
    // Only the answers to what was asked go on
    expect(store.decide(id, { decision: 'answer', answers: { ...ANSWERS, otra: 'x' } }).permission.status).toBe('allowed')
    expect(settled).toHaveBeenCalledExactlyOnceWith(expect.anything(), { decision: 'answer', answers: ANSWERS })
  })

  it('a question can be turned down; a plan is allowed or sent back; a permission takes no answers', () => {
    const q = office({ kind: 'question', questions: QUESTIONS })
    expect(q.store.decide(q.id, { decision: 'deny', message: 'luego' }).permission.status).toBe('denied')
    const plan = office({ kind: 'plan', plan: '# Plan', suggestions: [{ type: 'setMode' }] })
    expect(plan.permission).toMatchObject({ kind: 'plan', plan: '# Plan' })
    expect(plan.store.decide(plan.id, { decision: 'answer', answers: ANSWERS })).toMatchObject({ code: 400 })
    expect(plan.store.decide(plan.id, 'allow-remember')).toMatchObject({ code: 400 })
    expect(plan.store.decide(plan.id, 'allow').permission.status).toBe('allowed')
    const p = office()
    expect(p.store.decide(p.id, { decision: 'answer', answers: {} })).toMatchObject({ code: 400 })
  })

  it('the record says what the card needs, and never the answer', () => {
    const { store, id, permission } = office({ kind: 'question', questions: QUESTIONS, detailTruncated: true, defaultToNo: true, suppressRemember: true })
    expect(permission).toMatchObject({ questions: QUESTIONS, detailTruncated: true, defaultToNo: true, suppressRemember: true })
    expect(permission).not.toHaveProperty('onSettled')
    store.decide(id, { decision: 'answer', answers: ANSWERS })
    expect(JSON.stringify(store.get(id))).not.toContain('versión 16')
  })

  it('a read-only client sees that there is a request, not what it says', () => {
    const { permission } = office({ kind: 'question', questions: QUESTIONS, plan: 'p', detail: 'd' })
    const seen = redactPermission(permission) as Record<string, unknown>
    expect(seen).toMatchObject({ kind: 'question', toolName: 'Bash' })
    for (const field of ['questions', 'plan', 'detail', 'suggestions', 'callKey']) expect(seen).not.toHaveProperty(field)
  })
})

describe('the answer to a terminal session', () => {
  it('is signed whole: one changed character is no longer the office’s', () => {
    const store = createPermissionStore({ sign })
    const id = store.create({ sessionId: 's1', toolName: 'AskUserQuestion', kind: 'question', questions: QUESTIONS, nonce: 'n0' }).permission.id
    expect(store.answerFor(id)).toBeNull()
    store.decide(id, { decision: 'answer', answers: ANSWERS })
    const { payload, payloadProof } = store.answerFor(id)!
    expect(JSON.parse(payload)).toEqual({ decision: 'answer', answers: ANSWERS })
    expect(payloadProof).toBe(sign(`office-answer\nn0\n${id}\n${payload}`))
    expect(payloadProof).not.toBe(sign(`office-answer\nn0\n${id}\n${payload.replace('Postgres', 'postgres')}`))
  })
  it('there is none without a nonce', () => {
    const store = createPermissionStore({ sign })
    const id = store.create({ sessionId: 's1', toolName: 'Bash' }).permission.id
    store.decide(id, 'allow')
    expect(store.answerFor(id)).toBeNull()
  })
})

describe('through the server', () => {
  let srv: Office
  beforeAll(async () => { srv = await loadOffice() })
  afterAll(() => removeOffice(srv))
  const ALPHA = { sessionId: 'aaaaaaaa-1111-4111-8111-111111111111', project: 'alpha', cwd: '/home/me/alpha' }
  const ask = (extra: Record<string, unknown>) => postEvent(srv.server, { type: 'session_needs_you', ...ALPHA, promptId: 'p1', answerable: true, nonce: 'n1', ...extra })
  const answer = (id: string, body: object) => request(srv.server.app).post(`/permission/${id}`).set('Authorization', `Bearer ${srv.server.UI_TOKEN}`).send(body)
  const poll = (id: string) => request(srv.server.app).get(`/permission/${id}?wait=1`).set('Authorization', `Bearer ${srv.server.AUTH_TOKEN}`)

  it('a question is posted, answered with long text and read back signed by the hook', async () => {
    const { permissionId: id } = (await ask({ kind: 'question', toolName: 'AskUserQuestion', questions: QUESTIONS })).body
    const listed = (await request(srv.server.app).get('/permissions')).body.permissions
    expect(JSON.stringify(listed)).not.toContain('base de datos')
    const answers = { ...ANSWERS, '¿Qué extras?': 'ñ'.repeat(8000) }
    expect((await answer(id, { decision: 'answer', answers })).status).toBe(200)
    const got = (await poll(id)).body
    expect(JSON.parse(got.payload)).toEqual({ decision: 'answer', answers })
    expect(got.payloadProof).toBe(createHmac('sha256', srv.server.AUTH_TOKEN).update(`office-answer\nn1\n${id}\n${got.payload}`).digest('hex'))
  })

  it('a plan is posted and sent back with a comment', async () => {
    const { permissionId: id } = (await ask({ kind: 'plan', toolName: 'ExitPlanMode', plan: '# Plan\n' + 'x'.repeat(30_000) })).body
    expect(srv.server.permissions.get(id).plan).toHaveLength(30_007)
    expect((await answer(id, { decision: 'deny', message: 'falta la migración' })).status).toBe(200)
    expect(JSON.parse((await poll(id)).body.payload)).toEqual({ decision: 'deny', message: 'falta la migración' })
  })
})
