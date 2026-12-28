/**
 * A stand-in for the Agent SDK's query(): keeps what each session was opened
 * with and what was written to it, and lets a test play Claude Code's part
 * (messages, hooks, permission dialogs, the end of the stream).
 */

type Json = Record<string, any>

export interface FakeSession {
  options: Json
  /** What the office wrote, in order: { uuid, message } */
  sent: Json[]
  modes: string[]
  interrupts: number
  closed: boolean
  /** Claude Code writes a message */
  emit(message: Json): Promise<void>
  /** One of the hooks the office registered fires */
  hook(event: string, input?: Json): Promise<unknown>
  /** Claude Code asks for permission; `abort` withdraws it */
  ask(tool: string, input: Json, extra?: Json): Promise<Json> & { abort(): void }
  /** The stream ends, with an error or without one */
  end(error?: Error): Promise<void>
}

export const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0))

export const MODELS = [{ value: 'default', displayName: 'Default', description: '' }, { value: 'sonnet', displayName: 'Sonnet', description: '' }]

export function fakeQuery() {
  const sessions: FakeSession[] = []

  function query({ prompt, options }: { prompt: AsyncIterable<Json>; options: Json }) {
    const out: Array<{ message?: Json; error?: Error; done?: true }> = []
    let wake = () => {}
    const put = async (item: (typeof out)[number]) => { out.push(item); wake(); await tick() }
    const session: FakeSession = {
      options, sent: [], modes: [], interrupts: 0, closed: false,
      emit: message => put({ message: { session_id: options.sessionId ?? options.resume, parent_tool_use_id: null, ...message } }),
      hook: (event, input = {}) => options.hooks[event][0].hooks[0]({ hook_event_name: event, session_id: options.sessionId ?? options.resume, cwd: options.cwd, ...input }, undefined, { signal: new AbortController().signal }),
      ask(tool, input, extra = {}) {
        const controller = new AbortController()
        const answer = options.canUseTool(tool, input, { signal: controller.signal, toolUseID: 'toolu_1', ...extra })
        return Object.assign(answer, { abort: () => controller.abort() })
      },
      end: error => put(error ? { error } : { done: true }),
    }
    sessions.push(session)
    void (async () => { for await (const message of prompt) session.sent.push(message) })()

    async function* messages() {
      for (;;) {
        const next = out.shift()
        if (!next) { await new Promise<void>(resolve => { wake = resolve }); continue }
        if (next.error) throw next.error
        if (next.done) return
        yield next.message
      }
    }
    return Object.assign(messages(), {
      interrupt: async () => { session.interrupts++ },
      setPermissionMode: async (mode: string) => { session.modes.push(mode) },
      supportedModels: async () => MODELS,
      close: () => { session.closed = true; void session.end() },
    })
  }

  return { query, sessions, get last() { return sessions[sessions.length - 1] } }
}
