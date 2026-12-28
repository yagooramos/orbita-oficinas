/**
 * One request to NVIDIA's API (https://integrate.api.nvidia.com/v1), which
 * speaks OpenAI's chat completions over SSE. It knows nothing of turns, of
 * tools' meaning or of retries: a failure is an ApiError with a code, and
 * whoever called decides.
 *
 * The key is only ever in the Authorization header: it is cut out of any text
 * the server sends back, and no redirect is followed with it.
 */
export const API_URL = 'https://integrate.api.nvidia.com/v1'
/** A model that thinks may take long to say its first word, but not this long. */
const SILENCE_MS = 120_000
const ERROR_TEXT_MAX = 400

/** @typedef {'login' | 'billing' | 'limit' | 'model' | 'context' | 'overloaded' | 'silent' | 'network' | 'aborted' | 'error'} ApiErrorCode */

export class ApiError extends Error {
  /** @param {ApiErrorCode} code @param {string} [message] @param {{ status?: number, retryAfterMs?: number }} [details] */
  constructor(code, message = code, { status, retryAfterMs } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    if (status) this.status = status
    if (retryAfterMs) this.retryAfterMs = retryAfterMs
  }
}

const BY_STATUS = new Map([[401, 'login'], [403, 'login'], [402, 'billing'], [429, 'limit'], [404, 'model'], [410, 'model'], [202, 'overloaded'], [408, 'overloaded']])
const TOO_LONG = /context.?length|maximum context|max(imum)? tokens|max_tokens|too many tokens|prompt is too long/i

function codeOf(status, text) {
  if (BY_STATUS.has(status)) return BY_STATUS.get(status)
  if (status >= 500) return 'overloaded'
  return TOO_LONG.test(text) ? 'context' : 'error'
}

/** Seconds, or a date. */
function retryAfter(header) {
  if (!header) return undefined
  const ms = /^\d+(\.\d+)?$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now()
  return ms > 0 ? ms : undefined
}

/** The part of an error's body that says something. */
function errorText(raw, key) {
  let text = raw
  try {
    const body = JSON.parse(raw)
    const said = body.detail ?? body.error?.message ?? body.message ?? body.error ?? body.title
    text = typeof said === 'string' ? said : JSON.stringify(said ?? body)
  } catch { /* not JSON: as it came */ }
  return String(text).replaceAll(key, '***').replace(/\s+/g, ' ').trim().slice(0, ERROR_TEXT_MAX)
}

/** The request, with `onAbort` telling a stop from a silence. */
async function request(url, { key, body, signal, silenceMs = SILENCE_MS }) {
  const stop = new AbortController()
  let silent = false, spoke = false
  let timer
  const heard = () => {
    clearTimeout(timer)
    timer = setTimeout(() => { silent = true; stop.abort() }, silenceMs)
  }
  const abort = () => stop.abort()
  if (signal?.aborted) throw new ApiError('aborted')
  signal?.addEventListener('abort', abort, { once: true })
  const release = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort) }
  const why = err => {
    if (err instanceof ApiError) return err
    if (signal?.aborted) return new ApiError('aborted')
    if (silent) return spoke ? new ApiError('overloaded', 'NVIDIA stopped half way') : new ApiError('silent', 'The model does not answer')
    return null
  }
  heard()
  try {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET', redirect: 'manual', signal: stop.signal,
      headers: { authorization: `Bearer ${key}`, accept: body ? 'text/event-stream' : 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    if (response.status !== 200) {
      const text = errorText(await response.text(), key)
      throw new ApiError(codeOf(response.status, text), text || `HTTP ${response.status}`, { status: response.status, retryAfterMs: retryAfter(response.headers.get('retry-after')) })
    }
    return { response, heard: () => { spoke = true; heard() }, release, why }
  } catch (err) {
    release()
    throw why(err) ?? new ApiError('network', 'NVIDIA could not be reached')
  }
}

/** The JSON of each `data:` line, until [DONE]. @returns {AsyncGenerator<object, boolean>} whether [DONE] came */
async function* sse(body, heard) {
  const decoder = new TextDecoder()
  let rest = ''
  for await (const bytes of body) {
    heard()
    const lines = (rest + decoder.decode(bytes, { stream: true })).split('\n')
    rest = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') return true
      if (data) yield JSON.parse(data)
    }
  }
  return false
}

/** Some models think out loud, between <think> marks at the start of what they say: that is not the answer. */
function withoutThinking() {
  const OPEN = '<think>', CLOSE = '</think>'
  let state = 'start', held = ''
  return {
    push(text) {
      if (state === 'out') return text
      held += text
      if (state === 'start') {
        const begin = held.trimStart()
        if (begin.length < OPEN.length && OPEN.startsWith(begin)) return ''
        if (!begin.startsWith(OPEN)) { state = 'out'; const all = held; held = ''; return all }
        state = 'in'
      }
      const end = held.indexOf(CLOSE)
      if (end >= 0) { state = 'after'; held = held.slice(end + CLOSE.length) }
      if (state !== 'after') return ''
      held = held.trimStart()
      if (!held) return ''
      state = 'out'
      const all = held
      held = ''
      return all
    },
    /** What was held back and turned out to be no mark. */
    end: () => state === 'start' ? held : '',
  }
}

/** The tool calls of a reply, put together from their pieces. */
function toolCallsOf() {
  const calls = []
  const byIndex = new Map()
  return {
    calls,
    add(piece) {
      const known = piece.index !== undefined ? byIndex.get(piece.index) : piece.id ? calls.find(c => c.id === piece.id) : calls.at(-1)
      const call = known ?? { id: piece.id || `call_${calls.length}`, name: '', arguments: '' }
      if (!known) {
        calls.push(call)
        if (piece.index !== undefined) byIndex.set(piece.index, call)
      }
      // Some servers repeat the name in every piece
      if (piece.function?.name && !call.name) call.name = piece.function.name
      const args = piece.function?.arguments
      if (args !== undefined && args !== null) call.arguments += typeof args === 'string' ? args : JSON.stringify(args)
    },
  }
}

/**
 * Asks a model and gives its answer as it comes.
 * @param {{ key: string, model: string, messages: object[], tools?: object[], maxTokens?: number, extra?: object, signal?: AbortSignal, onHeard?: () => void, baseUrl?: string, silenceMs?: number }} options `onHeard`: something came, if only thinking
 * @returns {AsyncGenerator<{ type: 'text', text: string } | { type: 'done', finish: string | null, toolCalls: { id: string, name: string, arguments: string }[], reasoning: string, usage: { input: number, output: number } | null }>}
 */
export async function* streamChat({ key, model, messages, tools, maxTokens, extra, signal, onHeard = () => {}, baseUrl = API_URL, silenceMs }) {
  const body = {
    model, messages, stream: true, stream_options: { include_usage: true },
    ...(maxTokens ? { max_tokens: maxTokens } : {}),
    ...(tools?.length ? { tools, tool_choice: 'auto' } : {}),
    ...extra,
  }
  const { response, heard, release, why } = await request(`${baseUrl}/chat/completions`, { key, body, signal, silenceMs })
  const { calls, add } = toolCallsOf()
  const visible = withoutThinking()
  let finish = null, reasoning = '', usage = null
  try {
    const pieces = sse(response.body, () => { heard(); onHeard() })
    let next = await pieces.next()
    for (; !next.done; next = await pieces.next()) {
      const piece = next.value
      if (piece.error) throw new ApiError('overloaded', errorText(JSON.stringify(piece), key))
      if (piece.usage) usage = { input: piece.usage.prompt_tokens ?? 0, output: piece.usage.completion_tokens ?? 0 }
      const choice = piece.choices?.[0]
      if (!choice) continue
      const delta = choice.delta ?? {}
      reasoning += delta.reasoning_content ?? delta.reasoning ?? ''
      const text = delta.content ? visible.push(delta.content) : ''
      if (text) yield { type: 'text', text }
      for (const call of delta.tool_calls ?? []) add(call)
      if (choice.finish_reason) finish = choice.finish_reason
    }
    if (!next.value && !finish) throw new ApiError('overloaded', 'NVIDIA cut the answer short')
  } catch (err) {
    throw why(err) ?? new ApiError('overloaded', 'NVIDIA cut the answer short')
  } finally {
    release()
  }
  const held = visible.end()
  if (held) yield { type: 'text', text: held }
  yield { type: 'done', finish, toolCalls: calls.filter(c => c.name), reasoning, usage }
}

/** What the API says it has. @returns {Promise<{ id: string }[]>} */
export async function listModels({ key, signal, baseUrl = API_URL, silenceMs = 15_000 }) {
  const { response, release, why } = await request(`${baseUrl}/models`, { key, signal, silenceMs })
  try {
    const { data } = await response.json()
    return Array.isArray(data) ? data.filter(m => typeof m?.id === 'string') : []
  } catch (err) {
    throw why(err) ?? new ApiError('error', 'NVIDIA sent a list that cannot be read')
  } finally {
    release()
  }
}
