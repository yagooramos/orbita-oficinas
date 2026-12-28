// Lo que se enseña de una petición (permiso, pregunta o plan) y cómo se le devuelve la respuesta a la IA.
// Procede de Claude Office, de W17ant (MIT). La licencia está en LICENSE-Claude-Office.
import { createHash } from 'node:crypto'

/** Como mucho `limit` caracteres, sin partir un emoji. */
export function clip(value, limit) {
  const s = String(value ?? '')
  if (s.length <= limit) return s
  const cut = s.slice(0, limit)
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut
}
export const oneLine = (value, limit) => clip(String(value ?? '').split(/\s+/).filter(Boolean).join(' '), limit)
export const baseName = value => String(value ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? ''

/** The longest command, path or input a permission card shows. */
export const DETAIL_MAX = 20_000
/** The longest plan a plan card shows. */
export const PLAN_MAX = 40_000
/** The longest single text of a question (question, label, description, preview). */
export const QUESTION_TEXT_MAX = 2000

const FILE_TOOLS = ['Write', 'Edit', 'Read', 'MultiEdit', 'NotebookEdit']
const SHELL_TOOLS = ['Bash', 'PowerShell']

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v)
const object = v => isObject(v) ? v : {}
const text = v => typeof v === 'string' && v ? v : null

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
export const callKey = (name, input) => createHash('sha256').update(`${name}\0${canonical(input)}`).digest('hex').slice(0, 16)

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

const DENY_MESSAGE = 'La persona ha dicho que no.'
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

/** Lo que está haciendo, en pocas palabras, para verlo desde la sala. */
export function doingOf(name, rawInput) {
  const i = object(rawInput)
  const file = baseName(i.file_path || i.notebook_path || i.path)
  if (name === 'Read') return `Leyendo ${file}`
  if (name === 'Write') return `Escribiendo ${file}`
  if (['Edit', 'MultiEdit', 'NotebookEdit'].includes(name)) return `Editando ${file}`
  if (SHELL_TOOLS.includes(name)) return `Ejecutando ${oneLine(i.command || i.description, 60)}`
  if (name === 'Glob' || name === 'Grep') return `Buscando ${oneLine(i.pattern, 40)}`
  if (name === 'WebFetch') return `Abriendo ${oneLine(i.url, 60)}`
  if (name === 'WebSearch') return `Buscando en internet: ${oneLine(i.query, 50)}`
  if (name === 'Agent' || name === 'Task') return `Pidiendo ayuda: ${oneLine(i.description, 60)}`
  if (name === 'TodoWrite' || /^Task[A-Z]/.test(name)) return 'Organizando los pasos'
  if (name === 'AskUserQuestion') return 'Preparando una pregunta'
  if (name === 'ExitPlanMode') return 'Presentando su plan'
  return `Usando ${oneLine(name, 40)}`
}
