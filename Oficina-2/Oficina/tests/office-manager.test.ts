/** server/office-sessions/manager.js: the sessions the office runs itself, with a stand-in for the Agent SDK. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOOK_EVENTS } from '../shared/hook-event.mjs'
import { createSessionManager } from '../server/office-sessions/manager.js'
import { createPermissionStore } from '../server/permissions.js'
import { fakeQuery, MODELS, tick } from './helpers/fake-sdk'

type Json = Record<string, any>

let sdk: ReturnType<typeof fakeQuery>
let store: ReturnType<typeof createPermissionStore>
let manager: ReturnType<typeof createSessionManager>
let hooks: Json[]
let messages: Array<[string, Json]>
let changes: Json[]
let sent: Json[]

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  sdk = fakeQuery()
  store = createPermissionStore({})
  hooks = []
  messages = []
  changes = []
  sent = []
  let n = 0
  manager = createSessionManager({
    query: sdk.query, store, env: { PATH: '/bin', CLAUDECODE: '1' }, uuid: () => `id-${++n}`,
    onHook: (p: Json) => { hooks.push(p) },
    onMessage: (id: string, m: Json) => { messages.push([id, m]) },
    onSent: (sessionId: string, m: Json) => { sent.push({ sessionId, ...m }) },
    onChange: (s: Json) => { changes.push({ ...s }) },
  })
})
afterEach(() => vi.restoreAllMocks())

const start = (extra: Json = {}) => manager.start({ cwd: '/home/me/tienda', prompt: 'arregla el pago', ...extra })
const pending = () => store.pending() as Json[]
const RESULT = { type: 'result', subtype: 'success', is_error: false }

describe('opening a session', () => {
  it('gives the SDK a folder, an id, the usual Claude Code prompt and settings, and the office mark', () => {
    const session = start({ model: 'sonnet' })
    expect(session).toMatchObject({ sessionId: 'id-1', cwd: '/home/me/tienda', mode: 'ask', model: 'sonnet', state: 'starting', title: 'arregla el pago' })
    const { options } = sdk.last
    expect(options).toMatchObject({
      cwd: '/home/me/tienda', sessionId: 'id-1', model: 'sonnet', includePartialMessages: true,
      systemPrompt: { type: 'preset', preset: 'claude_code' },
    })
    expect(options.env).toEqual({ PATH: '/bin', AGENT_OFFICE_SESSION: '1', CLAUDE_AGENT_SDK_CLIENT_APP: 'oficina-claudes' })
    // Left out, the SDK loads user, project and local settings, as the terminal does
    expect(options).not.toHaveProperty('settingSources')
    expect(options).not.toHaveProperty('resume')
  })

  it('writes the prompt as the first message, with an id of its own', async () => {
    start()
    await tick()
    expect(sdk.last.sent).toEqual([{ type: 'user', uuid: 'id-2', parent_tool_use_id: null, message: { role: 'user', content: 'arregla el pago' } }])
  })

  it.each([[undefined, 'default'], ['ask', 'default'], ['edits', 'acceptEdits'], ['plan', 'plan'], ['auto', 'auto']])('mode %s always names its permissionMode: %s', (mode, permissionMode) => {
    start({ mode })
    expect(sdk.last.options.permissionMode).toBe(permissionMode)
    expect(sdk.last.options).not.toHaveProperty('allowDangerouslySkipPermissions')
  })

  it.each(['bypassPermissions', 'dontAsk', 'default', '', 'toString'])('refuses mode %j before opening anything', mode => {
    expect(() => start({ mode })).toThrow(expect.objectContaining({ code: 'bad-mode' }))
    expect(sdk.sessions).toEqual([])
    expect(manager.list()).toEqual([])
  })

  it('goes on with an earlier conversation under its own id, or copies it into a new one', () => {
    start({ resume: 'old', title: 'Arreglar pago' })
    expect(sdk.last.options).toMatchObject({ resume: 'old' })
    expect(sdk.last.options).not.toHaveProperty('sessionId')
    expect(manager.get('old')).toMatchObject({ sessionId: 'old', title: 'Arreglar pago' })

    const copy = start({ resume: 'other', fork: true })
    expect(sdk.last.options).toMatchObject({ resume: 'other', forkSession: true, sessionId: copy.sessionId })
    expect(copy.sessionId).not.toBe('other')
  })

  it('goes on without a prompt: nothing is sent and it waits, idle', async () => {
    const session = start({ resume: 'old', prompt: '' })
    await tick()
    expect(session.state).toBe('idle')
    expect(sdk.last.sent).toEqual([])
  })

  it('never opens the same conversation twice', () => {
    start({ resume: 'old' })
    expect(() => start({ resume: 'old' })).toThrow(expect.objectContaining({ code: 'session-open' }))
    expect(sdk.sessions).toHaveLength(1)
  })

  it('learns the models of the account from the first session', async () => {
    const onModels = vi.fn()
    manager = createSessionManager({ query: sdk.query, store, models: [{ value: 'saved' }], onModels })
    expect(manager.models()).toEqual([{ value: 'saved' }])
    start()
    await tick()
    expect(manager.models()).toEqual(MODELS)
    expect(onModels).toHaveBeenCalledExactlyOnceWith(MODELS)
  })
})

describe('what happens inside', () => {
  it('passes on every hook but the two about permissions, and answers {}', async () => {
    start()
    const names = Object.keys(sdk.last.options.hooks)
    expect(names.sort()).toEqual(HOOK_EVENTS.filter((e: string) => e !== 'PermissionRequest' && e !== 'Notification').sort())
    expect(await sdk.last.hook('PreToolUse', { tool_name: 'Read' })).toEqual({})
    expect(hooks.at(-1)).toMatchObject({ hook_event_name: 'PreToolUse', tool_name: 'Read', session_id: 'id-1', cwd: '/home/me/tienda' })
  })

  it('announces the start and the end itself: the SDK has no hook for them', async () => {
    start()
    expect(hooks).toEqual([{ hook_event_name: 'SessionStart', session_id: 'id-1', cwd: '/home/me/tienda', source: 'startup' }])
    start({ resume: 'old', prompt: '' })
    expect(hooks.at(-1)).toMatchObject({ hook_event_name: 'SessionStart', session_id: 'old', source: 'resume' })
    await manager.close('id-1')
    expect(hooks.at(-1)).toEqual({ hook_event_name: 'SessionEnd', session_id: 'id-1', cwd: '/home/me/tienda', reason: 'other' })
  })

  it('a listener that throws does not reach Claude Code', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    manager = createSessionManager({ query: sdk.query, store, onHook: () => { throw new Error('boom') }, onMessage: () => { throw new Error('boom') } })
    const { sessionId } = start()
    expect(await sdk.last.hook('PreToolUse')).toEqual({})
    await sdk.last.emit({ type: 'system', subtype: 'init', apiKeySource: 'none' })
    expect(manager.get(sessionId)).toMatchObject({ state: 'running', apiKeySource: 'none' })
  })

  it('goes starting, running, idle, and running again when Claude goes on by itself', async () => {
    start()
    await sdk.last.emit({ type: 'system', subtype: 'init', apiKeySource: 'none' })
    expect(manager.get('id-1')).toMatchObject({ state: 'running', apiKeySource: 'none' })
    await sdk.last.emit(RESULT)
    expect(manager.get('id-1')?.state).toBe('idle')
    await sdk.last.emit({ type: 'system', subtype: 'status', status: null })
    expect(manager.get('id-1')?.state).toBe('idle')
    await sdk.last.emit({ type: 'stream_event', event: { type: 'message_start' } })
    expect(manager.get('id-1')?.state).toBe('running')
    expect(messages.map(([id, m]) => [id, m.type])).toEqual([['id-1', 'system'], ['id-1', 'result'], ['id-1', 'system'], ['id-1', 'stream_event']])
    expect(changes.map(c => c.state)).toEqual(['starting', 'running', 'idle', 'running'])
  })

  it('follows a change of mode made by Claude Code, as when a plan is approved', async () => {
    start({ mode: 'plan' })
    await sdk.last.emit({ type: 'system', subtype: 'status', status: null, permissionMode: 'default' })
    expect(manager.get('id-1')?.mode).toBe('ask')
    expect(changes.at(-1)).toMatchObject({ mode: 'ask' })
  })

  it('writing while it works queues the message; at rest it does not', async () => {
    start()
    expect(manager.send('id-1', 'y las pruebas')).toEqual({ id: expect.any(String), queued: true })
    await sdk.last.emit(RESULT)
    const second = manager.send('id-1', 'gracias')
    expect(second.queued).toBe(false)
    expect(manager.get('id-1')?.state).toBe('running')
    await tick()
    expect(sdk.last.sent.map(m => m.message.content)).toEqual(['arregla el pago', 'y las pruebas', 'gracias'])
    expect(sdk.last.sent[2].uuid).toBe(second.id)
    // Everything written is announced, the first prompt included
    expect(sent).toEqual([['arregla el pago', false], ['y las pruebas', true], ['gracias', false]].map(([text, queued], i) => ({ sessionId: 'id-1', id: sdk.last.sent[i].uuid, text, queued })))
  })

  it('interrupts, and changes mode', async () => {
    start()
    await manager.interrupt('id-1')
    expect(sdk.last.interrupts).toBe(1)
    await manager.setMode('id-1', 'edits')
    expect(sdk.last.modes).toEqual(['acceptEdits'])
    expect(manager.get('id-1')?.mode).toBe('edits')
    await expect(manager.setMode('id-1', 'bypassPermissions')).rejects.toMatchObject({ code: 'bad-mode' })
    expect(sdk.last.modes).toEqual(['acceptEdits'])
  })

  it('follows /clear, which goes on under another id: one leaves, the other sits down', async () => {
    start()
    await sdk.last.emit({ type: 'system', subtype: 'init', apiKeySource: 'none' })
    hooks = []
    await sdk.last.emit({ type: 'system', subtype: 'init', apiKeySource: 'none', session_id: 'new' })
    expect(hooks.map(h => [h.hook_event_name, h.session_id])).toEqual([['SessionEnd', 'id-1'], ['SessionStart', 'new']])
    expect(changes.slice(-2)).toMatchObject([{ sessionId: 'id-1', state: 'closed' }, { sessionId: 'new', state: 'running', replaces: 'id-1' }])
    expect(manager.list().map(s => s.sessionId)).toEqual(['new'])
    expect(messages.at(-1)?.[0]).toBe('new')
    manager.send('new', 'hola')
    void sdk.last.ask('Bash', { command: 'ls' })
    expect(pending()).toMatchObject([{ sessionId: 'new' }])
  })

  it('keeps two sessions apart', async () => {
    start()
    start({ cwd: '/home/me/blog', prompt: 'hola' })
    const [a, b] = sdk.sessions
    manager.send('id-1', 'solo a')
    await a.emit(RESULT)
    void b.ask('Bash', { command: 'ls' })
    expect(manager.get(b.options.sessionId)?.state).toBe('starting')
    expect(pending()).toMatchObject([{ sessionId: b.options.sessionId, project: 'blog' }])
    expect(b.sent.map(m => m.message.content)).toEqual(['hola'])
    await manager.close('id-1')
    expect(pending()).toHaveLength(1)
    expect(manager.list()).toHaveLength(1)
  })

  it.each([['send', 'x'], ['interrupt'], ['setMode', 'ask'], ['close']])('%s on an unknown session says so', async (method, ...args) => {
    await expect((async () => (manager as Json)[method]('nope', ...args))()).rejects.toMatchObject({ code: 'unknown-session' })
  })
})

describe('requests', () => {
  const SUGGESTIONS = [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'x'.repeat(500) }], behavior: 'allow', destination: 'localSettings' }]

  it('a permission waits in the store, as one of the office, until somebody answers', async () => {
    start()
    const answer = sdk.last.ask('Bash', { command: 'npm test' }, { defaultToNo: true, suppressAlwaysAllowRule: true, agentID: 'sub-1', suggestions: SUGGESTIONS })
    expect(pending()).toMatchObject([{
      sessionId: 'id-1', origin: 'office', kind: 'permission', toolName: 'Bash', detail: 'npm test', project: 'tienda', cwd: '/home/me/tienda',
      sessionTitle: 'arregla el pago', defaultToNo: true, suppressRemember: true, agentId: 'sub-1', deadline: null, permissionMode: 'default',
    }])
    store.decide(pending()[0].id, 'allow')
    expect(await answer).toEqual({ behavior: 'allow' })
  })

  it('allow and remember gives back the suggestions Claude Code made, not the shortened ones of the card', async () => {
    start()
    const answer = sdk.last.ask('Bash', { command: 'x' }, { suggestions: SUGGESTIONS })
    store.decide(pending()[0].id, 'allow-remember')
    expect(await answer).toEqual({ behavior: 'allow', updatedPermissions: SUGGESTIONS })
  })

  it('a refusal carries the reason, or says where it came from', async () => {
    start()
    const first = sdk.last.ask('Bash', { command: 'npm i' })
    store.decide(pending()[0].id, { decision: 'deny', message: 'usa pnpm' })
    expect(await first).toEqual({ behavior: 'deny', message: 'usa pnpm' })
    const second = sdk.last.ask('Bash', { command: 'npm i' })
    store.decide(pending()[0].id, 'deny')
    expect(await second).toEqual({ behavior: 'deny', message: 'Denied from Claude Office' })
  })

  it('a question goes back with its answers, several options joined', async () => {
    start()
    const input = { questions: [
      { question: '¿Color?', header: 'Color', options: [{ label: 'rojo' }, { label: 'azul' }], multiSelect: false },
      { question: '¿Extras?', header: 'Extras', options: [{ label: 'a' }, { label: 'b' }], multiSelect: true },
    ] }
    const answer = sdk.last.ask('AskUserQuestion', input)
    expect(pending()[0]).toMatchObject({ kind: 'question', questions: [{ question: '¿Color?' }, { question: '¿Extras?', multiSelect: true }] })
    store.decide(pending()[0].id, { decision: 'answer', answers: { '¿Color?': 'verde lima', '¿Extras?': 'a, b' } })
    expect(await answer).toEqual({ behavior: 'allow', updatedInput: { ...input, answers: { '¿Color?': 'verde lima', '¿Extras?': 'a, b' } } })
  })

  it('a plan is approved, or sent back with the comment', async () => {
    start({ mode: 'plan' })
    const plan = { plan: '# Plan\n1. Tocar pago.ts', planFilePath: '/p.md' }
    const ask = () => sdk.last.ask('ExitPlanMode', plan)
    const approved = ask()
    expect(pending()[0]).toMatchObject({ kind: 'plan', plan: plan.plan })
    store.decide(pending()[0].id, 'allow')
    expect(await approved).toEqual({ behavior: 'allow', updatedInput: plan })
    const commented = ask()
    store.decide(pending()[0].id, { decision: 'deny', message: 'sin tocar la base de datos' })
    expect(await commented).toEqual({ behavior: 'deny', message: 'sin tocar la base de datos' })
    const plain = ask()
    store.decide(pending()[0].id, 'deny')
    expect(await plain).toEqual({ behavior: 'deny', message: 'Sigue planificando.' })
  })

  it('withdrawn by Claude Code, the card goes and a late answer is refused', async () => {
    start()
    const answer = sdk.last.ask('Bash', { command: 'x' })
    const { id } = pending()[0]
    answer.abort()
    expect(await answer).toMatchObject({ behavior: 'deny' })
    expect(store.get(id)).toMatchObject({ status: 'resolved_elsewhere' })
    expect(store.decide(id, 'allow')).toMatchObject({ code: 409 })
  })

  it('one that comes already withdrawn never shows', async () => {
    start()
    expect(await sdk.last.ask('Bash', { command: 'x' }, { signal: AbortSignal.abort() })).toMatchObject({ behavior: 'deny' })
    expect(pending()).toEqual([])
  })

  it('closing withdraws everything pending and denies it', async () => {
    start()
    const answers = [sdk.last.ask('Bash', { command: 'a' }), sdk.last.ask('Bash', { command: 'b' })]
    await manager.close('id-1')
    expect((await Promise.all(answers)).map(a => a.behavior)).toEqual(['deny', 'deny'])
    expect(pending()).toEqual([])
    expect(sdk.last.closed).toBe(true)
    expect(manager.get('id-1')).toBeUndefined()
    expect(changes.at(-1)).toMatchObject({ sessionId: 'id-1', state: 'closed' })
  })

  it('denies when the store fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken = { ...store, create: () => { throw new Error('boom') } }
    manager = createSessionManager({ query: sdk.query, store: broken as typeof store })
    start()
    expect(await sdk.last.ask('Bash', { command: 'x' })).toMatchObject({ behavior: 'deny' })
  })
})

describe('the end', () => {
  it.each([['an error', new Error('Claude Code process exited with code 1')], ['no reason', undefined]])('a stream that ends with %s leaves the session failed, with nothing pending', async (_label, error) => {
    start()
    const answer = sdk.last.ask('Bash', { command: 'x' })
    await sdk.last.end(error)
    expect(await answer).toMatchObject({ behavior: 'deny' })
    expect(pending()).toEqual([])
    expect(manager.get('id-1')).toMatchObject({ state: 'failed', ...(error ? { error: error.message } : {}) })
    expect(() => manager.send('id-1', 'hola')).toThrow(expect.objectContaining({ code: 'session-ended' }))
    // and it can be taken up again
    expect(start({ resume: 'id-1' })).toMatchObject({ sessionId: 'id-1', state: 'starting' })
  })

  it('tells what Claude Code wrote before dying', async () => {
    start()
    sdk.last.options.stderr('error: settings.json is broken\n')
    await sdk.last.end(new Error('Claude Code process exited with code 1'))
    expect(manager.get('id-1')?.error).toBe('Claude Code process exited with code 1\nerror: settings.json is broken')
  })

  it('a query that cannot even open is a failed session, not an exception', async () => {
    manager = createSessionManager({ query: () => { throw new Error('no claude.exe') }, store, uuid: () => 'x' })
    expect(start()).toMatchObject({ state: 'failed', error: 'no claude.exe' })
  })

  it('shutdown closes them all without touching what was open', async () => {
    start()
    start({ cwd: '/b' })
    const answer = sdk.last.ask('Bash', { command: 'x' })
    const seen = changes.length
    await manager.shutdown()
    expect(sdk.sessions.map(s => s.closed)).toEqual([true, true])
    expect(await answer).toMatchObject({ behavior: 'deny' })
    expect(changes).toHaveLength(seen)
  })
})
