/**
 * mock-nvidia.mjs - a stand-in for NVIDIA's API (OpenAI-shaped chat completions
 * over SSE), for the unit tests and for tests/office-smoke.mjs. No network.
 *
 *   const api = await startMockNvidia(body => say('hello'))
 *   api.url, api.requests [{ path, headers, body }], api.close()
 *
 * A reply is { status?, headers?, json? } or { chunks: object[], gapMs?, cut? }.
 */
import http from 'node:http'

const chunk = (delta, finish = null) => ({ id: 'chatcmpl-1', choices: [{ index: 0, delta, finish_reason: finish }] })
const usage = (prompt = 100, completion = 10) => ({ id: 'chatcmpl-1', choices: [], usage: { prompt_tokens: prompt, completion_tokens: completion, total_tokens: prompt + completion } })

/** A reply in words, in as many pieces as words. */
export const say = (text, { finish = 'stop', prompt, gapMs } = {}) => ({
  gapMs, chunks: [...text.split(/(?<=\s)/).map(word => chunk({ content: word })), chunk({}, finish), usage(prompt)],
})

let calls = 0
/** A reply that calls tools: [name, input] pairs. The arguments come in two pieces, as they do for real. */
export const call = (tools, { text = '', reasoning } = {}) => ({
  chunks: [
    ...(reasoning ? [chunk({ reasoning_content: reasoning })] : []),
    ...(text ? [chunk({ content: text })] : []),
    ...tools.flatMap(([name, input], index) => {
      const json = typeof input === 'string' ? input : JSON.stringify(input)
      const half = Math.ceil(json.length / 2)
      return [
        chunk({ tool_calls: [{ index, id: `call_${++calls}`, type: 'function', function: { name, arguments: json.slice(0, half) } }] }),
        chunk({ tool_calls: [{ index, function: { arguments: json.slice(half) } }] }),
      ]
    }),
    chunk({}, 'tool_calls'), usage(),
  ],
})

export const fail = (status, detail = '', headers = {}) => ({ status, headers, json: { detail } })

export async function startMockNvidia(reply, { models = [], port = 0 } = {}) {
  const requests = []
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', d => { raw += d })
    req.on('end', async () => {
      const body = raw ? JSON.parse(raw) : null
      requests.push({ path: req.url, headers: req.headers, body })
      if (req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json' })
        return res.end(JSON.stringify({ object: 'list', data: models }))
      }
      const answer = await reply(body, requests.length, req)
      if (!answer.chunks) {
        res.writeHead(answer.status ?? 200, { 'content-type': 'application/json', ...answer.headers })
        return res.end(JSON.stringify(answer.json ?? {}))
      }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      for (const piece of answer.chunks) {
        if (res.destroyed) return
        res.write(`data: ${JSON.stringify(piece)}\n\n`)
        if (answer.gapMs) await new Promise(r => setTimeout(r, answer.gapMs))
      }
      if (answer.cut) return setTimeout(() => res.destroy(), 20)
      res.end('data: [DONE]\n\n')
    })
  })
  await new Promise(r => server.listen(port, '127.0.0.1', r))
  return {
    url: `http://127.0.0.1:${server.address().port}/v1`, requests,
    chats: () => requests.filter(r => r.path.endsWith('/chat/completions')),
    close: () => new Promise(r => { server.closeAllConnections(); server.close(r) }),
  }
}
