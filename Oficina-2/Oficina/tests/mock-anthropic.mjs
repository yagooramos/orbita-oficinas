/**
 * mock-anthropic - a stand-in for the Messages API, for tests/office-smoke.mjs:
 * the real Claude Code talks to it, so what is tried is everything but the
 * model. What the user typed last decides what it asks for.
 */

import { createServer } from 'node:http'
import { join } from 'node:path'

const textOf = content => (typeof content === 'string' ? content : (content ?? []).map(block => block.text ?? '').join('\n'))
const blocksOf = message => (Array.isArray(message.content) ? message.content : [{ type: 'text', text: message.content }])
const typedIn = message => (message.role === 'user' ? blocksOf(message).filter(b => b.type === 'text' && !/^\s*<system-reminder/.test(b.text)).map(b => b.text).join('\n') : '')

const QUESTION = { question: '¿Color favorito?', header: 'Color', multiSelect: false, options: [{ label: 'rojo', description: 'cálido' }, { label: 'azul', description: 'frío' }] }

/** What the model does next: a tool to use, or null to just answer. */
function nextTool({ messages, system, tools }) {
  if (!tools?.length) return null
  let from = messages.length - 1
  while (from > 0 && !typedIn(messages[from])) from--
  const typed = typedIn(messages[from])
  const ran = messages.slice(from + 1).flatMap(blocksOf).filter(b => b.type === 'tool_result').length
  const context = [textOf(system), ...messages.map(m => textOf(m.content))].join('\n')
  const cwd = /working directory: (.+)/i.exec(context)?.[1].trim() ?? '.'
  const write = (path, content) => ['Write', { file_path: path, content }]

  if (typed.includes('escribe ')) return [write(join(cwd, /escribe (\S+)/.exec(typed)[1]), 'verde')][ran] ?? null
  if (!typed.includes('mi color favorito')) return null
  const planFile = /((?:\/|[A-Z]:\\)[^\n`"]*[\\/]plans[\\/][^\s`"]+\.md)/i.exec(context)?.[1]
  return [
    ['AskUserQuestion', { questions: [QUESTION] }],
    ...(planFile ? [write(planFile, 'Crear hola.txt')] : []),
    ['ExitPlanMode', {}],
    write(join(cwd, 'hola.txt'), 'verde'),
  ][ran] ?? null
}

/** Starts it on a free port of this computer. */
export async function startMock() {
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const json = (status, value) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(value)) }
    if (!req.url.startsWith('/v1/messages')) return json(404, {})
    if (req.url.includes('count_tokens')) return json(200, { input_tokens: 10 })

    const request = JSON.parse(body)
    const tool = nextTool(request)
    const block = tool ? { type: 'tool_use', id: `toolu_${Math.random().toString(36).slice(2)}`, name: tool[0], input: tool[1] } : { type: 'text', text: 'hola' }
    const message = { id: `msg_${Date.now()}`, type: 'message', role: 'assistant', model: request.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 1 } }
    const stop_reason = tool ? 'tool_use' : 'end_turn'
    if (!request.stream) return json(200, { ...message, content: [block], stop_reason })

    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const event = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
    event('message_start', { message })
    event('content_block_start', { index: 0, content_block: tool ? { ...block, input: {} } : { type: 'text', text: '' } })
    event('content_block_delta', { index: 0, delta: tool ? { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } : { type: 'text_delta', text: block.text } })
    event('content_block_stop', { index: 0 })
    event('message_delta', { delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 5 } })
    event('message_stop', {})
    res.end()
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close() } }
}
