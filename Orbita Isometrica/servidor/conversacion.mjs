// Procede de Claude Office, de W17ant (MIT). La licencia está en LICENSE-Claude-Office.
/**
 * One conversation as the page shows it: the messages of the SDK (or those
 * of the saved history) as a list of items, and what changed in it as events.
 *
 *   { type: 'conversation_item', sessionId, item }                insert, or replace the one with its id
 *   { type: 'conversation_delta', sessionId, id, text, offset }   more of a reply; `offset` is where it goes
 *
 * A queued message sits after everything else until Claude reads it; then it
 * takes its place at the end of what was said so far.
 */
import { requestCard, requestSummary } from './tarjetas.mjs'

export const OUTPUT_MAX = 4000
const DELTA_MS = 50
const ERROR_CODES = new Map([['authentication_failed', 'login'], ['rate_limit', 'limit'], ['billing_error', 'billing'], ['overloaded', 'overloaded'], ['network', 'network'], ['model_gone', 'model'], ['model_silent', 'silent'], ['stuck', 'stuck']])
const INTERRUPTED = /^\[Request interrupted by user/
/** What Claude Code writes in the user's name: never something they said. */
const NOT_TYPED = /^\s*<(system-reminder|local-command-|command-message|task-notification|bash-)/
/** How a refusal reads in the history, which keeps only its text. */
const REFUSALS = [/^La persona ha dicho que no\.$/, /^Sigue planificando\.$/, /^The user doesn't want to proceed with this tool use/, /^Permission to use /]

/**
 * @typedef {'login' | 'limit' | 'billing' | 'overloaded' | 'crashed' | 'interrupted' | 'compacted' | 'queue' | 'network' | 'model' | 'silent' | 'stuck' | 'error'} NoticeCode
 * @typedef {{ kind: 'user', id: string, text: string, at: number, queued?: boolean }
 *   | { kind: 'assistant', id: string, text: string, at: number, done: boolean }
 *   | { kind: 'tool', id: string, name: string, summary: string, detail?: string, detailTruncated?: boolean, status: 'running' | 'ok' | 'failed' | 'denied', output?: string, outputTruncated?: boolean, at: number }
 *   | { kind: 'notice', id: string, level: 'info' | 'error', code: NoticeCode, text?: string, at: number }} ConversationItem
 */

const blocksOf = content => typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : []
const textOf = blocks => blocks.filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n')

/** What the user typed, out of what Claude Code keeps as their message; '' for nothing. */
function typedText(blocks) {
  const command = /<command-name>(.*?)<\/command-name>/s.exec(textOf(blocks))
  if (command) return `${command[1]} ${/<command-args>(.*?)<\/command-args>/s.exec(textOf(blocks))?.[1] ?? ''}`.trim()
  return textOf(blocks.filter(b => !NOT_TYPED.test(b?.text ?? ''))).trim()
}

/** What a tool was asked, in full. */
function toolDetail(name, input) {
  const card = requestCard(name, input)
  const detail = card.questions ? card.questions.map(q => q.question).join('\n') : card.plan ?? card.detail
  const cut = !card.plan && detail.length > OUTPUT_MAX
  return { detail: cut ? detail.slice(0, OUTPUT_MAX) : detail, ...(cut || card.detailTruncated ? { detailTruncated: true } : {}) }
}

/** @param {{ sessionId: string, publish: (event: object) => void, now?: () => number }} deps */
export function createConversation({ sessionId, publish, now = Date.now }) {
  /** @type {Map<string, any>} in the order they are shown; the queued ones apart */
  let shown = new Map()
  const queued = new Map()
  let notices = 0
  /** The error this turn already told about, if any */
  let turnError = null
  /** This turn already told that it waits for NVIDIA's leave */
  let toldQueue = false
  let warnedKey = false
  /** The message being written: its id, how many of its texts began, and the one in progress */
  let streaming = { id: null, texts: 0, item: null }
  let delta = null
  /** Set while the history is read: its own time, and nothing to publish */
  let past = null

  const at = () => past?.at ?? now()

  function flushDelta() {
    if (!delta) return
    const { timer, ...event } = delta
    clearTimeout(timer)
    delta = null
    publish({ type: 'conversation_delta', sessionId, ...event })
  }

  function put(item) {
    flushDelta()
    shown.set(item.id, item)
    if (!past) publish({ type: 'conversation_item', sessionId, item })
    return item
  }

  function notice(level, code, text, id = `notice-${past ? 'h' : ''}${++notices}`) {
    return put({ kind: 'notice', id, level, code, ...(text ? { text } : {}), at: shown.get(id)?.at ?? at() })
  }

  function addText(item, text) {
    delta ??= { id: item.id, text: '', offset: item.text.length, timer: setTimeout(flushDelta, DELTA_MS) }
    delta.text += text
    item.text += text
  }

  /** Claude read these messages: they are no longer waiting. */
  function read(message) {
    for (const id of new Set([message.user_message_uuid, ...(message.user_message_uuids ?? [])])) dequeue(id)
  }
  function dequeue(id) {
    const item = queued.get(id)
    if (!item) return
    queued.delete(id)
    put(item)
  }

  function onStream(event) {
    if (event.type === 'message_start') streaming = { id: event.message.id, texts: 0, item: null }
    else if (event.type === 'content_block_start' && event.content_block?.type === 'text') {
      streaming.item = { kind: 'assistant', id: `${streaming.id}:${streaming.texts++}`, text: '', at: at(), done: false }
      // Not shown until it says something: an empty bubble would only blink
    } else if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta' && streaming.item) {
      const { item } = streaming
      // Another try at the same message writes over the half that was shown
      if (shown.get(item.id) !== item) {
        if (!(item.text + event.delta.text).trim()) { item.text += event.delta.text; return }
        put(item)
      }
      addText(item, event.delta.text)
    }
  }

  function onAssistant(message) {
    const { id, content } = message.message
    const blocks = blocksOf(content)
    if (message.error) {
      failed(ERROR_CODES.get(message.error) ?? 'error', textOf(blocks))
      return
    }
    if (streaming.id !== id) streaming = { id, texts: 0, item: null }
    for (const block of blocks) {
      if (block.type === 'text') {
        const item = streaming.item ?? { kind: 'assistant', id: `${id}:${streaming.texts++}`, at: at() }
        streaming.item = null
        if (block.text.trim()) put({ ...item, text: block.text, done: true })
      } else if (block.type === 'tool_use') {
        put({ kind: 'tool', id: block.id, name: block.name, summary: requestSummary(block.name, block.input), ...toolDetail(block.name, block.input), status: 'running', at: at() })
      }
    }
  }

  function onToolResult(block, meta) {
    const item = shown.get(block.tool_use_id)
    if (item?.kind !== 'tool') return
    const output = textOf(blocksOf(block.content))
    const refused = meta?.some(m => m.id === item.id && m.permission_decision?.decision === 'reject') || REFUSALS.some(r => r.test(output))
    put({
      ...item,
      status: !block.is_error ? 'ok' : refused ? 'denied' : 'failed',
      ...(output ? { output: output.slice(0, OUTPUT_MAX) } : {}),
      ...(output.length > OUTPUT_MAX ? { outputTruncated: true } : {}),
    })
  }

  function onUser(message) {
    const blocks = blocksOf(message.message?.content)
    for (const block of blocks) if (block?.type === 'tool_result') onToolResult(block, message.tool_result_meta)
    if (INTERRUPTED.test(textOf(blocks))) notice('info', 'interrupted')
    // What the user writes here arrives through userSent; in the history, only this way
    else if (past) {
      const summary = message.isCompactSummary
      const text = summary || message.is_meta ? '' : typedText(blocks)
      if (summary) notice('info', 'compacted')
      else if (text) put({ kind: 'user', id: message.uuid, text, at: at() })
    }
  }

  function failed(code, text) {
    turnError = notice('error', code, text, turnError?.id)
  }

  /** Nothing goes on after a turn: a reply half written or a tool with no result stay as they are. */
  function settle() {
    flushDelta()
    streaming = { id: null, texts: 0, item: null }
    for (const item of Array.from(shown.values())) {
      if (item.kind === 'assistant' && !item.done) put({ ...item, done: true })
      if (item.kind === 'tool' && item.status === 'running') put({ ...item, status: 'failed' })
    }
  }

  function onResult(message) {
    for (const { tool_use_id: id } of message.permission_denials ?? []) {
      const item = shown.get(id)
      if (item?.status === 'failed') put({ ...item, status: 'denied' })
    }
    settle()
    const told = turnError?.level === 'error' || String(message.terminal_reason ?? '').startsWith('aborted')
    if (message.is_error && !told) failed('error', message.errors?.join('\n') || message.result)
    turnError = null
    toldQueue = false
    for (const id of Array.from(queued.keys())) dequeue(id)
  }

  function accept(message) {
    // A subagent's own conversation is not this one
    if (message.parent_tool_use_id) return
    read(message)
    if (message.type === 'stream_event') onStream(message.event)
    else if (message.type === 'assistant') onAssistant(message)
    else if (message.type === 'user') onUser(message)
    else if (message.type === 'result') onResult(message)
    else if (message.type !== 'system') return
    else if (message.subtype === 'compact_boundary') notice('info', 'compacted')
    else if (message.subtype === 'api_retry') turnError = notice('info', ERROR_CODES.get(message.error) ?? 'error', '', turnError?.id)
    else if (message.subtype === 'init' && message.apiKeySource === 'ANTHROPIC_API_KEY' && !warnedKey) {
      warnedKey = true
      notice('info', 'api-key')
    } else if (message.subtype === 'turn_wait' && message.waiting && !toldQueue) {
      toldQueue = true
      notice('info', 'queue')
    }
  }

  return {
    accept,
    userSent(id, text, isQueued) {
      const item = { kind: 'user', id, text, at: now() }
      if (!isQueued) { put(item); return }
      flushDelta()
      queued.set(id, item)
      publish({ type: 'conversation_item', sessionId, item: { ...item, queued: true } })
    },
    /** What was said before, read from Claude Code's own history: goes first, and is not published. */
    loadHistory(messages) {
      const current = shown
      shown = new Map()
      for (const message of messages) {
        past = { at: Date.parse(message.timestamp) || 0 }
        accept(message)
      }
      settle()
      past = null
      for (const [id, item] of current) shown.set(id, item)
    },
    /** Claude Code is gone, and with it whatever it was doing. */
    crashed(text) {
      settle()
      notice('error', 'crashed', text)
    },
    items: () => [...shown.values(), ...Array.from(queued.values(), item => ({ ...item, queued: true }))],
  }
}

/**
 * The conversations of the sessions that are open, each made on its first
 * word. The callbacks are the manager's.
 * @param {{ publish: (event: object) => void }} deps
 */
export function createConversations({ publish }) {
  const open = new Map()
  const of = sessionId => {
    if (!open.has(sessionId)) open.set(sessionId, createConversation({ sessionId, publish }))
    return open.get(sessionId)
  }
  return {
    onMessage: (sessionId, message) => of(sessionId).accept(message),
    onSent: (sessionId, { id, text, queued }) => of(sessionId).userSent(id, text, queued),
    onChange({ sessionId, state, error }) {
      if (state === 'closed') open.delete(sessionId)
      if (state === 'failed') of(sessionId).crashed(error)
    },
    load: (sessionId, messages) => of(sessionId).loadHistory(messages),
    items: sessionId => open.get(sessionId)?.items() ?? [],
    forget: sessionId => { open.delete(sessionId) },
  }
}
