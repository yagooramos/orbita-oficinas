/** server/nvidia/engine.js: a whole robot, against a stand-in for NVIDIA and on real files. */
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createEngine } from '../server/nvidia/engine.js'
import { createHistory } from '../server/nvidia/history.js'
import { createQueue } from '../server/nvidia/queue.js'
import { HOOK_EVENTS } from '../shared/hook-event.mjs'
import { call, fail, say, startMockNvidia } from './mock-nvidia.mjs'

type Json = Record<string, any>
type Reply = (body: Json, n: number) => Json | Promise<Json>
const MODEL = 'z-ai/glm'
const shell = process.platform === 'win32' ? 'PowerShell' : 'Bash'

let cwd: string, home: string
let api: Awaited<ReturnType<typeof startMockNvidia>>
let history: ReturnType<typeof createHistory>
let robots: { close(): void }[]

beforeEach(() => {
  cwd = realpathSync(mkdtempSync(join(tmpdir(), 'nve-')))
  home = mkdtempSync(join(tmpdir(), 'nvh-'))
  history = createHistory({ dir: home })
  robots = []
})
afterEach(async () => {
  robots.forEach(r => r.close())
  await api.close()
  rmSync(cwd, { recursive: true, force: true })
  rmSync(home, { recursive: true, force: true })
})

async function hire(reply: Reply | Json[], { answer = () => ({ behavior: 'allow' }), key = 'nvapi-x', context, engine = {}, ...options }: Json = {}) {
  let n = 0
  api = await startMockNvidia(Array.isArray(reply) ? () => reply[Math.min(n++, reply.length - 1)] : reply as any)
  const { query } = createEngine({
    getKey: () => key, history, baseUrl: api.url, queue: createQueue(), waitNoticeMs: 0, retryMs: 5,
    modelInfo: (id: string) => ({ id, name: id, context: context ?? 200_000, output: 8000 }), models: () => [], ...engine,
  })
  const messages: Json[] = [], hooks: Json[] = [], asked: Json[] = []
  const inbox: Json[] = []
  let wake = () => {}, sent = 0
  async function* prompt() { for (;;) { if (inbox.length) yield inbox.shift()!; else await new Promise<void>(r => { wake = r }) } }
  const session = query({
    prompt: prompt(),
    options: {
      cwd, sessionId: 's1', model: MODEL, permissionMode: 'default', env: process.env, ...options,
      hooks: Object.fromEntries(HOOK_EVENTS.map(e => [e, [{ hooks: [async (p: Json) => { hooks.push(p); return {} }] }]])),
      canUseTool: async (tool: string, input: Json, o: Json) => { asked.push({ tool, input, ...o }); return answer(tool, input, o) },
    },
  })
  const over = (async () => { for await (const m of session) messages.push(m) })()
  const robot = {
    session, messages, hooks, asked, over,
    say(text: string) { inbox.push({ type: 'user', uuid: `u${++sent}`, message: { role: 'user', content: text } }); wake() },
    until: async (ok: () => unknown) => { for (let i = 0; !ok(); i++) { if (i > 400) throw new Error(`never happened; ${JSON.stringify(messages.slice(-3))}`); await new Promise(r => setTimeout(r, 10)) } },
    results: () => messages.filter(m => m.type === 'result'),
    async turn(text: string) { const before = robot.results().length; robot.say(text); await robot.until(() => robot.results().length > before); return robot.results().at(-1)! },
    toolResults: () => messages.filter(m => m.type === 'user').flatMap(m => m.message.content).filter((b: Json) => b.type === 'tool_result'),
    close: () => session.close(),
  }
  robots.push(robot)
  return robot
}
const sentTo = (n: number) => api.chats()[n].body.messages as Json[]
const named = (hooks: Json[], name: string) => hooks.filter(h => h.hook_event_name === name)

describe('a turn', () => {
  it('answers: the text comes in pieces and then whole, and the turn ends', async () => {
    const r = await hire([say('Hola, soy un robot')])
    expect(await r.turn('hola')).toMatchObject({ is_error: false })
    expect(r.messages[0]).toMatchObject({ type: 'system', subtype: 'init', session_id: 's1', permissionMode: 'default', model: MODEL })
    const text = r.messages.filter(m => m.event?.type === 'content_block_delta').map(m => m.event.delta.text).join('')
    expect(text).toBe('Hola, soy un robot')
    const start = r.messages.find(m => m.event?.type === 'message_start')!
    expect(r.messages.find(m => m.type === 'assistant')!.message).toEqual({ id: start.event.message.id, content: [{ type: 'text', text }] })
    expect(named(r.hooks, 'UserPromptSubmit')[0]).toMatchObject({ prompt: 'hola', session_id: 's1', cwd })
    expect(named(r.hooks, 'Stop')[0]).toMatchObject({ last_assistant_message: text })
  })

  it('tells the model where it is, and asks for a long enough answer', async () => {
    writeFileSync(join(cwd, 'AGENTS.md'), 'Aquí se usan tabuladores.')
    const r = await hire([say('ok')])
    await r.turn('hola')
    const { body } = api.chats()[0]
    expect(body.max_tokens).toBe(8000)
    expect(body.messages[0].role).toBe('system')
    expect(body.messages[0].content).toContain(cwd)
    expect(body.messages[0].content).toContain('Aquí se usan tabuladores.')
    expect(body.messages[1]).toEqual({ role: 'user', content: 'hola' })
  })

  it('reads a file on its own and goes on with what it says', async () => {
    writeFileSync(join(cwd, 'precio.txt'), '42')
    const r = await hire([call([['Read', { file_path: 'precio.txt' }]], { text: 'Miro.', reasoning: 'a ver' }), say('Son 42')])
    await r.turn('¿precio?')
    expect(r.asked).toEqual([])
    const [, , assistant, tool] = sentTo(1)
    expect(assistant).toMatchObject({ role: 'assistant', content: 'Miro.', reasoning_content: 'a ver', tool_calls: [{ type: 'function', function: { name: 'Read', arguments: '{"file_path":"precio.txt"}' } }] })
    expect(tool).toEqual({ role: 'tool', tool_call_id: assistant.tool_calls[0].id, content: '1\t42' })
    const use = r.messages.find(m => m.type === 'assistant')!.message.content[1]
    expect(use).toMatchObject({ type: 'tool_use', name: 'Read' })
    expect(r.toolResults()).toEqual([{ type: 'tool_result', tool_use_id: use.id, content: '1\t42', is_error: false }])
    expect(named(r.hooks, 'PreToolUse')[0]).toMatchObject({ tool_name: 'Read', tool_use_id: use.id })
    expect(named(r.hooks, 'PostToolUse')).toHaveLength(1)
  })

  it('goes on in the same conversation', async () => {
    const r = await hire([say('uno'), say('dos')])
    await r.turn('a'); await r.turn('b')
    expect(sentTo(1).slice(1).map(m => m.content)).toEqual(['a', 'uno', 'b'])
  })

  it('reads what you write while it works, before its next step', async () => {
    let r: Awaited<ReturnType<typeof hire>>
    r = await hire(async (_b, n) => {
      if (n > 1) return say('hecho')
      r.say('y en azul')
      await new Promise(done => setTimeout(done, 30))
      return call([['Glob', { pattern: '*' }]])
    })
    await r.turn('píntalo')
    expect(sentTo(1).at(-1)).toEqual({ role: 'user', content: 'y en azul' })
    expect(r.messages.some(m => m.user_message_uuids?.includes('u2'))).toBe(true)
    expect(r.results()).toHaveLength(1)
  })
})

describe('permissions', () => {
  const write = call([['Write', { file_path: 'a.txt', content: 'x' }]])

  it('asks before writing, with what "always" would mean, and writes only then', async () => {
    let there: boolean | undefined
    const r = await hire([write, say('hecho')], { answer: () => { there = existsSync(join(cwd, 'a.txt')); return { behavior: 'allow' } } })
    await r.turn('escribe')
    expect(there).toBe(false)
    expect(r.asked).toMatchObject([{ tool: 'Write', input: { file_path: 'a.txt', content: 'x' }, suggestions: [{ type: 'setMode', mode: 'acceptEdits' }] }])
    expect(readFileSync(join(cwd, 'a.txt'), 'utf8')).toBe('x')
  })

  it('a no is a no: nothing is written, and the model hears why', async () => {
    const r = await hire([write, say('vale')], { answer: () => ({ behavior: 'deny', message: 'mejor en b.txt' }) })
    await r.turn('escribe')
    expect(existsSync(join(cwd, 'a.txt'))).toBe(false)
    expect(sentTo(1).at(-1)!.content).toContain('mejor en b.txt')
    expect(r.messages.find(m => m.tool_result_meta)!.tool_result_meta[0]).toMatchObject({ permission_decision: { decision: 'reject' } })
    expect(named(r.hooks, 'PostToolUse')).toHaveLength(0)
  })

  it('"always" for an edit changes the mode of the session, and says so', async () => {
    const r = await hire([write, call([['Write', { file_path: 'b.txt', content: 'y' }]]), say('ya')], { answer: (_t: string, _i: Json, o: Json) => ({ behavior: 'allow', updatedPermissions: o.suggestions }) })
    await r.turn('escribe')
    expect(r.asked).toHaveLength(1)
    expect(existsSync(join(cwd, 'b.txt'))).toBe(true)
    expect(r.messages.some(m => m.type === 'system' && m.permissionMode === 'acceptEdits')).toBe(true)
  })

  it('an answer that fails is a no', async () => {
    const r = await hire([write, say('vale')], { answer: () => { throw new Error('ay') } })
    await r.turn('escribe')
    expect(existsSync(join(cwd, 'a.txt'))).toBe(false)
  })

  it('a question comes back with the answers', async () => {
    const questions = [{ question: '¿Color?', header: 'Color', options: [{ label: 'Rojo', description: '' }, { label: 'Azul', description: '' }] }]
    // Some models send the list as a text
    const r = await hire([call([['AskUserQuestion', { questions: JSON.stringify(questions) }]]), say('ok')], {
      answer: (_t: string, input: Json) => ({ behavior: 'allow', updatedInput: { ...input, answers: { '¿Color?': 'Azul' } } }),
    })
    await r.turn('pinta')
    expect(r.asked[0]).toMatchObject({ tool: 'AskUserQuestion', input: { questions } })
    expect(sentTo(1).at(-1)!.content).toMatch(/¿Color\?.*Azul/s)
  })

  it('a plan: it can only read until the plan is approved', async () => {
    const r = await hire([write, call([['ExitPlanMode', { plan: '# Plan' }]]), write, say('hecho')], { permissionMode: 'plan' })
    await r.turn('planea')
    expect(api.chats()[0].body.tools.map((t: Json) => t.function.name)).not.toContain('Write')
    expect(r.toolResults()[0]).toMatchObject({ is_error: true, content: expect.stringMatching(/plan mode/) })
    expect(r.asked.map(a => a.tool)).toEqual(['ExitPlanMode', 'Write'])
    expect(r.messages.some(m => m.type === 'system' && m.permissionMode === 'default')).toBe(true)
    expect(api.chats()[2].body.tools.map((t: Json) => t.function.name)).toContain('Write')
  })

  it('the mode can be changed meanwhile', async () => {
    const r = await hire([say('a'), write, say('b')])
    await r.turn('hola')
    await r.session.setPermissionMode('acceptEdits')
    await r.turn('escribe')
    expect(r.asked).toEqual([])
  })
})

describe('when the model does odd things', () => {
  it('broken arguments, or a tool that is not there, are explained to it', async () => {
    const r = await hire([call([['Read', '{"file_path": "a']]), call([['Teleport', {}]]), say('perdón')])
    expect(await r.turn('hola')).toMatchObject({ is_error: false })
    expect(r.toolResults().map((t: Json) => t.is_error)).toEqual([true, true])
    expect(r.asked).toEqual([])
    // What goes back to the API is always valid JSON
    expect(JSON.parse(sentTo(1)[2].tool_calls[0].function.arguments)).toEqual({})
  })
  it('an answer with nothing in it gets a nudge, and in the end is a failure', async () => {
    const r = await hire([say('')])
    expect(await r.turn('hola')).toMatchObject({ is_error: true })
    expect(api.chats().length).toBe(3)
  })
  it('does not repeat the same call for ever', async () => {
    const r = await hire(() => call([['Glob', { pattern: '*' }]]))
    expect(await r.turn('hola')).toMatchObject({ is_error: true })
    expect(api.chats().length).toBeLessThan(12)
    expect(r.messages.some(m => m.error === 'stuck')).toBe(true)
  })
})

describe('when NVIDIA says no', () => {
  it('waits its turn after a limit, says so, and goes on', async () => {
    const r = await hire([fail(429, '', { 'retry-after': '0.05' }), say('ya')])
    expect(await r.turn('hola')).toMatchObject({ is_error: false })
    const waits = r.messages.filter(m => m.subtype === 'turn_wait').map(m => m.waiting)
    expect(waits).toEqual([true, false])
  })
  it('tries again when it is overloaded, without leaving half answers behind', async () => {
    const half = { ...say('Hola a todos'), chunks: say('Hola a todos').chunks.slice(0, 2), cut: true }
    const r = await hire([half, say('Hola')])
    await r.turn('hola')
    const ids = r.messages.filter(m => m.event?.type === 'message_start').map(m => m.event.message.id)
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(1)
  })
  it.each([[401, 'authentication_failed'], [402, 'billing_error'], [410, 'model_gone']])('HTTP %i ends the turn with %s, once', async (status, error) => {
    const r = await hire([fail(status, 'motivo')])
    expect(await r.turn('hola')).toMatchObject({ is_error: true })
    expect(api.chats()).toHaveLength(1)
    expect(r.messages.filter(m => m.error)).toMatchObject([{ type: 'assistant', error }])
    expect(named(r.hooks, 'StopFailure')).toHaveLength(1)
  })
  it('after a failure, the next message works, and carries the first one too', async () => {
    const r = await hire([fail(401), say('ahora sí')])
    await r.turn('hola')
    expect(await r.turn('¿sigues?')).toMatchObject({ is_error: false })
    expect(sentTo(1).slice(1)).toEqual([{ role: 'user', content: 'hola\n\n¿sigues?' }])
  })
  it('a model that never says a word shows that it waits, and then ends the turn saying so', async () => {
    const silent: string[] = []
    const r = await hire(() => new Promise<Json>(() => {}) as any, { engine: { silenceMs: 80, quietNoticeMs: 20, onModelSilent: (id: string) => silent.push(id) } })
    expect(await r.turn('hola')).toMatchObject({ is_error: true })
    expect(r.messages.filter(m => m.subtype === 'turn_wait').map(m => m.waiting)).toEqual([true, false])
    expect(r.messages.filter(m => m.error)).toMatchObject([{ error: 'model_silent' }])
    expect(api.chats()).toHaveLength(1)
    expect(silent).toEqual([MODEL])
  })
  it('without a key it says so and asks nobody', async () => {
    const r = await hire([say('x')], { key: null })
    await r.turn('hola')
    expect(r.messages.some(m => m.error === 'authentication_failed')).toBe(true)
    expect(api.chats()).toHaveLength(0)
  })
  it('a model that does not take back its own thinking is asked without it', async () => {
    const r = await hire((body, n) => {
      if (body.messages.some((m: Json) => 'reasoning_content' in m)) return fail(400, 'Extra inputs are not permitted: reasoning_content')
      return n === 1 ? call([['Glob', { pattern: '*' }]], { reasoning: 'mm' }) : say('listo')
    })
    expect(await r.turn('hola')).toMatchObject({ is_error: false })
  })
})

describe('stopping', () => {
  it('in the middle of an answer: keeps what was said and takes the next message', async () => {
    const r = await hire((_b, n) => n === 1 ? say('una respuesta bastante larga', { gapMs: 60 }) : say('dime'))
    r.say('hola')
    await r.until(() => r.messages.some(m => m.event?.type === 'content_block_delta'))
    await r.session.interrupt()
    await r.until(() => r.results().length)
    expect(r.results()[0].terminal_reason).toMatch(/^aborted/)
    expect(r.messages.some(m => m.type === 'user' && /^\[Request interrupted by user/.test(m.message.content[0].text))).toBe(true)
    await r.turn('otra cosa')
    expect(sentTo(1).map(m => m.role)).toEqual(['system', 'user', 'assistant', 'user'])
  })
  it('in the middle of a command: the command dies and the conversation is still valid', async () => {
    const r = await hire([call([[shell, { command: 'node -e "setTimeout(()=>{},20000)"' }]]), say('vale')])
    r.say('espera')
    await r.until(() => r.asked.length)
    await new Promise(done => setTimeout(done, 150))
    const began = Date.now()
    await r.session.interrupt()
    await r.until(() => r.results().length)
    expect(Date.now() - began).toBeLessThan(3000)
    await r.turn('sigue')
    const sent = sentTo(1)
    expect(sent.filter(m => m.role === 'tool').map(m => m.tool_call_id)).toEqual(sent.find(m => m.tool_calls)!.tool_calls.map((c: Json) => c.id))
  })
  it('while it waits for an answer from you: the request is withdrawn', async () => {
    let signal: AbortSignal | undefined
    const r = await hire([call([['Write', { file_path: 'a', content: '' }]])], {
      answer: (_t: string, _i: Json, o: Json) => new Promise(done => { signal = o.signal; o.signal.addEventListener('abort', () => done({ behavior: 'deny', message: '' })) }),
    })
    r.say('escribe')
    await r.until(() => signal)
    await r.session.interrupt()
    await r.until(() => r.results().length)
    expect(signal!.aborted).toBe(true)
    expect(api.chats()).toHaveLength(1)
  })
  it('close ends everything', async () => {
    const r = await hire([say('una respuesta bastante larga', { gapMs: 60 })])
    r.say('hola')
    await r.until(() => r.messages.length > 1)
    r.session.close()
    await r.over
  })
})

describe('helpers', () => {
  it('work on their own, side by side, and only their reports come back', async () => {
    writeFileSync(join(cwd, 'a.txt'), 'A')
    const r = await hire(body => {
      const last = body.messages.at(-1)
      const isHelper = !body.tools.some((t: Json) => t.function.name === 'Agent')
      if (!isHelper) return last.role === 'tool' ? say('juntos') : call([['Agent', { description: 'mira a', prompt: 'lee a' }], ['Agent', { description: 'mira b', prompt: 'busca b', subagent_type: 'Explore' }]])
      return last.role === 'tool' ? say(`informe de ${body.messages[1].content}`) : call([['Read', { file_path: 'a.txt' }]])
    })
    await r.turn('repartid')
    expect(r.toolResults().map((t: Json) => t.content)).toEqual(['informe de lee a', 'informe de busca b'])
    const starts = named(r.hooks, 'SubagentStart')
    expect(starts.map(h => h.agent_type)).toEqual(['general-purpose', 'Explore'])
    expect(named(r.hooks, 'SubagentStop')).toHaveLength(2)
    expect(named(r.hooks, 'PreToolUse').filter(h => h.tool_name === 'Read').map(h => h.agent_id).sort()).toEqual(starts.map(h => h.agent_id).sort())
    expect(named(r.hooks, 'PostToolUse').filter(h => h.tool_name === 'Agent')[0].tool_response).toMatchObject({ status: 'completed', resolvedModel: MODEL, totalToolUseCount: 1 })
    // What they say among themselves is not in the chat
    expect(r.messages.filter(m => m.type === 'assistant')).toHaveLength(2)
    const explorer = api.chats().find(c => c.body.messages[1].content === 'busca b')!
    expect(explorer.body.tools.map((t: Json) => t.function.name)).toEqual(['Read', 'Glob', 'Grep'])
  })
  it('ask for permission in their own name', async () => {
    const r = await hire(body => {
      const last = body.messages.at(-1)
      if (body.tools.some((t: Json) => t.function.name === 'Agent')) return last.role === 'tool' ? say('fin') : call([['Agent', { description: 'x', prompt: 'escribe' }]])
      return last.role === 'tool' ? say('hecho') : call([['Write', { file_path: 'h.txt', content: '' }]])
    })
    await r.turn('ve')
    expect(r.asked).toMatchObject([{ tool: 'Write', agentID: named(r.hooks, 'SubagentStart')[0].agent_id }])
  })
})

describe('memory', () => {
  it('a conversation goes on after the office was closed, under its own id', async () => {
    const first = await hire([call([['Glob', { pattern: '*' }]]), say('hola')])
    await first.turn('soy Ana')
    first.close(); await api.close()
    expect(await history.getSessionInfo('s1')).toMatchObject({ sessionId: 's1', summary: 'soy Ana', cwd, model: MODEL })
    const again = await hire([say('Ana')], { sessionId: undefined, resume: 's1' })
    await again.turn('¿quién soy?')
    expect(sentTo(0).map(m => m.role)).toEqual(['system', 'user', 'assistant', 'tool', 'assistant', 'user'])
    expect(again.messages[0].session_id).toBe('s1')
    expect(await history.listSessions({ limit: 5 })).toHaveLength(1)
  })
  it('a copy leaves the original as it was', async () => {
    const first = await hire([say('hola')])
    await first.turn('original')
    first.close(); await api.close()
    const copy = await hire([say('copia')], { sessionId: 's2', resume: 's1', forkSession: true })
    await copy.turn('sigue')
    expect((await history.getSessionMessages('s1')).length).toBe(2)
    expect((await history.getSessionMessages('s2')).length).toBe(4)
  })
  it('when it no longer fits, it is summed up and goes on, the last request word for word', async () => {
    writeFileSync(join(cwd, 'grande.txt'), 'palabra palabra palabra palabra\n'.repeat(1200))
    const r = await hire(body => {
      if (!body.tools) return say('RESUMEN')
      return body.messages.some((m: Json) => m.role === 'tool') ? say('no debería') : body.messages[1].content.includes('RESUMEN') ? say('listo') : call([['Read', { file_path: 'grande.txt' }]])
    }, { context: 9000 })
    expect(await r.turn('lee el grande')).toMatchObject({ is_error: false })
    expect(r.messages.some(m => m.subtype === 'compact_boundary')).toBe(true)
    expect(sentTo(2)[1].content).toContain('lee el grande')
    expect((await history.getSessionMessages('s1')).some((m: Json) => m.isCompactSummary)).toBe(true)
  })
  it('when NVIDIA says it is too long, it sums up and tries once more', async () => {
    const r = await hire((body, n) => n === 1 ? say('uno') : !body.tools ? say('RESUMEN') : body.messages[1].content.includes('RESUMEN') ? say('dos') : fail(400, 'maximum context length is 10'))
    await r.turn('a')
    expect(await r.turn('b')).toMatchObject({ is_error: false })
  })
})
