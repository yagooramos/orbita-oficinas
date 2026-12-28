/**
 * The office's own sessions in the server: routes, trust, what the scene
 * sees of them, and what never leaves them. The engine is a stand-in.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import type { fakeQuery } from './helpers/fake-sdk'
import { listen, loadOffice, officeProtocols, postEvent, removeOffice, type Office } from './helpers'

type Json = Record<string, any>

const sdk = vi.hoisted(() => ({ fake: null as any, key: 'nvapi-x' as string | null, saved: [] as any[], history: {} as Record<string, any[]> }))
const MODELS = [{ value: 'z-ai/glm', displayName: 'GLM' }, { value: 'moonshotai/kimi', displayName: 'Kimi' }]
vi.mock('../server/nvidia/index.js', () => ({
  createNvidia: () => ({
    keys: { get: () => sdk.key }, baseUrl: '', refresh: async () => {},
    models: { list: () => MODELS, first: () => 'z-ai/glm', pick: (...wanted: (string | undefined)[]) => wanted.find(Boolean) ?? 'z-ai/glm' },
    sdk: {
      query: (args: any) => sdk.fake.query(args),
      listSessions: async () => sdk.saved,
      getSessionInfo: async (id: string) => sdk.saved.find(s => s.sessionId === id),
      getSessionMessages: async (id: string) => sdk.history[id] ?? [],
    },
  }),
}))

let office: Office
let work: string
let logged: string[]
const last = () => sdk.fake.last as ReturnType<typeof fakeQuery>['last']

const api = (method: 'get' | 'post' | 'delete', path: string, body?: Json, token: string = office.server.UI_TOKEN) => {
  const req = request(office.server.app)[method](`/office${path}`)
  if (token) void req.set('Authorization', `Bearer ${token}`)
  return body ? req.send(body) : req
}
const folder = (name: string) => { const dir = join(work, name); mkdirSync(dir, { recursive: true }); return dir }
const launch = async (body: Json = {}) => {
  const res = await api('post', '/sessions', { cwd: folder('tienda'), prompt: 'arregla el pago', trust: true, ...body })
  expect(res.status, JSON.stringify(res.body)).toBe(201)
  return res.body.sessionId as string
}
const record = async (id: string) => (await request(office.server.app).get('/sessions').set('Authorization', `Bearer ${office.server.AUTH_TOKEN}`)).body.sessions.filter((s: Json) => s.id === id) as Json[]
const conversation = async (id: string) => (await api('get', `/sessions/${id}/conversation`)).body.items as Json[]
const pending = () => office.server.permissions.pending() as Json[]
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const saved = (sessionId: string, cwd: string, extra: Json = {}) => ({ sessionId, cwd, summary: `charla ${sessionId}`, lastModified: 1, ...extra })
const INIT = { type: 'system', subtype: 'init', apiKeySource: 'none' }
const DONE = { type: 'result', subtype: 'success', is_error: false }

beforeEach(async () => {
  logged = []
  for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args) => { logged.push(args.join(' ')) })
  sdk.fake = (await import('./helpers/fake-sdk')).fakeQuery()
  sdk.key = 'nvapi-x'
  sdk.saved = []
  sdk.history = {}
  work = mkdtempSync(join(tmpdir(), 'office-work-'))
  office = await loadOffice()
})
afterEach(async () => {
  await office.server.officeSessions.shutdown()
  office.server.httpServer.close()
  removeOffice(office)
  rmSync(work, { recursive: true, force: true })
  vi.restoreAllMocks()
})

describe('launching', () => {
  it('needs the key of the page on every route, and opens nothing without it', async () => {
    const id = await launch()
    const before = sdk.fake.sessions.length
    for (const [method, path, body] of [
      ['post', '/sessions', { cwd: folder('tienda'), prompt: 'x', trust: true }], ['get', '/sessions'], ['get', '/recent'], ['get', `/sessions/${id}/conversation`],
      ['post', `/sessions/${id}/messages`, { text: 'x' }], ['post', `/sessions/${id}/interrupt`], ['post', `/sessions/${id}/mode`, { mode: 'edits' }], ['delete', `/sessions/${id}`],
    ] as const) {
      for (const token of ['', 'wrong']) expect((await api(method, path, body, token)).status, `${method} ${path}`).toBe(401)
    }
    expect(sdk.fake.sessions).toHaveLength(before)
    expect(last().sent).toHaveLength(1)
    expect(last().closed).toBe(false)
  })

  it('a folder is trusted once, by name, and only that one', async () => {
    const cwd = folder('nueva')
    const ask = (extra: Json = {}) => api('post', '/sessions', { cwd, prompt: 'x', ...extra })
    expect(await ask()).toMatchObject({ status: 409, body: { error: 'untrusted-folder', cwd } })
    expect(await ask({ trust: 'yes' })).toMatchObject({ status: 409 })
    expect(sdk.fake.sessions).toHaveLength(0)
    expect((await ask({ trust: true })).status).toBe(201)
    expect((await ask()).status).toBe(201)
    expect((await api('post', '/sessions', { cwd: folder('nueva/dentro'), prompt: 'x' })).body.error).toBe('untrusted-folder')
    expect((await api('get', '/sessions')).body.recentFolders).toEqual([cwd])
  })

  it.each([
    [{ prompt: '  ' }, 'empty-prompt'], [{ prompt: 7 }, 'empty-prompt'], [{ prompt: 'x'.repeat(100_001) }, 'too-long'],
    [{ mode: 'bypassPermissions' }, 'bad-mode'], [{ model: '--dangerously-skip-permissions' }, 'bad-model'],
    [{ cwd: 'relativa' }, 'folder-missing'], [{ cwd: '/no/existe' }, 'folder-missing'], [{ cwd: undefined }, 'folder-missing'],
  ])('%j is refused: %s', async (body, error) => {
    expect(await api('post', '/sessions', { cwd: folder('tienda'), prompt: 'x', trust: true, ...body })).toMatchObject({ status: 400, body: { error } })
    expect(sdk.fake.sessions).toHaveLength(0)
    expect((await request(office.server.app).get('/sessions')).body.sessions).toEqual([])
  })

  it('opens nothing until there is a key', async () => {
    sdk.key = null
    expect(await api('post', '/sessions', { cwd: folder('tienda'), prompt: 'x', trust: true })).toMatchObject({ status: 409, body: { error: 'no-key' } })
    expect(sdk.fake.sessions).toHaveLength(0)
    sdk.key = 'nvapi-x'
    await launch()
  })

  it('with no model asked for, takes the first; a conversation goes on with its own', async () => {
    const id = await launch()
    expect(last().options.model).toBe('z-ai/glm')
    expect((await record(id))[0].model).toBe('z-ai/glm')
    sdk.saved = [saved('vieja', folder('tienda'), { model: 'moonshotai/kimi' })]
    expect((await api('post', '/sessions', { resume: 'vieja' })).status).toBe(201)
    expect(last().options.model).toBe('moonshotai/kimi')
  })

  it('takes a long prompt whole', async () => {
    const prompt = 'ñ'.repeat(100_000)
    await launch({ prompt })
    expect(last().sent[0].message.content).toBe(prompt)
  })

  it('takes a folder pasted with quotes, as Windows copies it', async () => {
    expect((await api('post', '/sessions', { cwd: ` "${folder('con espacio')}" `, prompt: 'x', trust: true })).status).toBe(201)
    expect(last().options.cwd).toBe(folder('con espacio'))
  })

  it('says when somebody else is already working in that folder', async () => {
    const first = await api('post', '/sessions', { cwd: folder('tienda'), prompt: 'x', trust: true })
    expect(first.body).toEqual({ sessionId: expect.any(String), sharedFolder: false })
    expect((await api('post', '/sessions', { cwd: folder('tienda'), prompt: 'x' })).body.sharedFolder).toBe(true)
    await postEvent(office.server, { type: 'session_started', sessionId: 'ext', project: 'blog', cwd: folder('blog') })
    expect((await api('post', '/sessions', { cwd: folder('blog'), prompt: 'x', trust: true })).body.sharedFolder).toBe(true)
  })

  it('lists the sessions, the folders and the models of the account', async () => {
    const id = await launch({ mode: 'plan', model: 'sonnet' })
    await wait(5)
    expect((await api('get', '/sessions')).body).toMatchObject({
      sessions: [{ sessionId: id, cwd: folder('tienda'), mode: 'plan', model: 'sonnet', state: 'starting' }],
      recentFolders: [folder('tienda')],
      models: MODELS,
    })
  })
})

describe('talking', () => {
  it('shows what was asked and what Claude answers, and takes more', async () => {
    const id = await launch()
    await last().emit(INIT)
    await last().emit({ type: 'assistant', message: { id: 'm', content: [{ type: 'text', text: 'hecho' }] } })
    expect(await conversation(id)).toMatchObject([{ kind: 'user', text: 'arregla el pago' }, { kind: 'assistant', text: 'hecho', done: true }])
    expect((await api('post', `/sessions/${id}/messages`, { text: 'y las pruebas' })).body).toEqual({ id: expect.any(String), queued: true })
    expect((await conversation(id)).at(-1)).toMatchObject({ text: 'y las pruebas', queued: true })
    expect((await api('post', `/sessions/${id}/messages`, { text: ' ' })).body.error).toBe('empty-prompt')
    expect((await api('post', `/sessions/${id}/interrupt`)).status).toBe(204)
    expect(last().interrupts).toBe(1)
    expect((await api('post', `/sessions/${id}/mode`, { mode: 'edits' })).status).toBe(204)
    expect(await api('post', `/sessions/${id}/mode`, { mode: 'nope' })).toMatchObject({ status: 400, body: { error: 'bad-mode' } })
    expect((await api('delete', `/sessions/${id}`)).status).toBe(204)
    expect(await record(id)).toMatchObject([{ state: 'ended' }])
    for (const path of ['messages', 'interrupt']) expect(await api('post', `/sessions/${id}/${path}`, { text: 'x' })).toMatchObject({ status: 404, body: { error: 'unknown-session' } })
    expect((await api('get', `/sessions/${id}/conversation`)).status).toBe(404)
  })

  it('@project in the general chat reaches it at once', async () => {
    const id = await launch()
    await last().emit(DONE)
    const res = await request(office.server.app).post('/chat').set('Authorization', `Bearer ${office.server.UI_TOKEN}`).send({ sender: 'Boss', text: '@tienda SECRETO-123 sube la versión' })
    expect(res.status).toBe(200)
    await wait(5)
    expect(last().sent.at(-1)?.message.content).toBe('SECRETO-123 sube la versión')
    expect((await conversation(id)).at(-1)).toMatchObject({ kind: 'user', text: 'SECRETO-123 sube la versión' })
    expect(logged.join('\n')).not.toContain('SECRETO-123')
  })
})

describe('recent conversations', () => {
  it('leaves out the open ones, own or not, and says which folder is gone', async () => {
    const cwd = folder('tienda')
    sdk.saved = [saved('a', cwd, { lastModified: 3 }), saved('gone', '/no/existe', { lastModified: 2 }), saved('ext', cwd)]
    await postEvent(office.server, { type: 'session_started', sessionId: 'ext', project: 'tienda', cwd })
    const own = await launch()
    sdk.saved.push(saved(own, cwd))
    expect((await api('get', '/recent')).body.sessions).toEqual([
      { sessionId: 'a', title: 'charla a', cwd, lastModified: 3, folderExists: true },
      { sessionId: 'gone', title: 'charla gone', cwd: '/no/existe', lastModified: 2, folderExists: false },
    ])
  })

  it('one goes on where it was, in its own folder, with what was said', async () => {
    const cwd = folder('tienda')
    sdk.saved = [saved('old', cwd)]
    sdk.history.old = [{ type: 'user', uuid: 'u1', parent_tool_use_id: null, message: { role: 'user', content: 'lo de ayer' }, timestamp: '2026-12-26T10:00:00Z' }]
    expect(await launch({ resume: 'old', prompt: '', cwd: undefined })).toBe('old')
    expect(last().options).toMatchObject({ resume: 'old', cwd })
    await api('post', '/sessions/old/messages', { text: 'sigue' })
    expect((await conversation('old')).map(i => i.text)).toEqual(['lo de ayer', 'sigue'])
    expect((await api('get', '/sessions')).body.sessions[0].title).toBe('charla old')
    // Once here, it is not opened again
    expect(await api('post', '/sessions', { resume: 'old', trust: true })).toMatchObject({ status: 409, body: { error: 'session-open' } })
  })

  it('one whose folder is gone, or that nobody knows, opens nothing', async () => {
    sdk.saved = [saved('gone', '/no/existe')]
    expect(await api('post', '/sessions', { resume: 'gone', prompt: 'x', trust: true })).toMatchObject({ status: 400, body: { error: 'folder-missing' } })
    expect(await api('post', '/sessions', { resume: 'nadie', cwd: folder('tienda'), prompt: 'x', trust: true })).toMatchObject({ status: 404, body: { error: 'unknown-session' } })
    expect((await request(office.server.app).get('/sessions')).body.sessions).toEqual([])
  })

  it('one still open in a terminal can only be copied', async () => {
    const cwd = folder('tienda')
    sdk.saved = [saved('ext', cwd)]
    sdk.history.ext = [{ type: 'user', uuid: 'u1', parent_tool_use_id: null, message: { role: 'user', content: 'en la terminal' } }]
    await postEvent(office.server, { type: 'session_started', sessionId: 'ext', project: 'tienda', cwd })
    expect(await api('post', '/sessions', { resume: 'ext', trust: true })).toMatchObject({ status: 409, body: { error: 'session-open' } })
    const copy = await launch({ resume: 'ext', fork: true, prompt: '' })
    expect(copy).not.toBe('ext')
    expect(last().options).toMatchObject({ resume: 'ext', forkSession: true, sessionId: copy })
    expect((await conversation(copy)).map(i => i.text)).toEqual(['en la terminal'])
  })

  it('after a restart the ones that were open come first, and none is launched', async () => {
    const cwd = folder('tienda')
    const id = await launch({ mode: 'edits', model: 'sonnet' })
    await last().emit(INIT)
    const { dir } = office
    await office.server.officeSessions.shutdown()
    sdk.saved = [saved('newer', cwd, { lastModified: 9 }), saved(id, cwd)]
    const launched = sdk.fake.sessions.length
    office = await loadOffice({ dir })
    expect((await request(office.server.app).get('/sessions')).body.sessions).toEqual([])
    expect((await api('get', '/recent')).body.sessions).toMatchObject([{ sessionId: id, wasOpen: true, mode: 'edits', model: 'sonnet' }, { sessionId: 'newer' }])
    expect(sdk.fake.sessions).toHaveLength(launched)
    // The folder is still trusted
    expect((await api('post', '/sessions', { cwd, prompt: 'x' })).status).toBe(201)
  })
})

describe('in the scene', () => {
  it('is there once, as one of the office, whatever else tells of it', async () => {
    const id = await launch()
    await last().hook('UserPromptSubmit', { prompt: 'arregla el pago' })
    expect(await record(id)).toMatchObject([{ id, origin: 'office', project: 'tienda', state: 'active', main: { state: 'working' } }])
    await postEvent(office.server, { type: 'session_started', sessionId: 'ext', project: 'blog', cwd: '/x' })
    expect((await record('ext'))[0].origin).toBe('external')
  })

  it('a hook of its own moves it exactly as POST /event would', async () => {
    const id = await launch()
    const read = { tool_name: 'Read', tool_input: { file_path: '/a/pago.ts' }, tool_use_id: 't' }
    await last().hook('PreToolUse', read)
    expect((await record(id))[0].main.state).toBe('working')
    await last().hook('PreToolUse', { tool_name: 'Agent', tool_use_id: 'toolu_A', tool_input: { description: 'Revisar', subagent_type: 'general-purpose' } })
    await last().hook('SubagentStart', { agent_id: 'sub1', agent_type: 'general-purpose' })
    const agents = () => Array.from(office.server.activeAgents.values() as Iterable<Json>)
    expect(agents()).toMatchObject([{ sessionId: id, state: 'new-hire' }])
    await last().hook('SubagentStop', { agent_id: 'sub1', agent_type: 'general-purpose', last_assistant_message: 'ok' })
    expect(agents()).toMatchObject([{ state: 'completed' }])
    await last().hook('Stop', { last_assistant_message: 'listo', background_tasks: [], session_crons: [] })
    expect((await record(id))[0].main.state).toBe('idle')
  })

  it('an interrupted turn, which has no Stop, ends too', async () => {
    const id = await launch()
    await last().hook('UserPromptSubmit', { prompt: 'x' })
    await last().emit({ ...DONE, subtype: 'error_during_execution', is_error: true, terminal_reason: 'aborted_tools' })
    expect((await record(id))[0].main.state).toBe('idle')
  })

  it('a session that breaks stays, in error, and says why in its conversation', async () => {
    const id = await launch()
    await last().end(new Error('exited with code 1'))
    expect(await record(id)).toMatchObject([{ state: 'active', main: { state: 'error', error: { error: 'crashed' } } }])
    expect((await conversation(id)).at(-1)).toMatchObject({ code: 'crashed', text: 'exited with code 1' })
    expect(await api('post', `/sessions/${id}/messages`, { text: 'x' })).toMatchObject({ status: 409, body: { error: 'session-ended' } })
    // Taking it up again reads the history once, not twice
    sdk.saved = [saved(id, folder('tienda'))]
    sdk.history[id] = [{ type: 'user', uuid: 'u1', parent_tool_use_id: null, message: { role: 'user', content: 'arregla el pago' } }]
    expect(await launch({ resume: id, prompt: '' })).toBe(id)
    expect((await conversation(id)).map(i => i.text)).toEqual(['arregla el pago'])
    expect((await record(id))[0].main.state).toBe('idle')
  })

  it('is not swept away for being quiet', async () => {
    const id = await launch()
    office.server.sweepStale(Date.now() + 24 * 3_600_000)
    expect((await record(id))[0].state).toBe('active')
  })
})

describe('the raised hand', () => {
  it('a robot waiting its turn with NVIDIA shows it, and goes back to work when it comes', async () => {
    const id = await launch()
    await last().hook('UserPromptSubmit', { prompt: 'x' })
    const main = async () => (await record(id))[0].main
    expect((await main()).state).toBe('working')
    await last().emit({ type: 'system', subtype: 'turn_wait', waiting: true })
    expect(await main()).toMatchObject({ state: 'needs-you', needsYou: { kind: 'quota' } })
    await last().emit({ type: 'system', subtype: 'turn_wait', waiting: false })
    expect((await main()).state).toBe('working')
    expect((await main()).needsYou).toBeUndefined()
  })

  const hand = async (id: string) => { const { main } = (await record(id))[0]; return main.state === 'needs-you' ? main.needsYou : null }

  it('goes up with the request and its kind, and comes down with the answer', async () => {
    const id = await launch()
    await last().hook('UserPromptSubmit', { prompt: 'x' })
    const answer = last().ask('AskUserQuestion', { questions: [{ question: '¿Color?', header: 'C', options: [{ label: 'rojo' }], multiSelect: false }] })
    await wait(320)
    expect(await hand(id)).toMatchObject({ kind: 'question' })
    const [{ id: requestId }] = pending()
    const res = await request(office.server.app).post(`/permission/${requestId}`).set('Authorization', `Bearer ${office.server.UI_TOKEN}`).send({ decision: 'answer', answers: { '¿Color?': 'azul' } })
    expect(res.status).toBe(200)
    expect(await answer).toMatchObject({ behavior: 'allow' })
    expect(await hand(id)).toBeNull()
    expect((await record(id))[0].main.state).toBe('working')
  })

  it('stays up while Claude goes on with other things, until the last request is answered', async () => {
    const id = await launch()
    await last().hook('UserPromptSubmit', { prompt: 'x' })
    void last().ask('Bash', { command: 'npm i' })
    void last().ask('Write', { file_path: '/a' })
    await wait(320)
    await last().hook('PreToolUse', { tool_name: 'Read', tool_input: { file_path: '/b' } })
    await last().hook('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm i' }, tool_response: {} })
    await last().hook('PostToolBatch', { tool_calls: [{}, {}] })
    expect(await hand(id)).toMatchObject({ kind: 'permission' })
    expect(pending()).toHaveLength(2)
    office.server.permissions.decide(pending()[1].id, 'allow')
    await wait(320)
    expect(await hand(id)).toMatchObject({ toolName: 'Bash' })
    office.server.permissions.decide(pending()[0].id, 'allow')
    expect(await hand(id)).toBeNull()
  })

  it('comes down when Claude Code withdraws the request, and when the session closes', async () => {
    const id = await launch()
    const answer = last().ask('Bash', { command: 'x' })
    await wait(320)
    expect(await hand(id)).not.toBeNull()
    answer.abort()
    expect(await hand(id)).toBeNull()
    void last().ask('Bash', { command: 'x' })
    await api('delete', `/sessions/${id}`)
    expect(pending()).toEqual([])
    expect((await record(id))[0].main.state).toBe('idle')
  })
})

describe('what never leaves', () => {
  it('the console has no word of what is said, asked or run', async () => {
    const id = await launch({ prompt: 'SECRETO-123 arregla' })
    const S = 'SECRETO-123'
    await last().emit(INIT)
    await last().hook('UserPromptSubmit', { prompt: S })
    await last().hook('PreToolUse', { tool_name: 'Bash', tool_input: { command: `vercel deploy ${S}` } })
    await last().hook('PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: `npm test ${S}` }, error: `Exit code 1\n${S}` })
    await last().hook('PreToolUse', { tool_name: 'Agent', tool_use_id: 'toolu_A', tool_input: { description: 'TITULO-9', subagent_type: 'general-purpose', prompt: S } })
    await last().hook('TaskCreated', { task_id: '1', task_subject: S })
    void last().ask('Bash', { command: S })
    await wait(320)
    office.server.permissions.decide(pending()[0].id, { decision: 'deny', message: S })
    const withdrawn = last().ask('Bash', { command: S })
    withdrawn.abort()
    await last().hook('Stop', { last_assistant_message: S, background_tasks: [], session_crons: [] })
    await last().hook('StopFailure', { error: 'unknown', error_details: S, last_assistant_message: S })
    await last().emit({ type: 'assistant', message: { id: 'm', content: [{ type: 'text', text: S }] } })
    await last().end(new Error(S))
    expect(await conversation(id)).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'crashed', text: S })]))
    expect(logged.filter(l => l.includes(S) || l.includes('TITULO-9'))).toEqual([])
    // Nor do the files the office keeps
    for (const file of ['office-sessions.json', 'agents.json']) expect(readFileSync(join(office.dir, file), 'utf8')).not.toContain(S)
    const { messages } = (await request(office.server.app).get('/chat?transcript=1').set('Authorization', `Bearer ${office.server.AUTH_TOKEN}`)).body
    expect(JSON.stringify(messages)).not.toContain(S)
  })

  it('a page without the key, and the phone that only watches, get none of the conversation', async () => {
    const port = await listen(office.server.httpServer)
    const connect = async (protocols: string[]) => {
      const got: Json[] = []
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, protocols)
      ws.on('message', data => got.push(JSON.parse(String(data))))
      await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject) })
      await wait(20)
      return { ws, got }
    }
    const trusted = await connect(officeProtocols(office.server))
    const viewer = await connect([office.server.WS_PROTOCOL])
    await launch({ prompt: 'SECRETO-123' })
    await last().emit({ type: 'stream_event', event: { type: 'message_start', message: { id: 'm' } } })
    await last().emit({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } } })
    await last().emit({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'SECRETO-123' } } })
    void last().ask('Bash', { command: 'ls' })
    await wait(80)
    const types = trusted.got.map(e => e.type)
    expect(types).toEqual(expect.arrayContaining(['conversation_item', 'conversation_delta', 'office_session', 'permission_request']))
    const late = await connect([office.server.WS_PROTOCOL])
    for (const { got } of [viewer, late]) {
      expect(JSON.stringify(got)).not.toContain('SECRETO-123')
      expect(got.map(e => e.type)).not.toContain('conversation_item')
    }
    for (const event of trusted.got) if (/^(conversation_|office_)/.test(event.type)) expect(office.server.redactForLan(event)).toBeNull()
    expect(logged.filter(l => /\[broadcast\] conversation_/.test(l))).toEqual([])
    // A page that has the key starts from the sessions as they are
    const again = await connect(officeProtocols(office.server))
    expect(again.got.find(e => e.type === 'snapshot')?.officeSessions).toMatchObject([{ title: 'SECRETO-123' }])
    for (const c of [trusted, viewer, late, again]) c.ws.terminate()
  })
})

it('stopping the server closes every session', async () => {
  await listen(office.server.httpServer)
  await launch()
  await launch({ cwd: folder('blog') })
  await new Promise(resolve => office.server.httpServer.close(resolve))
  expect(sdk.fake.sessions.map((s: Json) => s.closed)).toEqual([true, true])
})
