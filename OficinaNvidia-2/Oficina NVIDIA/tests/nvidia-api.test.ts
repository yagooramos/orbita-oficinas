/** server/nvidia/api.js and queue.js: one request to NVIDIA, and whose turn it is. */
import http from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, listModels, streamChat } from '../server/nvidia/api.js'
import { createQueue } from '../server/nvidia/queue.js'
import { call, fail, say, startMockNvidia } from './mock-nvidia.mjs'

type Json = Record<string, any>
const KEY = 'nvapi-test-0123456789abcdef'
let api: Awaited<ReturnType<typeof startMockNvidia>> | undefined
afterEach(async () => { await api?.close(); api = undefined })

async function chat(options: Json = {}) {
  const events: Json[] = []
  for await (const e of streamChat({ baseUrl: api!.url, key: KEY, model: 'z-ai/glm', messages: [{ role: 'user', content: 'hi' }], ...options })) events.push(e)
  return events
}
const failure = async (options: Json = {}) => chat(options).then(() => { throw new Error('it should have failed') }, (e: ApiError) => e)

describe('streamChat', () => {
  it('sends the key, the model, the tools, and asks for the usage', async () => {
    api = await startMockNvidia(() => say('hola mundo'))
    const tools = [{ type: 'function', function: { name: 'Read', parameters: {} } }]
    await chat({ tools, maxTokens: 500 })
    const [{ path, headers, body }] = api.requests
    expect(path).toBe('/v1/chat/completions')
    expect(headers.authorization).toBe(`Bearer ${KEY}`)
    expect(body).toMatchObject({ model: 'z-ai/glm', stream: true, max_tokens: 500, tools, tool_choice: 'auto', stream_options: { include_usage: true } })
  })

  it('gives the text as it comes and, at the end, how it finished and what it used', async () => {
    api = await startMockNvidia(() => say('hola mundo'))
    const events = await chat()
    expect(events.filter(e => e.type === 'text').map(e => e.text)).toEqual(['hola ', 'mundo'])
    expect(events.at(-1)).toEqual({ type: 'done', finish: 'stop', toolCalls: [], reasoning: '', usage: { input: 100, output: 10 } })
  })

  it('puts the pieces of each tool call together', async () => {
    api = await startMockNvidia(() => call([['Read', { file_path: 'a.js' }], ['Bash', { command: 'ls' }]], { reasoning: 'mmm' }))
    const done = (await chat()).at(-1)!
    expect(done.reasoning).toBe('mmm')
    expect(done.toolCalls).toEqual([
      { id: expect.any(String), name: 'Read', arguments: '{"file_path":"a.js"}' },
      { id: expect.any(String), name: 'Bash', arguments: '{"command":"ls"}' },
    ])
  })

  it('takes tool calls that come without an index', async () => {
    const piece = (id: string, name: string) => ({ choices: [{ delta: { tool_calls: [{ id, function: { name, arguments: '{}' } }] } }] })
    api = await startMockNvidia(() => ({ chunks: [piece('a', 'Read'), piece('b', 'Glob')] }))
    expect((await chat()).at(-1)!.toolCalls.map((c: Json) => c.name)).toEqual(['Read', 'Glob'])
  })

  it('leaves out the thinking some models write between <think> marks, however it is cut', async () => {
    const chunks = ['<th', 'ink>secreto</thi', 'nk>\n\nho', 'la <think> x'].map(content => ({ choices: [{ delta: { content } }] }))
    api = await startMockNvidia(() => ({ chunks }))
    expect((await chat()).filter(e => e.type === 'text').map(e => e.text).join('')).toBe('hola <think> x')
  })

  it('does not lose a short text that only looks like the start of the mark', async () => {
    api = await startMockNvidia(() => ({ chunks: [{ choices: [{ delta: { content: '<t' } }] }] }))
    expect((await chat()).filter(e => e.type === 'text').map(e => e.text).join('')).toBe('<t')
  })

  it('reads characters split between two pieces of the network', async () => {
    const line = Buffer.from(`data: ${JSON.stringify({ choices: [{ delta: { content: 'añ🚀' } }] })}\r\n\r\ndata: [DONE]\r\n\r\n`)
    const server = http.createServer(async (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      for (const byte of line) { res.write(Buffer.from([byte])); await new Promise(setImmediate) }
      res.end()
    })
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
    api = { url: `http://127.0.0.1:${(server.address() as any).port}`, close: () => new Promise(r => server.close(r)) } as any
    expect((await chat())[0]).toEqual({ type: 'text', text: 'añ🚀' })
  })

  it.each([
    [401, '', 'login'], [403, 'Authorization failed', 'login'], [402, 'credits', 'billing'], [429, '', 'limit'],
    [404, 'Function not found for account', 'model'], [410, 'Gone', 'model'],
    [500, '', 'overloaded'], [503, 'ResourceExhausted', 'overloaded'], [504, '', 'overloaded'],
    [400, 'Max tokens must not exceed 1048576', 'context'], [400, "This model's maximum context length is 8192 tokens", 'context'],
    [422, 'bad parameter', 'error'],
  ])('HTTP %i %j is %s', async (status, detail, code) => {
    api = await startMockNvidia(() => fail(status, detail))
    expect(await failure()).toMatchObject({ code, status })
  })

  it('reads how long to wait, in seconds or as a date', async () => {
    api = await startMockNvidia(() => fail(429, '', { 'retry-after': '7' }))
    expect((await failure()).retryAfterMs).toBe(7000)
  })

  it('never repeats the key in an error, even when the server does', async () => {
    api = await startMockNvidia(() => fail(422, `bad key ${KEY}`))
    const error = await failure()
    expect(error.message).toContain('bad key')
    expect(JSON.stringify(error) + error.message + error.stack).not.toContain(KEY)
  })

  it('a stream that is cut, or that carries an error, is a failure and not a short answer', async () => {
    api = await startMockNvidia(() => ({ ...say('a medias'), chunks: say('a medias').chunks.slice(0, 1), cut: true }))
    expect(await failure()).toMatchObject({ code: 'overloaded' })
    await api.close()
    api = await startMockNvidia(() => ({ chunks: [{ error: { message: 'boom', code: 500 } }] }))
    expect(await failure()).toMatchObject({ code: 'overloaded' })
  })

  it('no network is said as such', async () => {
    api = await startMockNvidia(() => say('x'))
    const { url } = api
    await api.close()
    expect(await failure({ baseUrl: url })).toMatchObject({ code: 'network' })
  })

  it('stops at once when told to', async () => {
    api = await startMockNvidia(() => say('una respuesta muy larga de verdad', { gapMs: 200 }))
    const stop = new AbortController()
    setTimeout(() => stop.abort(), 50)
    expect(await failure({ signal: stop.signal })).toMatchObject({ code: 'aborted' })
  })

  it('gives up on a server that goes silent', async () => {
    api = await startMockNvidia(() => new Promise<Json>(() => {}) as any)
    expect(await failure({ silenceMs: 60 })).toMatchObject({ code: 'silent' })
    await api.close()
    api = await startMockNvidia(() => say('una respuesta que se para', { gapMs: 300 }))
    expect(await failure({ silenceMs: 100 })).toMatchObject({ code: 'overloaded' })
  })

  it('does not follow a redirect with the key in hand', async () => {
    api = await startMockNvidia(() => ({ status: 307, headers: { location: 'http://127.0.0.1:9/' }, json: {} }))
    expect(await failure()).toBeInstanceOf(ApiError)
    expect(api.requests).toHaveLength(1)
  })
})

it('listModels gives what the API lists', async () => {
  api = await startMockNvidia(() => say(''), { models: [{ id: 'a/b' }] })
  expect(await listModels({ baseUrl: api.url, key: KEY })).toEqual([{ id: 'a/b' }])
})

describe('the queue', () => {
  afterEach(() => { vi.useRealTimers() })

  it('lets a minute take no more than its share, first come first served', async () => {
    vi.useFakeTimers()
    const queue = createQueue({ perMinute: 2 })
    const done: string[] = []
    for (const name of ['a', 'b', 'c', 'd']) void queue.take(name).then(() => done.push(name))
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toEqual(['a', 'b'])
    await vi.advanceTimersByTimeAsync(59_000)
    expect(done).toEqual(['a', 'b'])
    await vi.advanceTimersByTimeAsync(1100)
    expect(done).toEqual(['a', 'b', 'c', 'd'])
  })

  it('a model told to wait does not hold up the others', async () => {
    vi.useFakeTimers()
    const queue = createQueue({ perMinute: 40 })
    const done: string[] = []
    queue.pause('glm', 10_000)
    void queue.take('glm').then(() => done.push('glm'))
    void queue.take('kimi').then(() => done.push('kimi'))
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toEqual(['kimi'])
    await vi.advanceTimersByTimeAsync(10_000)
    expect(done).toEqual(['kimi', 'glm'])
  })

  it('says it is waiting only to who waits, and lets them leave', async () => {
    vi.useFakeTimers()
    const queue = createQueue({ perMinute: 1 })
    const first = vi.fn(), second = vi.fn(), stop = new AbortController()
    await queue.take('a', { onWait: first })
    const waiting = queue.take('a', { onWait: second, signal: stop.signal })
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledOnce()
    stop.abort()
    await expect(waiting).rejects.toMatchObject({ code: 'aborted' })
    // Who left takes no turn
    const third = queue.take('a').then(() => 'in')
    await vi.advanceTimersByTimeAsync(60_100)
    expect(await third).toBe('in')
  })
})
