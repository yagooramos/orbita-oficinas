/**
 * The robots: `query()` with the shape of the Agent SDK's, but on the models
 * of NVIDIA's API. The office (server/office-sessions) cannot tell the
 * difference: it gets the same messages and hooks and answers the same
 * permission requests.
 *
 * One session is one conversation. A turn asks the model, does what it calls
 * for, tells it how that went, and so on until it only has words left.
 */
import { randomUUID } from 'node:crypto'
import { ApiError, streamChat } from './api.js'
import { SUMMARIZE, afterSummary, sinceSummary, sizeOf, systemPrompt, textOf, toApiMessages, transcript } from './context.js'
import { createPermissions } from './permissions.js'
import { badInput, createTools, normalInput, toolsFor } from './tools.js'

const STEPS_MAX = 200
/** The same call, word for word, this many times in a row: it is going round in circles. */
const SAME_MAX = 6
const NUDGES_MAX = 2
const ANSWER_MAX = 32_000
/** Longer conversations are possible with some models, but slow, and they lose the thread. */
const CONTEXT_MAX = 200_000
const FULL = 0.85
/** How long a limit or a busy server is waited out before giving up. */
const PATIENCE_MS = 15 * 60_000
const BUSY_TRIES = 6
/** These do not get in each other's way. */
const SIDE_BY_SIDE = new Set(['Read', 'Glob', 'Grep', 'Agent'])
const INTERRUPTED = '[Request interrupted by user]'
const CONTINUE = { length: 'Your answer was cut short. Go on exactly where you left it.', empty: 'Your answer was empty. Go on with the task, or say that it is finished.' }
/** Our codes, in the words the conversation already knows from the SDK. */
const ERRORS = { login: 'authentication_failed', billing: 'billing_error', limit: 'rate_limit', model: 'model_gone', silent: 'model_silent' }

/** What the office reads the robot's messages from. */
function outbox() {
  const waiting = []
  let wake = () => {}
  let open = true
  return {
    put(message) { if (open) { waiting.push(message); wake() } },
    end() { open = false; wake() },
    async *messages() {
      for (;;) {
        if (waiting.length) yield waiting.shift()
        else if (!open) return
        else await new Promise(resolve => { wake = resolve })
      }
    },
  }
}

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const stop = () => { clearTimeout(timer); reject(new ApiError('aborted')) }
  const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve() }, ms)
  if (signal.aborted) stop()
  else signal.addEventListener('abort', stop, { once: true })
})

/**
 * @param {{
 *   getKey: () => string | null,
 *   history: ReturnType<import('../historial.mjs').createHistory>,
 *   queue: ReturnType<import('./queue.js').createQueue>,
 *   modelInfo: (id: string) => { id: string, context: number, output: number },
 *   models: () => object[],
 *   onModelGone?: (id: string) => void, onModelSilent?: (id: string) => void, onModelAnswered?: (id: string) => void,
 *   forbidden?: string[], baseUrl?: string, platform?: NodeJS.Platform, waitNoticeMs?: number, quietNoticeMs?: number, silenceMs?: number, retryMs?: number,
 * }} deps `forbidden`: what no robot opens; `waitNoticeMs`: a shorter wait for its turn goes without saying,
 *   as does one for the model's first word shorter than `quietNoticeMs`
 */
export function createEngine({ getKey, history, queue, modelInfo, models, onModelGone = () => {}, onModelSilent = () => {}, onModelAnswered = () => {}, forbidden = [], baseUrl, platform = process.platform, waitNoticeMs = 1000, quietNoticeMs = 15_000, silenceMs, retryMs = 2000 }) {
  /** The models that refuse to be given back their own thinking. */
  const noReasoning = new Set()

  function query({ prompt, options }) {
    const { cwd, resume, forkSession, canUseTool, hooks = {}, env } = options
    const sessionId = resume && !forkSession ? resume : options.sessionId ?? randomUUID()
    if (resume && forkSession) history.copy(resume, sessionId)
    /** @type {import('../historial.mjs').Entry[]} */
    let entries = resume ? sinceSummary(history.messages(sessionId)) : []

    const model = options.model
    const { context, output } = modelInfo(model)
    const answerTokens = Math.min(output, ANSWER_MAX, Math.floor(context / 4))
    const room = Math.floor(Math.min(CONTEXT_MAX, context - answerTokens) * FULL)

    const permissions = createPermissions({ cwd, mode: options.permissionMode, forbidden, platform })
    const tools = createTools({ cwd, env, platform })
    const out = outbox()
    const closing = new AbortController()
    /** The user's messages nobody has read yet. */
    const unread = []
    let wake = () => {}
    let turn = null
    let begun = false
    let waiters = 0

    const emit = message => out.put({ session_id: sessionId, parent_tool_use_id: null, uuid: randomUUID(), ...message })
    const say = (type, content, extra) => emit({ type, message: { ...(type === 'assistant' ? { id: extra.id } : { role: 'user' }), content }, ...extra.fields })

    /** The office listens to these; what it does with them never stops the robot. */
    function hook(name, fields = {}, helper) {
      const payload = { hook_event_name: name, session_id: sessionId, cwd, permission_mode: permissions.mode, ...(helper ? { agent_id: helper.id, agent_type: helper.type } : {}), ...fields }
      for (const { hooks: list } of hooks[name] ?? []) for (const listener of list) Promise.resolve().then(() => listener(payload)).catch(() => {})
    }

    function setMode(mode) {
      permissions.setMode(mode)
      emit({ type: 'system', subtype: 'status', permissionMode: mode })
    }

    // ── What is said ─────────────────────────────────────────────────────────

    /** A full disk costs the memory of a conversation, never the conversation. */
    function keep(write) {
      try { write() } catch (err) { console.error(`[nvidia] a conversation could not be saved (${err.code ?? err.name})`) }
    }

    /** A conversation, the robot's own or a helper's; only the first is kept. */
    function note(thread, type, content, extra = {}) {
      const entry = { type, uuid: extra.uuid ?? randomUUID(), timestamp: new Date().toISOString(), message: { role: type, content }, ...extra }
      thread.entries.push(entry)
      if (!thread.helper) keep(() => history.append(sessionId, entry))
      return entry
    }

    /** The user's new messages enter the conversation. */
    function readMessages(thread) {
      const read = unread.splice(0)
      for (const { uuid, text } of read) note(thread, 'user', text, { uuid })
      if (read.length) emit({ type: 'system', subtype: 'messages_read', user_message_uuids: read.map(m => m.uuid) })
      return read
    }

    // ── Asking the model ─────────────────────────────────────────────────────

    /** Several may wait at once (the robot and its helpers): it is said once. */
    function waiting(on) {
      waiters += on ? 1 : -1
      if (waiters === (on ? 1 : 0)) emit({ type: 'system', subtype: 'turn_wait', waiting: on })
    }

    /** Waits for `work`, and says so if it takes long. */
    async function patiently(work) {
      let told = false
      const tell = () => { told = true; waiting(true) }
      const timer = waitNoticeMs ? setTimeout(tell, waitNoticeMs) : (tell(), null)
      try { return await work() } finally { clearTimeout(timer); if (told) waiting(false) }
    }

    /**
     * One answer of the model. A limit or a busy server is waited out here.
     * @param {{ messages: () => object[], definitions?: object[], signal: AbortSignal, onText?: (text: string, first: boolean) => void }} request
     */
    async function ask({ messages, definitions, signal, onText = () => {} }) {
      const began = Date.now()
      for (let busy = 0, limited = 0; ;) {
        const key = getKey()
        if (!key) throw new ApiError('login', 'no key')
        let mustWait = false
        const turnCame = queue.take(model, { signal, onWait: () => { mustWait = true } })
        await (mustWait ? patiently(() => turnCame) : turnCame)
        let text = '', told = false
        const quiet = setTimeout(() => { told = true; waiting(true) }, quietNoticeMs)
        const onHeard = () => { clearTimeout(quiet); if (told) { told = false; waiting(false) } }
        try {
          for await (const event of streamChat({ key, model, messages: messages(), tools: definitions, maxTokens: answerTokens, signal, onHeard, ...(baseUrl ? { baseUrl } : {}), ...(silenceMs ? { silenceMs } : {}) })) {
            onModelAnswered(model)
            if (event.type === 'done') return { ...event, text }
            onText(event.text, !text)
            text += event.text
          }
        } catch (err) {
          onHeard()
          if (err.code === 'model') onModelGone(model)
          if (err.code === 'silent') onModelSilent(model)
          if ((err.status === 400 || err.status === 422) && /reasoning/i.test(err.message) && !noReasoning.has(model)) { noReasoning.add(model); continue }
          const late = Date.now() - began > PATIENCE_MS
          if (err.code === 'limit' && !late) {
            queue.pause(model, err.retryAfterMs ?? Math.min(60_000, 10_000 * 2 ** limited++))
          } else if ((err.code === 'overloaded' || err.code === 'network') && !late && ++busy < BUSY_TRIES) {
            await patiently(() => sleep(err.retryAfterMs ?? retryMs * 2 ** (busy - 1), signal))
          } else throw err
        }
      }
    }

    /** Puts a summary in the place of all that was said. */
    async function sumUp(thread, signal) {
      hook('PreCompact', { trigger: 'auto' }, thread.helper)
      const asked = thread.entries.findLast(e => e.type === 'user' && !e.is_meta && !e.isCompactSummary && textOf(e))
      const content = `${SUMMARIZE}\n\n<conversation>\n${transcript(thread.entries, Math.floor(room * 0.7))}\n</conversation>`
      const { text } = await ask({ messages: () => [{ role: 'user', content }], signal })
      if (!text.trim()) throw new ApiError('context', 'The conversation no longer fits and could not be summed up')
      thread.entries = []
      note(thread, 'user', afterSummary(text.trim(), asked && textOf(asked)), { isCompactSummary: true })
      thread.used = 0
      if (!thread.helper) emit({ type: 'system', subtype: 'compact_boundary', compact_metadata: { trigger: 'auto' } })
      hook('PostCompact', { trigger: 'auto' }, thread.helper)
    }

    /** The model's next step in a conversation, written down. */
    async function nextStep(thread, signal) {
      const definitions = toolsFor({ mode: permissions.mode, platform, helper: !!thread.helper, readOnly: thread.helper?.type === 'Explore' })
      const system = { role: 'system', content: systemPrompt({ cwd, mode: permissions.mode, platform, helper: !!thread.helper }) }
      const overhead = Math.ceil((system.content.length + JSON.stringify(definitions).length) / 3)
      // What the model counted last time, and a guess at what came after
      const size = () => thread.used ? thread.used + sizeOf(thread.entries.slice(thread.counted)) : overhead + sizeOf(thread.entries)
      if (thread.entries.length > 1 && size() > room) await sumUp(thread, signal)

      const id = `msg_${randomUUID()}`
      let said = ''
      const stream = event => { if (!thread.helper) emit({ type: 'stream_event', event }) }
      const request = {
        signal, definitions,
        messages: () => [system, ...toApiMessages(thread.entries, { reasoning: !noReasoning.has(model) })],
        onText(text, first) {
          if (first) {
            // Tried again after a cut: the same message, from the start
            said = ''
            stream({ type: 'message_start', message: { id } })
            stream({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
          }
          said += text
          stream({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })
        },
      }
      let answer
      try {
        answer = await ask(request).catch(async err => {
          if (err.code !== 'context' || thread.entries.length < 2) throw err
          await sumUp(thread, signal)
          return ask(request)
        })
      } catch (err) {
        if (err.code === 'aborted' && said.trim()) note(thread, 'assistant', [{ type: 'text', text: said }])
        throw err
      }

      const uses = answer.toolCalls.map(({ id: callId, name, arguments: raw }) => {
        let input = null
        try { input = normalInput(name, JSON.parse(raw || '{}')) } catch { /* told to the model */ }
        const isObject = typeof input === 'object' && input !== null && !Array.isArray(input)
        return { type: 'tool_use', id: `toolu_${randomUUID()}`, name, input: isObject ? input : {}, call_id: callId, broken: !isObject }
      })
      const text = answer.text.trim() ? answer.text : ''
      const content = [...(text ? [{ type: 'text', text }] : []), ...uses.map(({ broken: _broken, ...use }) => use)]
      if (content.length) {
        note(thread, 'assistant', content, answer.reasoning ? { reasoning: answer.reasoning } : {})
        if (!thread.helper) say('assistant', content.map(({ call_id: _id, ...block }) => block), { id })
      }
      if (answer.usage) {
        thread.used = answer.usage.input + answer.usage.output
        thread.counted = thread.entries.length
        thread.tokens = (thread.tokens ?? 0) + thread.used
      }
      return { text, uses, finish: answer.finish }
    }

    // ── Doing what it asks for ───────────────────────────────────────────────

    /** Asks the user. @returns {Promise<{ input: object } | { refusal: string }>} */
    async function permission(use, suggestions, signal, helper) {
      let answer
      try {
        answer = await canUseTool(use.name, use.input, { signal, suggestions, toolUseID: use.id, ...(helper ? { agentID: helper.id } : {}) })
      } catch { /* an answer nobody understood is a no */ }
      if (answer?.behavior !== 'allow') return { refusal: answer?.message || 'No reason was given.' }
      const before = permissions.mode
      permissions.remember(answer.updatedPermissions)
      if (permissions.mode !== before) setMode(permissions.mode)
      return { input: answer.updatedInput ?? use.input }
    }

    /** The tools that are not work on files but dealings with people. */
    const dealings = {
      AskUserQuestion: async ({ answers = {} }) => {
        const content = `The user answered:\n${Object.entries(answers).map(([question, answer]) => `- ${question} → ${answer}`).join('\n')}`
        return { content, isError: false, response: { answers } }
      },
      ExitPlanMode: async () => {
        if (permissions.mode === 'plan') setMode('default')
        return { content: 'The user approved the plan. Carry it out now.', isError: false, response: { approved: true } }
      },
      Agent: (input, use, signal) => help(input, use, signal),
    }

    /** @returns {Promise<{ content: string, isError: boolean, refused?: boolean }>} */
    async function doUse(use, thread, signal) {
      const { helper } = thread
      const about = { tool_name: use.name, tool_input: use.input, tool_use_id: use.id }
      const allowed = toolsFor({ mode: permissions.mode, platform, helper: !!helper, readOnly: helper?.type === 'Explore' }).some(t => t.function.name === use.name)
      const bad = use.broken ? `The arguments of ${use.name} were not valid JSON. Send the call again, complete.` : badInput(use.name, use.input)
      if (bad) return { content: bad, isError: true }
      if (signal.aborted) return { content: INTERRUPTED, isError: true }

      hook('PreToolUse', about, helper)
      const { verdict, suggestions, message } = permissions.check(use.name, use.input)
      if (verdict === 'deny') return { content: message, isError: true, refused: true }
      if (!allowed) return { content: `${use.name} is not available now.`, isError: true, refused: true }
      let { input } = use
      if (verdict === 'ask') {
        const answer = await permission(use, suggestions, signal, helper)
        if (signal.aborted) return { content: INTERRUPTED, isError: true, refused: true }
        if (answer.refusal) return { content: `The user said no to this. ${answer.refusal}`, isError: true, refused: true }
        input = answer.input
      }
      const { content, isError, response } = await (dealings[use.name] ? dealings[use.name](input, use, signal) : tools.run(use.name, input, { signal }))
      if (isError) hook('PostToolUseFailure', { ...about, error: content, is_interrupt: signal.aborted }, helper)
      else hook('PostToolUse', { ...about, tool_response: response }, helper)
      return { content, isError }
    }

    /** Does the calls of one answer, those that can at the same time, and writes down how each went. */
    async function doAll(uses, thread, signal) {
      const results = new Map()
      const settle = async use => {
        const { content, isError, refused } = await doUse(use, thread, signal).catch(err => ({ content: err.message, isError: true }))
        const block = { type: 'tool_result', tool_use_id: use.id, content, is_error: isError }
        results.set(use, block)
        if (!thread.helper) say('user', [block], { fields: refused ? { tool_result_meta: [{ id: use.id, permission_decision: { decision: 'reject' } }] } : {} })
      }
      for (let i = 0; i < uses.length;) {
        const from = i++
        if (SIDE_BY_SIDE.has(uses[from].name)) while (i < uses.length && SIDE_BY_SIDE.has(uses[i].name)) i++
        await Promise.all(uses.slice(from, i).map(settle))
      }
      note(thread, 'user', uses.map(use => results.get(use)))
      hook('PostToolBatch', { tool_calls: uses.map(({ id, name }) => ({ tool_use_id: id, tool_name: name })) }, thread.helper)
      if (signal.aborted) throw new ApiError('aborted')
    }

    /** Works on a conversation until the model has only words left. @returns {Promise<string>} them */
    async function work(thread, signal) {
      let nudges = 0, last = '', same = 0
      for (let step = 0; step < STEPS_MAX; step++) {
        if (!thread.helper) readMessages(thread)
        const { text, uses, finish } = await nextStep(thread, signal)
        if (!uses.length) {
          const why = finish === 'length' ? 'length' : text ? null : 'empty'
          if (!why) return text
          if (nudges++ < NUDGES_MAX) { note(thread, 'user', CONTINUE[why], { is_meta: true }); continue }
          if (text) return text
          throw new ApiError('error', 'The model gave no answer')
        }
        thread.toolCount = (thread.toolCount ?? 0) + uses.length
        const now = JSON.stringify(uses.map(u => [u.name, u.input]))
        same = now === last ? same + 1 : 1
        last = now
        if (same >= SAME_MAX) throw new ApiError('stuck', '')
        await doAll(uses, thread, signal)
      }
      throw new ApiError('stuck', '')
    }

    /** A helper does a piece of work in a conversation of its own. */
    async function help({ prompt: task, subagent_type: type }, use, signal) {
      const helper = { id: `a${randomUUID().replaceAll('-', '').slice(0, 16)}`, type: type === 'Explore' ? 'Explore' : 'general-purpose' }
      const thread = { helper, entries: [] }
      const began = Date.now()
      hook('SubagentStart', {}, helper)
      note(thread, 'user', task)
      let report, isError = false
      try {
        report = await work(thread, signal)
      } catch (err) {
        isError = true
        report = `The helper could not finish: ${err.message || err.code}`
      }
      hook('SubagentStop', { last_assistant_message: report }, helper)
      return {
        content: report, isError,
        response: {
          status: 'completed', agentId: helper.id, content: [{ type: 'text', text: report }], resolvedModel: model,
          totalTokens: thread.tokens ?? 0, totalDurationMs: Date.now() - began, totalToolUseCount: thread.toolCount ?? 0,
        },
      }
    }

    // ── The session ──────────────────────────────────────────────────────────

    const main = { helper: null, entries }

    async function takeTurn() {
      turn = new AbortController()
      const { signal } = turn
      try {
        if (!begun) { keep(() => history.begin(sessionId, { cwd, model })); begun = true }
        emit({ type: 'system', subtype: 'init', cwd, model, permissionMode: permissions.mode, apiKeySource: 'nvidia' })
        hook('UserPromptSubmit', { prompt: unread.map(m => m.text).join('\n\n') })
        const text = await work(main, signal)
        hook('Stop', { last_assistant_message: text, stop_hook_active: false })
        emit({ type: 'result', subtype: 'success', is_error: false, result: text })
      } catch (err) {
        if (err.code === 'aborted') {
          note(main, 'user', INTERRUPTED)
          say('user', [{ type: 'text', text: INTERRUPTED }], {})
          emit({ type: 'result', subtype: 'error_during_execution', is_error: true, errors: [], terminal_reason: 'aborted_by_user' })
          return
        }
        const error = ERRORS[err.code] ?? err.code ?? 'error'
        if (!(err instanceof ApiError)) console.error(`[nvidia] a turn failed: ${err.name}`)
        emit({ type: 'assistant', error, message: { id: `msg_${randomUUID()}`, content: [{ type: 'text', text: err.message === err.code ? '' : err.message }] } })
        hook('StopFailure', { error, error_details: err.message })
        emit({ type: 'result', subtype: 'error_during_execution', is_error: true, errors: [err.message] })
      } finally {
        turn = null
      }
    }

    async function listen() {
      for await (const { uuid, message } of prompt) {
        if (closing.signal.aborted) return
        unread.push({ uuid, text: String(message.content) })
        wake()
      }
    }

    async function live() {
      while (!closing.signal.aborted) {
        if (unread.length) await takeTurn()
        else await new Promise(resolve => { wake = resolve })
      }
      out.end()
    }
    void listen()
    void live()

    return Object.assign(out.messages(), {
      interrupt: async () => { turn?.abort() },
      setPermissionMode: async mode => { permissions.setMode(mode) },
      supportedModels: async () => models(),
      close() {
        closing.abort()
        turn?.abort()
        wake()
        out.end()
      },
    })
  }

  return { query }
}
