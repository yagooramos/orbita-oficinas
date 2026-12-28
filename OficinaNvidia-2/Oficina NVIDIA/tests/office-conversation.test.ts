/**
 * server/office-sessions/conversation.js: the messages of the SDK as the
 * conversation the page shows. The messages have the shape Claude Code
 * 2.1.358 gave them, trimmed.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createConversation, OUTPUT_MAX } from '../server/office-sessions/conversation.js'

type Json = Record<string, any>

let published: Json[]
let talk: ReturnType<typeof createConversation>

beforeEach(() => {
  vi.useFakeTimers()
  published = []
  talk = createConversation({ sessionId: 's', publish: (e: Json) => { published.push(structuredClone(e)) }, now: () => 1000 })
})
afterEach(() => vi.useRealTimers())

const items = () => talk.items() as Json[]
const last = () => items().at(-1)!
const stream = (event: Json, extra: Json = {}) => talk.accept({ type: 'stream_event', event, parent_tool_use_id: null, ...extra })
const assistant = (content: Json[], extra: Json = {}, id = 'msg_1') => talk.accept({ type: 'assistant', uuid: 'u', parent_tool_use_id: null, message: { id, role: 'assistant', content }, ...extra })
const user = (content: unknown, extra: Json = {}) => talk.accept({ type: 'user', uuid: 'u', parent_tool_use_id: null, message: { role: 'user', content }, ...extra })
const result = (extra: Json = {}) => talk.accept({ type: 'result', subtype: 'success', is_error: false, permission_denials: [], ...extra })
const tool = (name: string, input: Json, id = 'toolu_1') => assistant([{ type: 'tool_use', id, name, input }])
const toolResult = (content: unknown, extra: Json = {}, message: Json = {}) => user([{ type: 'tool_result', tool_use_id: 'toolu_1', content, ...extra }], message)

/** What a page that only followed the events ends up with */
function followed() {
  const seen = new Map<string, Json>()
  for (const e of published) {
    if (e.type === 'conversation_item') seen.set(e.item.id, e.item)
    else {
      const item = seen.get(e.id)!
      expect(e.offset).toBe(item.text.length)
      seen.set(e.id, { ...item, text: item.text + e.text })
    }
  }
  return Array.from(seen.values())
}

describe('a reply', () => {
  const begin = () => {
    stream({ type: 'message_start', message: { id: 'msg_1' } })
    stream({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
  }
  const write = (text: string) => stream({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })

  it('that comes in pieces ends as one item, equal to the final message', () => {
    begin()
    for (const piece of ['Ho', 'la, ', 'mundo']) { write(piece); vi.advanceTimersByTime(60) }
    assistant([{ type: 'text', text: 'Hola, mundo' }])
    stream({ type: 'content_block_stop', index: 0 })
    result()
    expect(items()).toEqual([{ kind: 'assistant', id: expect.any(String), text: 'Hola, mundo', at: 1000, done: true }])
    expect(followed()).toEqual(items())
  })

  it('can be read half written', () => {
    begin()
    write('Ho')
    write('la')
    expect(items()).toMatchObject([{ kind: 'assistant', text: 'Hola', done: false }])
  })

  it('is told every 50 ms, not piece by piece', () => {
    begin()
    expect(published).toEqual([])
    write('-')
    vi.advanceTimersByTime(50)
    published = []
    for (let i = 0; i < 10; i++) write('x')
    expect(published).toEqual([])
    vi.advanceTimersByTime(50)
    expect(published).toEqual([{ type: 'conversation_delta', sessionId: 's', id: items()[0].id, text: 'xxxxxxxxxx', offset: 1 }])
    write('y')
    vi.advanceTimersByTime(50)
    expect(published[1]).toMatchObject({ text: 'y', offset: 11 })
  })

  it('and a second block of the same message are two items', () => {
    begin()
    write('uno')
    assistant([{ type: 'text', text: 'uno' }])
    stream({ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'toolu_1', name: 'Read' } })
    tool('Read', { file_path: '/a/pago.ts' })
    stream({ type: 'content_block_start', index: 2, content_block: { type: 'text', text: '' } })
    stream({ type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: 'dos' } })
    assistant([{ type: 'text', text: 'dos' }])
    expect(items().map(i => [i.kind, i.text ?? i.summary, i.done])).toEqual([['assistant', 'uno', true], ['tool', 'pago.ts', undefined], ['assistant', 'dos', true]])
    expect(new Set(items().map(i => i.id)).size).toBe(3)
  })

  it('cut short is finished when the turn is, and says so once', () => {
    begin()
    write('a medi')
    assistant([{ type: 'text', text: 'a medi' }], { aborted: true })
    user([{ type: 'text', text: '[Request interrupted by user]' }])
    result({ subtype: 'error_during_execution', is_error: true, terminal_reason: 'aborted_streaming', errors: [] })
    expect(items()).toMatchObject([{ kind: 'assistant', text: 'a medi', done: true }, { kind: 'notice', level: 'info', code: 'interrupted' }])
    expect(items()).toHaveLength(2)
  })

  it('of a subagent, and what it is told, stay out', () => {
    stream({ type: 'message_start', message: { id: 'msg_9' } }, { parent_tool_use_id: 'toolu_1' })
    assistant([{ type: 'text', text: 'soy el subagente' }], { parent_tool_use_id: 'toolu_1' }, 'msg_9')
    user([{ type: 'text', text: 'espera' }], { parent_tool_use_id: 'toolu_1' })
    expect(items()).toEqual([])
    expect(published).toEqual([])
  })

  it('empty or thought, not said, shows nothing', () => {
    assistant([{ type: 'thinking', thinking: 'mmm' }, { type: 'text', text: '\n' }])
    expect(items()).toEqual([])
  })
})

describe('a tool', () => {
  it('goes from running to ok, with what it was asked and what it said', () => {
    tool('Bash', { command: 'npm test\n--silent' })
    expect(last()).toEqual({ kind: 'tool', id: 'toolu_1', name: 'Bash', summary: 'npm test --silent', detail: 'npm test\n--silent', status: 'running', at: 1000 })
    toolResult([{ type: 'text', text: '12 passed' }])
    expect(last()).toMatchObject({ status: 'ok', output: '12 passed' })
    expect(items()).toHaveLength(1)
    expect(followed()).toEqual(items())
  })

  it('that fails is failed; one somebody refused is denied', () => {
    tool('Bash', { command: 'x' })
    toolResult('exit 1', { is_error: true })
    expect(last()).toMatchObject({ status: 'failed', output: 'exit 1' })
    tool('Bash', { command: 'x' })
    toolResult('usa pnpm', { is_error: true }, { tool_result_meta: [{ id: 'toolu_1', permission_decision: { decision: 'reject', source: 'user_reject' } }] })
    expect(last()).toMatchObject({ status: 'denied', output: 'usa pnpm' })
  })

  it('denied by a rule, which only the end of the turn tells, is denied too', () => {
    tool('Bash', { command: 'x' })
    toolResult('Permission to use Bash has been denied', { is_error: true })
    result({ permission_denials: [{ tool_name: 'Bash', tool_use_id: 'toolu_1' }] })
    expect(last()).toMatchObject({ status: 'denied' })
  })

  it('keeps 4,000 characters of its output and says there was more', () => {
    expect(OUTPUT_MAX).toBe(4000)
    tool('Bash', { command: 'x' })
    toolResult('a'.repeat(4001))
    expect(last().output).toHaveLength(4000)
    expect(last().outputTruncated).toBe(true)
  })

  it('a long command says that it is cut', () => {
    tool('Bash', { command: 'x'.repeat(9000) })
    expect(last().detail).toHaveLength(4000)
    expect(last().detailTruncated).toBe(true)
    tool('Bash', { command: 'npm test' })
    expect(last().detailTruncated).toBeUndefined()
  })

  it('shows a question as its text and a plan as the plan', () => {
    tool('AskUserQuestion', { questions: [{ question: '¿Color?', options: [{ label: 'rojo' }, { label: 'azul' }] }, { question: '¿Talla?', options: [] }] }, 'q')
    expect(last()).toMatchObject({ detail: '¿Color?\n¿Talla?' })
    tool('ExitPlanMode', { plan: '# Plan' }, 'p')
    expect(last()).toMatchObject({ detail: '# Plan' })
  })
})

describe('what you write', () => {
  it('appears at once; queued, it waits at the end until Claude reads it', () => {
    talk.userSent('m1', 'arregla el pago', false)
    talk.userSent('m2', 'y las pruebas', true)
    assistant([{ type: 'text', text: 'voy' }])
    expect(items().map(i => [i.text, i.queued])).toEqual([['arregla el pago', undefined], ['voy', undefined], ['y las pruebas', true]])
    assistant([{ type: 'text', text: 'ahora las pruebas' }], { user_message_uuid: 'm1', user_message_uuids: ['m1', 'm2'] }, 'msg_2')
    expect(items().map(i => [i.text, i.queued])).toEqual([['arregla el pago', undefined], ['voy', undefined], ['y las pruebas', undefined], ['ahora las pruebas', undefined]])
  })

  it('stops being queued when a stream names it, or when the turn ends', () => {
    talk.userSent('m1', 'a', true)
    stream({ type: 'message_start', message: { id: 'msg_1' } }, { user_message_uuid: 'm1' })
    expect(last()).not.toHaveProperty('queued')
    talk.userSent('m2', 'b', true)
    result()
    expect(last()).toMatchObject({ text: 'b' })
    expect(last()).not.toHaveProperty('queued')
    expect(published.at(-1)).toMatchObject({ type: 'conversation_item', item: { id: 'm2' } })
  })

  it('is not repeated when Claude Code says it back', () => {
    talk.userSent('m1', '/compact', false)
    user('<local-command-stdout>Compacted</local-command-stdout>', { isReplay: true })
    user('This session is being continued from a previous conversation that ran out of context.', { isSynthetic: true })
    expect(items()).toHaveLength(1)
  })
})

describe('notices', () => {
  it.each([
    ['authentication_failed', 'login'], ['rate_limit', 'limit'], ['billing_error', 'billing'], ['overloaded', 'overloaded'],
    ['invalid_request', 'error'], ['unknown', 'error'],
  ])('%s is told as %s, once, with what Claude Code said', (error, code) => {
    assistant([{ type: 'text', text: 'Please run /login' }], { error })
    result({ is_error: true, result: 'Please run /login' })
    expect(items()).toEqual([{ kind: 'notice', id: expect.any(String), level: 'error', code, text: 'Please run /login', at: 1000 }])
  })

  it('a reply being retried says why it takes long, and the same notice tells the end', () => {
    talk.accept({ type: 'system', subtype: 'api_retry', attempt: 1, error: 'overloaded' })
    expect(items()).toMatchObject([{ kind: 'notice', level: 'info', code: 'overloaded' }])
    talk.accept({ type: 'system', subtype: 'api_retry', attempt: 2, error: 'overloaded' })
    assistant([{ type: 'text', text: 'Overloaded' }], { error: 'overloaded' })
    result({ is_error: true })
    expect(items()).toMatchObject([{ kind: 'notice', level: 'error', code: 'overloaded', text: 'Overloaded' }])
    expect(items()).toHaveLength(1)
  })

  it('an error only the end of the turn tells', () => {
    result({ subtype: 'error_during_execution', is_error: true, errors: ['No conversation found'] })
    expect(items()).toMatchObject([{ kind: 'notice', level: 'error', code: 'error', text: 'No conversation found' }])
  })

  it('the end of Claude Code itself: nothing stays running', () => {
    tool('Bash', { command: 'x' })
    talk.crashed('exited with code 1')
    expect(items()).toMatchObject([{ kind: 'tool', status: 'failed' }, { kind: 'notice', level: 'error', code: 'crashed', text: 'exited with code 1' }])
  })

  it('waiting for NVIDIA\'s leave is told once a turn, not once a wait', () => {
    const wait = (waiting: boolean) => talk.accept({ type: 'system', subtype: 'turn_wait', waiting })
    wait(true); wait(false); wait(true); wait(false)
    expect(items()).toMatchObject([{ kind: 'notice', level: 'info', code: 'queue' }])
    expect(items()).toHaveLength(1)
    talk.accept({ type: 'result', subtype: 'success', is_error: false })
    wait(true)
    expect(items().filter((i: Json) => i.code === 'queue')).toHaveLength(2)
  })

  it.each([['network', 'network'], ['model_gone', 'model'], ['model_silent', 'silent'], ['stuck', 'stuck'], ['authentication_failed', 'login']])('an answer that fails with %s says %s', (error, code) => {
    talk.accept({ type: 'assistant', error, message: { id: 'm', content: [{ type: 'text', text: 'detalle' }] } })
    talk.accept({ type: 'result', subtype: 'success', is_error: true })
    expect(items()).toMatchObject([{ kind: 'notice', level: 'error', code }])
  })

  it('an answer cut halfway and asked for again is shown once, whole', () => {
    const stream = (event: Json) => talk.accept({ type: 'stream_event', event })
    const start = () => { stream({ type: 'message_start', message: { id: 'm1' } }); stream({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }) }
    const write = (text: string) => stream({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })
    start(); write('Hola, la mi')
    start(); write('Hola, '); write('ya está.')
    expect(items().filter((i: Json) => i.kind === 'assistant')).toMatchObject([{ text: 'Hola, ya está.' }])
  })

  it('a conversation summed up', () => {
    talk.accept({ type: 'system', subtype: 'compact_boundary' })
    expect(items()).toMatchObject([{ kind: 'notice', level: 'info', code: 'compacted' }])
  })
})

describe('the history', () => {
  const h = (type: string, content: unknown, extra: Json = {}) => ({ type, uuid: Math.random().toString(36), session_id: 's', parent_tool_use_id: null, parent_agent_id: null, message: type === 'assistant' ? { id: 'msg_h', role: type, content } : { role: type, content }, timestamp: '2026-12-27T16:41:44.082Z', ...extra })

  it('shows what was said and done, not what Claude Code wrote in your name', () => {
    talk.loadHistory([
      h('user', 'This session is being continued from a previous conversation that ran out of context.', { isCompactSummary: true, is_meta: true }),
      h('user', 'arregla el pago', { uuid: 'm1' }),
      h('assistant', [{ type: 'text', text: 'voy' }]),
      h('assistant', [{ type: 'tool_use', id: 'toolu_1', name: 'Bash', input: { command: 'npm i' } }]),
      h('user', [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'Denied from Claude Office', is_error: true }]),
      h('user', [{ type: 'text', text: '[Request interrupted by user for tool use]' }]),
      h('user', '<command-name>/compact</command-name>\n <command-message>compact</command-message>\n <command-args>en breve</command-args>'),
      h('user', '<local-command-stdout>Compacted </local-command-stdout>'),
      h('user', '<task-notification><task-id>x</task-id></task-notification>'),
      h('user', [{ type: 'text', text: '<system-reminder>ojo</system-reminder>' }, { type: 'text', text: 'mira <div>' }]),
      h('assistant', [{ type: 'text', text: 'de un subagente' }], { parent_tool_use_id: 'toolu_1' }),
    ])
    const at = Date.parse('2026-12-27T16:41:44.082Z')
    expect(items().map(i => [i.kind, i.text ?? i.code ?? i.name, i.status])).toEqual([
      ['notice', 'compacted', undefined],
      ['user', 'arregla el pago', undefined],
      ['assistant', 'voy', undefined],
      ['tool', 'Bash', 'denied'],
      ['notice', 'interrupted', undefined],
      ['user', '/compact en breve', undefined],
      ['user', 'mira <div>', undefined],
    ])
    expect(items().every(i => i.at === at)).toBe(true)
    expect(items()[1].id).toBe('m1')
  })

  it('goes before what is said now, and leaves nothing running', () => {
    talk.userSent('m2', 'sigue', false)
    talk.loadHistory([h('user', 'hola'), h('assistant', [{ type: 'tool_use', id: 't', name: 'Bash', input: { command: 'sleep' } }])])
    expect(items().map(i => i.text ?? i.status)).toEqual(['hola', 'failed', 'sigue'])
  })
})
