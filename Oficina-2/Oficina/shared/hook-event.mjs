/**
 * hook-event.mjs - turns one Claude Code hook payload into an office event.
 *
 * The one translator for every session: hooks/office-hook.mjs runs it for the
 * sessions of a terminal, and the server runs it on the in-process hooks of
 * the sessions the office itself opened. No disk, network or process here:
 * what it needs to know arrives in `ctx`.
 *
 * Text is clamped here as well as on the server: an oversize body would be
 * refused whole (413) and the state change lost along with the text.
 */
import { createHash } from 'node:crypto'
import { baseName, clip, commandSignals, oneLine } from './bash-signals.mjs'

/** The longest command, path or input a permission card shows. */
export const DETAIL_MAX = 20_000
/** The longest plan a plan card shows. */
export const PLAN_MAX = 40_000
/** The longest single text of a question (question, label, description, preview). */
export const QUESTION_TEXT_MAX = 2000

/**
 * The hook events the office listens to. Deliberately not here: WorktreeCreate
 * (a command hook REPLACES git's worktree creation), WorktreeRemove,
 * FileChanged, ConfigChange and InstructionsLoaded (churn with nothing to draw).
 */
export const HOOK_EVENTS = Object.freeze([
  'SessionStart', 'SessionEnd', 'UserPromptSubmit', 'Stop', 'StopFailure',
  'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PostToolBatch',
  'PermissionRequest', 'PermissionDenied', 'Notification',
  'SubagentStart', 'SubagentStop', 'PreCompact', 'PostCompact',
  'CwdChanged', 'PostModelSwitch', 'TaskCreated', 'TaskCompleted',
  'Elicitation', 'ElicitationResult', 'TeammateIdle',
])

const FILE_TOOLS = ['Write', 'Edit', 'Read', 'MultiEdit', 'NotebookEdit']
const SHELL_TOOLS = ['Bash', 'PowerShell']

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v)
const object = v => isObject(v) ? v : {}
const text = v => typeof v === 'string' && v ? v : null
const folderName = dir => baseName(dir) || dir

// ── Roles ──────────────────────────────────────────────────────────────────
const NAMES = {
  'debugger': 'Debugger',
  'code-reviewer': 'Reviewer',
  'frontend-developer': 'Frontend',
  'fullstack-developer': 'Fullstack',
  'test-engineer': 'Tester',
  'security-auditor': 'Security',
  'architect-reviewer': 'Architect',
  'performance-engineer': 'PerfEng',
  'devops-engineer': 'DevOps',
  'database-architect': 'DBA',
  'typescript-pro': 'TS Pro',
  'ai-engineer': 'AI Eng',
  'prompt-engineer': 'Prompts',
  'general-purpose': 'Agent',
  'Explore': 'Explorer',
}

// General-purpose agents all share one sprite: give them a specialist desk
// when the task clearly says what they are doing
const TASK_ROLE_HINTS = [
  [/\b(test|tests|testing|spec|coverage)\b/, 'test-engineer'],
  [/\b(review|audit the diff|code review)\b/, 'code-reviewer'],
  [/\b(debug|bug|crash|stack ?trace|failing)\b/, 'debugger'],
  [/\b(security|vuln|cve|auth\b|secret)/, 'security-auditor'],
  [/\b(frontend|ui|css|react|component|layout)\b/, 'frontend-developer'],
  [/\b(perf|performance|latency|profil)/, 'performance-engineer'],
  [/\b(deploy|ci|docker|pipeline|infra)\b/, 'devops-engineer'],
  [/\b(database|sql|schema|migration|query)\b/, 'database-architect'],
  [/\b(architecture|design doc|refactor plan)\b/, 'architect-reviewer'],
]

function roleFor(subagentType, task = '') {
  const key = String(subagentType ?? '').replace(/_/g, '-')
  const role = Object.hasOwn(NAMES, key) ? key : 'general-purpose'
  if (role !== 'general-purpose' || !task) return role
  const low = task.toLowerCase()
  return TASK_ROLE_HINTS.find(([re]) => re.test(low))?.[1] ?? role
}

// ── Tool calls ─────────────────────────────────────────────────────────────
const canonical = value => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (isObject(value)) return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
  return JSON.stringify(value ?? null)
}

/**
 * Which call this is: 16 hex characters of sha256(tool name, NUL, the input as
 * canonical JSON). A PermissionRequest names no tool_use_id, so this is what
 * ties it to the PostToolUse of the very call that asked, and not to another
 * call of the same tool beside it.
 */
const callKey = (name, input) => createHash('sha256').update(`${name}\0${canonical(input)}`).digest('hex').slice(0, 16)

function permissionSummary(name, input) {
  if (FILE_TOOLS.includes(name)) return baseName(input.file_path || input.notebook_path) || name
  if (SHELL_TOOLS.includes(name)) return oneLine(input.command || input.description, 80) || name
  return name
}

const marked = (mark, value) => text(value) ? value.split('\n').map(line => `${mark} ${line}`).join('\n') : ''
/** What an edit takes out and what it puts in. */
const change = edit => [marked('-', edit.old_string), marked('+', edit.new_string)].filter(Boolean).join('\n')

/** All that a yes lets through: the command, or the file and what is written in it. */
function permissionDetail(name, input) {
  if (SHELL_TOOLS.includes(name)) {
    const command = String(input.command || input.description || '')
    return input.dangerouslyDisableSandbox === true ? `${command}\n\ndangerouslyDisableSandbox: true` : command
  }
  if (!FILE_TOOLS.includes(name)) return JSON.stringify(input)
  const notes = [input.replace_all === true && 'replace_all', input.edit_mode && input.edit_mode !== 'replace' && [input.edit_mode, input.cell_id].filter(Boolean).join(' ')].filter(Boolean)
  const file = String(input.file_path || input.notebook_path || '') + (notes.length ? ` (${notes.join(', ')})` : '')
  const edits = Array.isArray(input.edits) ? input.edits.filter(isObject) : [input]
  const written = text(input.content) || text(input.new_source) || edits.map(change).filter(Boolean).join('\n\n')
  return [file, written].filter(Boolean).join('\n\n')
}

const SUGGESTIONS_MAX = 4

/**
 * What the dialog offers to remember, as the card shows it, or [] when it
 * cannot be shown whole: "always allow" gives back Claude Code's own list
 * (requestDecision), so a shortened one would grant more than it says.
 * @param {unknown} raw permission_suggestions
 * @returns {object[]}
 */
export function cardSuggestions(raw) {
  if (!Array.isArray(raw)) return []
  let whole = true
  const cut = value => { whole = false; return value }
  const copy = (value, depth) => {
    if (typeof value === 'string') return value.length > 1000 ? cut('') : value
    if (typeof value === 'number') return Number.isFinite(value) ? value : null
    if (value === null || typeof value === 'boolean') return value
    if (typeof value !== 'object') return null
    const entries = Object.entries(value)
    if (depth >= 3 || entries.length > (Array.isArray(value) ? 8 : 12)) return cut(null)
    if (Array.isArray(value)) return value.map(v => copy(v, depth + 1))
    return Object.fromEntries(entries.map(([k, v]) => [k.length > 40 ? cut('') : k, copy(v, depth + 1)]))
  }
  const list = raw.filter(isObject)
  if (list.length > SUGGESTIONS_MAX) return []
  const shown = list.map(s => copy(s, 0))
  return whole ? shown : []
}

/**
 * An AskUserQuestion input as the card shows it, or null when it is not one.
 * @param {unknown} questions
 */
export function cardQuestions(questions) {
  if (!Array.isArray(questions) || !questions.length) return null
  const short = v => clip(v, QUESTION_TEXT_MAX)
  const out = questions.slice(0, 4).filter(q => isObject(q) && text(q.question)).map(q => ({
    question: short(q.question),
    header: clip(q.header, 80),
    multiSelect: q.multiSelect === true,
    options: (Array.isArray(q.options) ? q.options : []).slice(0, 8).filter(o => isObject(o) && text(o.label)).map(o => ({
      label: short(o.label),
      description: short(o.description),
      ...(text(o.preview) ? { preview: short(o.preview) } : {}),
    })),
  }))
  return out.length === questions.length ? out : null
}

/**
 * An AskUserQuestion input with the answers in it, as Claude Code reads them:
 * keyed by the question's own text, which the card may have shown shortened.
 * @param {unknown} toolInput
 * @param {unknown} answers card question -> answer
 * @returns {object | null} null when they answer none of its questions
 */
export function answeredInput(toolInput, answers) {
  const input = object(toolInput)
  const given = object(answers)
  const matched = (cardQuestions(input.questions) ?? [])
    .map((q, i) => [input.questions[i].question, Object.hasOwn(given, q.question) ? given[q.question] : null])
    .filter(([, answer]) => typeof answer === 'string')
  return matched.length ? { ...input, answers: Object.fromEntries(matched) } : null
}

/**
 * What a request asks for, as the card shows it: the fields shared by the
 * hook's event and by the requests of the office's own sessions.
 * @param {string} name the tool
 * @param {unknown} rawInput its input
 */
export function requestCard(name, rawInput) {
  const input = object(rawInput)
  const questions = name === 'AskUserQuestion' ? cardQuestions(input.questions) : null
  if (questions) return { kind: 'question', questions }
  if (name === 'ExitPlanMode') {
    const plan = typeof input.plan === 'string' ? input.plan : ''
    return { kind: 'plan', plan: clip(plan, PLAN_MAX), ...(plan.length > PLAN_MAX ? { detailTruncated: true } : {}) }
  }
  const detail = permissionDetail(name, input)
  return { kind: 'permission', detail: clip(detail, DETAIL_MAX), ...(detail.length > DETAIL_MAX ? { detailTruncated: true } : {}) }
}

const DENY_MESSAGE = 'Denied from Claude Office'
const DENY_PLAN_MESSAGE = 'Sigue planificando.'

/**
 * The office's answer to a request, in Claude Code's terms: the same for its
 * hook and for the SDK.
 * @param {string} name the tool
 * @param {unknown} rawInput its input
 * @param {unknown} suggestions what the dialog itself offered to remember, as Claude Code sent it
 * @param {{ decision: string, message?: string, answers?: Record<string, string> }} answer
 * @returns {{ behavior: 'allow', updatedInput?: object, updatedPermissions?: object[] } | { behavior: 'deny', message: string } | null}
 *   null for an answer this request cannot take
 */
export function requestDecision(name, rawInput, suggestions, answer) {
  const isPlan = name === 'ExitPlanMode'
  if (answer.decision === 'deny') return { behavior: 'deny', message: answer.message || (isPlan ? DENY_PLAN_MESSAGE : DENY_MESSAGE) }
  if (name === 'AskUserQuestion') {
    // A question nobody answered is not something to allow
    const updatedInput = answer.decision === 'answer' ? answeredInput(rawInput, answer.answers) : null
    return updatedInput && { behavior: 'allow', updatedInput }
  }
  if (answer.decision === 'allow') return { behavior: 'allow', ...(isPlan ? { updatedInput: object(rawInput) } : {}) }
  // Only what the dialog offered, never a rule the office made up
  if (answer.decision === 'allow-remember') return { behavior: 'allow', updatedPermissions: Array.isArray(suggestions) ? suggestions : [] }
  return null
}

/** The label of a request: a file name, the start of a command, else the tool. */
export const requestSummary = (name, input) => clip(permissionSummary(name, object(input)), 120)

function responseObject(resp) {
  if (isObject(resp)) return resp
  if (typeof resp !== 'string') return {}
  try { return object(JSON.parse(resp)) } catch { return {} }
}

function resultText(resp) {
  if (typeof resp === 'string') return clip(resp, 120)
  if (!isObject(resp)) return 'done'
  let out = 'output' in resp ? resp.output : 'result' in resp ? resp.result : 'content' in resp ? resp.content : 'done'
  if (Array.isArray(out)) out = out.map(c => isObject(c) ? String(c.text ?? '') : String(c)).join(' ')
  return clip(isObject(out) ? JSON.stringify(out) : out, 120)
}

const errorSummary = (err, limit = 60) => oneLine(err || '', limit) || 'unknown error'

const STATUS = {
  Read: i => `reading ${baseName(i.file_path)}`,
  Write: i => `writing ${baseName(i.file_path)}`,
  Edit: i => `editing ${baseName(i.file_path)}`,
  Bash: i => `running: ${clip(i.command || i.description || '', 60)}`,
  PowerShell: i => `running: ${clip(i.command || i.description || '', 60)}`,
  Grep: i => `searching for '${clip(i.pattern || '', 30)}'`,
  Glob: i => `finding files: ${clip(i.pattern || '', 40)}`,
  Skill: i => `using /${i.skill || 'skill'}`,
}

const NOTIFICATION_KINDS = {
  permission_prompt: 'permission',
  idle_prompt: 'idle',
  quota_auto_resume_fired: 'quota',
  quota_auto_resume_stale: 'quota',
  quota_auto_resume_disabled: 'quota',
  agent_needs_input: 'agent-input',
}

/**
 * The events that describe the session itself (its own Claude) rather than a
 * worker. Each returns the event, or { event, mode }, or null; all of them
 * need a session id and carry the prompt id.
 */
const SESSION_EVENTS = {
  /**
   * Also fired for turns Claude Code starts by itself: a background subagent
   * reporting back arrives as a prompt that begins "<task-notification>". Only
   * its <summary> travels, never the XML or the agent's result.
   */
  UserPromptSubmit(d) {
    const prompt = typeof d.prompt === 'string' ? d.prompt : ''
    if (!prompt.trimStart().startsWith('<task-notification>')) return { type: 'session_prompt', text: clip(prompt, 2000), isWakeup: false }
    const id = /<task-id>\s*([^<\s]+)\s*<\/task-id>/.exec(prompt)
    const status = /<status>\s*([^<\s]+)\s*<\/status>/.exec(prompt)
    const summary = /<summary>([\s\S]*?)<\/summary>/.exec(prompt)
    return {
      type: 'session_prompt',
      text: oneLine(summary ? summary[1] : 'a background task finished', 2000),
      isWakeup: true,
      ...(id ? { wakeupAgentId: clip(id[1], 80) } : {}),
      ...(status ? { wakeupStatus: clip(status[1], 40) } : {}),
    }
  },

  /** Claude's turn ended. It claims a prompt queued in the office chat, when there is one. */
  Stop(d, ctx) {
    const tasks = Array.isArray(d.background_tasks) ? d.background_tasks : []
    const event = {
      type: 'session_turn_end',
      text: clip(d.last_assistant_message, 2000),
      backgroundTasks: tasks.slice(0, 10).filter(isObject).map(t => ({
        id: clip(t.id, 64), type: clip(t.type, 40), status: clip(t.status, 40), description: oneLine(t.description, 120),
      })),
      crons: Array.isArray(d.session_crons) ? d.session_crons.length : 0,
      stopHookActive: Boolean(d.stop_hook_active),
    }
    // The id becomes a file name: only the shape Claude Code uses is looked up
    const sid = String(d.session_id ?? '')
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(sid) || !ctx.hasQueuedPrompt(sid)) return event
    return { event: { ...event, claim: true, nonce: ctx.randomHex() }, mode: 'claim' }
  },

  /** Claude is waiting for an answer. The content travels only when the office may give it. */
  PermissionRequest(d, ctx) {
    const name = String(d.tool_name || 'tool')
    const { kind, ...card } = requestCard(name, d.tool_input)
    const event = {
      type: 'session_needs_you',
      kind,
      toolName: clip(name, 80),
      summary: requestSummary(name, d.tool_input),
      callKey: callKey(name, d.tool_input),
      ...(d.agent_id ? { agentId: String(d.agent_id) } : {}),
    }
    if (!ctx.answerable) return event
    return {
      mode: 'wait',
      event: {
        ...event,
        answerable: true,
        permissionMode: clip(d.permission_mode || 'default', 40),
        suggestions: cardSuggestions(d.permission_suggestions),
        ...card,
        // The office must sign its answer over this nonce, so a squatter that
        // answers the POST without knowing the token is not believed
        nonce: ctx.randomHex(),
      },
    }
  },

  /** Only the types that mean the session waits on a person, or was paused by the quota. */
  Notification(d) {
    const type = String(d.notification_type ?? '')
    if (!Object.hasOwn(NOTIFICATION_KINDS, type)) return null
    return { type: 'session_needs_you', kind: NOTIFICATION_KINDS[type], notificationType: type, message: oneLine(d.message, 200) }
  },

  StopFailure: d => ({
    type: 'session_error',
    error: oneLine(d.error || 'unknown', 40),
    detail: oneLine(d.error_details || d.last_assistant_message || '', 200),
  }),

  PreCompact: d => ({ type: 'session_compact', phase: 'pre', trigger: oneLine(d.trigger || 'manual', 20) }),
  PostCompact: d => ({ type: 'session_compact', phase: 'post', trigger: oneLine(d.trigger || 'manual', 20) }),

  /** Lowers a permission hand the batch has answered; inside a worker it is that worker's. */
  PostToolBatch: d => ({
    type: 'session_tool_done',
    batch: true,
    count: Array.isArray(d.tool_calls) ? d.tool_calls.length : 0,
    ...(d.agent_id ? { agentId: String(d.agent_id) } : {}),
  }),

  /** The payload's own cwd is still the old one, so both fields are set here. */
  CwdChanged: d => text(d.new_cwd) && {
    type: 'session_cwd',
    cwd: d.new_cwd,
    project: folderName(d.new_cwd),
    ...(text(d.old_cwd) ? { oldCwd: d.old_cwd } : {}),
  },

  PostModelSwitch: d => text(d.to_model) && {
    type: 'session_model',
    model: clip(d.to_model, 80),
    ...(text(d.from_model) ? { fromModel: clip(d.from_model, 80) } : {}),
    ...(text(d.source) ? { switchSource: clip(d.source, 20) } : {}),
  },

  /** Only says "look now": the server reads the task list itself. The description stays behind. */
  TaskCreated: d => taskEvent('task_created', d),
  TaskCompleted: d => taskEvent('task_completed', d),

  /** An MCP server asks the user something. Its name only: the question may hold credentials or an auth URL. */
  Elicitation: d => ({
    type: 'session_needs_you',
    kind: 'elicitation',
    summary: oneLine(d.mcp_server_name, 80) || 'MCP server',
    ...(d.agent_id ? { agentId: String(d.agent_id) } : {}),
  }),

  /** What the user typed into the form never leaves the hook. */
  ElicitationResult: d => ({
    type: 'session_elicitation_done',
    server: oneLine(d.mcp_server_name, 80),
    ...(['accept', 'decline', 'cancel'].includes(d.action) ? { elicitationAction: d.action } : {}),
  }),

  TeammateIdle: d => ({
    type: 'teammate_idle',
    name: oneLine(d.teammate_name, 80),
    ...(d.agent_id ? { agentId: String(d.agent_id) } : {}),
  }),
}

function taskEvent(type, d) {
  const taskId = oneLine(d.task_id, 40)
  return taskId ? { type, taskId, subject: oneLine(d.task_subject, 120) } : null
}

/** A call of the Agent tool: a worker walks in, is linked, or is done. */
function agentToolEvent(d, ctx) {
  const input = object(d.tool_input)
  const id = d.tool_use_id ? `agent-${d.tool_use_id}` : ''

  if (d.hook_event_name === 'PreToolUse') {
    const description = String(input.description || input.prompt || '')
    const subagentType = String(input.subagent_type || input.agent_type || '')
    const role = roleFor(subagentType, description)
    return {
      type: 'agent_spawned',
      agent: {
        id: id || `agent-${role}-${ctx.randomHex().slice(0, 12)}`,
        name: NAMES[role],
        role,
        task: description ? clip(description, 80) : 'Working on task',
        agentType: subagentType || 'general-purpose',
        background: Boolean(input.run_in_background),
        // A nested spawn: the subagent this call was made in is the parent
        ...(d.agent_id ? { parentSubagentId: String(d.agent_id) } : {}),
      },
    }
  }
  if (d.hook_event_name === 'PostToolUseFailure') {
    // The launch itself failed: no subagent ever existed
    return id ? { type: 'agent_completed', agentId: id, result: `failed: ${errorSummary(d.error, 110)}` } : null
  }
  if (d.hook_event_name !== 'PostToolUse') return null

  const resp = responseObject(d.tool_response)
  if (resp.status === 'async_launched' || (input.run_in_background && resp.status !== 'completed')) {
    // A background launch: the agent is still working. Tie it to its subagent id
    const subagentId = resp.agentId || resp.agent_id
    return id && subagentId ? { type: 'agent_linked', agentId: id, subagentId: String(subagentId) } : null
  }
  const event = { type: 'agent_completed', agentId: id, result: resultText(d.tool_response) }
  for (const [from, to] of [['totalTokens', 'tokens'], ['totalDurationMs', 'durationMs'], ['totalToolUseCount', 'toolUses']]) {
    if (Number.isFinite(resp[from]) && resp[from] >= 0) event[to] = Math.trunc(resp[from])
  }
  if (text(resp.resolvedModel)) event.model = clip(resp.resolvedModel, 80)
  return event
}

/** An MCP call (mcp__<server>__<tool>): a transient worker while it runs. */
function mcpEvent(d, name) {
  const [server, ...rest] = name.slice('mcp__'.length).split('__')
  const tool = rest.join('__')
  if (d.hook_event_name === 'PreToolUse') return { type: 'mcp_call', server, tool }
  if (d.hook_event_name !== 'PostToolUse' && d.hook_event_name !== 'PostToolUseFailure') return null
  return { type: 'mcp_done', server, tool, callKey: callKey(name, d.tool_input), ...(d.agent_id ? { agentId: String(d.agent_id) } : {}) }
}

/** Every event about a tool call, on the main thread or inside a worker. */
function toolEvent(d, ctx, session) {
  const name = String(d.tool_name)
  const tool = clip(name, 80)
  const inAgent = d.agent_id ? { agentId: String(d.agent_id) } : {}
  const phase = d.hook_event_name

  if (phase === 'PermissionDenied') {
    // Auto mode refused the call. The reason travels only in its documented
    // bracketed form: anything else could quote the command
    const why = /^\[([^[\]\n]{1,60})\]$/.exec(String(d.reason ?? '').trim())
    return {
      type: 'agent_working',
      status: `denied: ${clip(name, 60)} (auto mode${why ? ` — ${why[1].trim()}` : ''})`,
      failed: true,
      denied: true,
      tool,
      ...(d.agent_id ? { ...inAgent, agentType: String(d.agent_type || 'general-purpose') } : {}),
    }
  }
  if (name.startsWith('mcp__')) return mcpEvent(d, name)
  if (name === 'Agent' || name === 'Task') return agentToolEvent(d, ctx)

  const role = roleFor(d.agent_type)
  const worker = d.agent_id ? { ...inAgent, agentType: String(d.agent_type || 'general-purpose'), role, name: NAMES[role] } : {}
  let signals = []
  if (SHELL_TOOLS.includes(name)) {
    // A bug in the classifier costs the signals, never the event
    try { signals = commandSignals(d, { project: session.project, gitBranch: ctx.gitBranch }) } catch { /* no signals */ }
  }
  const withSignals = signals.length ? { signals } : {}

  if (phase === 'PreToolUse') {
    const status = Object.hasOwn(STATUS, name) ? STATUS[name](object(d.tool_input)) : `using ${clip(name, 40)}`
    return { type: 'agent_working', status, tool, ...worker, ...withSignals }
  }
  if (phase === 'PostToolUseFailure') {
    return { type: 'agent_working', status: `failed: ${name} — ${errorSummary(d.error)}`, failed: true, tool, ...worker, ...withSignals }
  }
  if (phase !== 'PostToolUse') return null

  if (name === 'SubagentHandback') {
    // Some versions hand a background agent's report back through this call
    const input = object(d.tool_input)
    const resp = responseObject(d.tool_response)
    const agentId = d.agent_id || input.agent_id || input.agentId || resp.agent_id || resp.agentId
    return agentId ? { type: 'agent_completed', agentId: String(agentId), result: resultText(d.tool_response) } : null
  }
  // Without a session there is nothing to lower a hand on: only signals travel
  if (!session.sessionId) return signals.length ? { type: 'signal', signals, ...worker } : null
  // A background agent stopped with TaskStop gets no SubagentStop, so this
  // call is the only word that it is gone
  const stopped = name === 'TaskStop' ? object(d.tool_input).task_id || object(d.tool_input).shell_id : null
  return {
    type: 'session_tool_done',
    toolName: tool,
    callKey: callKey(name, d.tool_input),
    ...withSignals,
    ...(text(stopped) ? { taskId: clip(stopped, 40) } : {}),
    ...inAgent,
    ...promptOf(d),
  }
}

const promptOf = d => d.prompt_id ? { promptId: clip(d.prompt_id, 80) } : {}

/** Which session an event belongs to: every hook payload says so. */
function sessionOf(d) {
  return {
    ...(d.session_id ? { sessionId: String(d.session_id) } : {}),
    ...(text(d.cwd) ? { project: folderName(d.cwd), cwd: d.cwd } : {}),
    ...(text(d.transcript_path) ? { transcriptPath: d.transcript_path } : {}),
  }
}

/** The events with a rule of their own about when they count. */
function lifecycleEvent(d, session) {
  switch (d.hook_event_name) {
    case 'SessionStart':
      return session.sessionId ? {
        type: 'session_started',
        source: String(d.source || 'startup'),
        ...(d.model ? { model: String(d.model) } : {}),
        ...(d.session_title ? { title: clip(d.session_title, 120) } : {}),
      } : null
    case 'SessionEnd':
      return session.sessionId ? { type: 'session_ended', reason: String(d.reason || 'other') } : null
    // Sidechains that are not workers (the compaction summariser, prompt
    // suggestions) have an empty agent_type: phantoms the office never saw
    case 'SubagentStart':
      return d.agent_id && d.agent_type ? { type: 'agent_started', subagentId: String(d.agent_id), agentType: String(d.agent_type) } : null
    case 'SubagentStop':
      return d.agent_id && d.agent_type ? {
        type: 'agent_completed',
        agentId: String(d.agent_id),
        result: clip(d.last_assistant_message || 'done', 120),
        ...(text(d.agent_transcript_path) ? { agentTranscriptPath: clip(d.agent_transcript_path, 400) } : {}),
      } : null
    default:
      return undefined
  }
}

/**
 * @typedef {object} HookContext
 * @property {boolean} answerable the office answers requests
 * @property {(sessionId: string) => boolean} hasQueuedPrompt a chat prompt waits for the next Stop
 * @property {() => string} randomHex 32 hexadecimal characters
 * @property {(cwd: string) => string | null} gitBranch
 */

/**
 * @param {unknown} payload what Claude Code hands a hook on stdin
 * @param {HookContext} ctx
 * @returns {{ event: Record<string, any>, mode: 'post' | 'wait' | 'claim' } | null} null for what the office ignores
 */
export function toOfficeEvent(payload, ctx) {
  if (!isObject(payload)) return null
  const session = sessionOf(payload)
  const name = payload.hook_event_name

  let out = lifecycleEvent(payload, session)
  if (out === undefined) {
    if (typeof name === 'string' && Object.hasOwn(SESSION_EVENTS, name)) {
      out = session.sessionId ? SESSION_EVENTS[name](payload, ctx) : null
      if (out) {
        const { event, mode = 'post' } = out.event ? out : { event: out }
        return { event: { ...session, ...event, ...promptOf(payload) }, mode }
      }
    } else {
      out = payload.tool_name ? toolEvent(payload, ctx, session) : null
    }
  }
  return out ? { event: { ...session, ...out }, mode: 'post' } : null
}
