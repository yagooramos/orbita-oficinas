/**
 * What the robots work with: their tools as the model is told about them, and
 * what each one does. They carry Claude Code's names, which the office's cards
 * and scene already know how to show.
 *
 * Nothing here asks for permission: the engine did, before calling.
 * AskUserQuestion, ExitPlanMode and Agent are the engine's own.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fullPath } from './paths.js'
import { search } from './search.js'
import { SHELL_TOOL, runCommand } from './shell.js'

const LINES_MAX = 2000
const LINE_MAX = 2000
const TEXT_MAX = 50_000
const FILE_SIZE_MAX = 10_000_000

const string = description => ({ type: 'string', description })
const number = description => ({ type: 'integer', description })
const flag = description => ({ type: 'boolean', description })
const define = (name, description, properties, required) => ({
  type: 'function', function: { name, description, parameters: { type: 'object', properties, required } },
})

const READ = define('Read', 'Reads a text file and returns it with line numbers. Read a file before changing it.', {
  file_path: string('The file, absolute or relative to the project folder'),
  offset: number('First line to read, for long files'), limit: number('How many lines to read'),
}, ['file_path'])
const GLOB = define('Glob', 'Finds files by name pattern, such as "**/*.ts" or "src/**/*.{js,jsx}".', {
  pattern: string('The pattern'), path: string('Folder to look in; the project folder by default'),
}, ['pattern'])
const GREP = define('Grep', 'Searches the text of files with a JavaScript regular expression. Prefer it to running grep or findstr.', {
  pattern: string('The regular expression'), path: string('File or folder to search; the project folder by default'),
  glob: string('Only files whose name matches, such as "*.ts"'),
  output_mode: { type: 'string', enum: ['files_with_matches', 'content', 'count'], description: 'files_with_matches (default) lists files; content shows the lines' },
  case_insensitive: flag('Ignore upper and lower case'), context: number('Lines to show around each match, with content'), head_limit: number('At most this many results'),
}, ['pattern'])
const EDIT = define('Edit', 'Replaces an exact piece of text in a file. old_string must appear exactly once, without the line numbers that Read shows, unless replace_all is true.', {
  file_path: string('The file'), old_string: string('The text to replace, exactly as it is in the file'), new_string: string('The text to put in its place'),
  replace_all: flag('Replace every occurrence'),
}, ['file_path', 'old_string', 'new_string'])
const WRITE = define('Write', 'Creates a file, or replaces all of an existing one (read it first). To change part of a file, use Edit.', {
  file_path: string('The file'), content: string('All of its text'),
}, ['file_path', 'content'])
const shell = name => define(name, `Runs a ${name === 'Bash' ? 'bash' : 'Windows PowerShell'} command in the project folder; every call starts there anew. The user must approve it. It gets no keyboard input, and a command that does not end by itself (a server, a watcher) is stopped when its time is up.`, {
  command: string('The command'), description: string('What it does, in a few words, in the language of the user'), timeout: number('Milliseconds before it is stopped (120000 by default, 600000 at most)'),
}, ['command'])
const QUESTION = define('AskUserQuestion', 'Asks the user to choose when a decision is theirs and you cannot settle it from the project. They can always write another answer.', {
  questions: { type: 'array', minItems: 1, maxItems: 4, items: {
    type: 'object', required: ['question', 'header', 'options'], properties: {
      question: string('The question, complete'), header: string('One or two words that name it'), multiSelect: flag('More than one option may be chosen'),
      options: { type: 'array', minItems: 2, maxItems: 4, items: { type: 'object', required: ['label', 'description'], properties: { label: string('The option, in a few words'), description: string('What it means or implies') } } },
    },
  } },
}, ['questions'])
const AGENT = define('Agent', 'Gives a piece of work to a helper, which works on its own and returns a report. Use it for searches across many files or for parts that do not depend on each other; several calls in one answer work at the same time.', {
  description: string('The work in three to six words'), prompt: string('Everything the helper needs to know: it does not see this conversation'),
  subagent_type: { type: 'string', enum: ['general-purpose', 'Explore'], description: 'Explore only reads; general-purpose can also change files and run commands' },
}, ['description', 'prompt'])
const PLAN = define('ExitPlanMode', 'Shows the user your finished plan and asks them to approve it before you change anything.', {
  plan: string('The plan, in Markdown'),
}, ['plan'])

/**
 * The tools of a robot, or of a helper of one.
 * @param {{ mode: string, platform?: NodeJS.Platform, helper?: boolean, readOnly?: boolean }} options
 */
export function toolsFor({ mode, platform = process.platform, helper = false, readOnly = false }) {
  const plans = mode === 'plan'
  return [
    READ, GLOB, GREP,
    ...(plans || readOnly ? [] : [EDIT, WRITE, shell(SHELL_TOOL(platform))]),
    ...(helper ? [] : [QUESTION, AGENT, ...(plans ? [PLAN] : [])]),
  ]
}

const DEFINITIONS = new Map([READ, GLOB, GREP, EDIT, WRITE, shell('Bash'), shell('PowerShell'), QUESTION, AGENT, PLAN].map(t => [t.function.name, t.function.parameters]))

/** What is wrong with a call, in words the model can act on; null when it can be tried. */
export function badInput(name, input) {
  const wanted = DEFINITIONS.get(name)
  if (!wanted) return `There is no tool called ${name}.`
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return `The arguments of ${name} are not a JSON object. Send them again, complete.`
  for (const key of wanted.required) if (input[key] === undefined || input[key] === null) return `${name} needs "${key}".`
  for (const [key, value] of Object.entries(input)) {
    if (wanted.properties[key]?.type === 'string' && typeof value !== 'string') return `"${key}" of ${name} must be a text.`
  }
  return null
}

/**
 * A call's arguments as they were meant: some models send a list or a yes as
 * a text.
 */
export function normalInput(name, input) {
  const wanted = DEFINITIONS.get(name)?.properties
  if (!wanted || typeof input !== 'object' || input === null || Array.isArray(input)) return input
  return Object.fromEntries(Object.entries(input).map(([key, value]) => {
    const type = wanted[key]?.type
    if (typeof value !== 'string' || !type || type === 'string') return [key, value]
    if (type === 'integer') return [key, Number(value) || undefined]
    try { return [key, JSON.parse(value.toLowerCase() === 'true' || value.toLowerCase() === 'false' ? value.toLowerCase() : value)] } catch { return [key, value] }
  }))
}

const ok = (content, response) => ({ content, isError: false, response: response ?? { content } })
const failed = content => ({ content, isError: true, response: { content } })

const BOM = '\ufeff'
/** The text of a file, and how to write it back the way it was. */
function decode(bytes) {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe
  if (!utf16 && bytes.subarray(0, 8000).includes(0)) return null
  const raw = bytes.toString(utf16 ? 'utf16le' : 'utf8')
  const marked = raw.startsWith(BOM)
  return { text: marked ? raw.slice(1) : raw, encode: text => Buffer.from((marked ? BOM : '') + text, utf16 ? 'utf16le' : 'utf8') }
}

const WHY = { ENOENT: 'does not exist', EISDIR: 'is a folder', EACCES: 'cannot be opened: access denied', EPERM: 'cannot be opened: access denied', EBUSY: 'is in use by another program', ENOTDIR: 'is not in a folder' }

/** @param {{ cwd: string, env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, searchMs?: number }} options */
export function createTools({ cwd, env = process.env, platform = process.platform, searchMs }) {
  /** File -> when it had last changed, as far as this robot knows. */
  const known = new Map()

  async function open(path) {
    const info = await stat(path)
    if (info.isDirectory()) throw Object.assign(new Error(), { code: 'EISDIR' })
    if (info.size > FILE_SIZE_MAX) return { problem: 'is too large to open: use Grep to find the part you need' }
    const decoded = decode(await readFile(path))
    return decoded ? { ...decoded, changed: info.mtimeMs } : { problem: 'is not a text file' }
  }

  const actions = {
    async Read({ file_path: name, offset, limit }) {
      const path = fullPath(cwd, name)
      const file = await open(path)
      if (file.problem) return failed(`${name} ${file.problem}.`)
      known.set(path, file.changed)
      if (!file.text) return ok(`${name} is empty.`)
      const lines = file.text.split(/\r?\n/)
      if (lines.at(-1) === '') lines.pop()
      const first = Math.max(1, Math.trunc(offset) || 1)
      const wanted = Math.min(LINES_MAX, Math.max(1, Math.trunc(limit) || LINES_MAX))
      let out = '', next = first
      for (; next <= lines.length && next < first + wanted; next++) {
        const line = lines[next - 1]
        const row = `${next}\t${line.length > LINE_MAX ? `${line.slice(0, LINE_MAX)}…` : line}\n`
        if (out.length + row.length > TEXT_MAX) break
        out += row
      }
      if (first > lines.length) return failed(`${name} has only ${lines.length} lines.`)
      return ok(next > lines.length ? out.trimEnd() : `${out}(lines ${first} to ${next - 1} of ${lines.length}: read on with offset ${next})`)
    },

    async Write({ file_path: name, content }) {
      const path = fullPath(cwd, name)
      const before = await stat(path).catch(() => null)
      if (before?.isDirectory()) return failed(`${name} is a folder.`)
      if (before && known.get(path) !== before.mtimeMs) return failed(`${name} already exists${known.has(path) ? ' and has changed since you read it' : ''}: Read it before writing over it.`)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, content)
      known.set(path, (await stat(path)).mtimeMs)
      return ok(before ? `${name} was written.` : `${name} was created.`)
    },

    async Edit({ file_path: name, old_string: from, new_string: to, replace_all: all }) {
      const path = fullPath(cwd, name)
      const file = await open(path)
      if (file.problem) return failed(`${name} ${file.problem}.`)
      if (!from) return failed('old_string is empty: to create a file, use Write.')
      if (from === to) return failed('old_string and new_string are the same.')
      // A file of Windows, and a model that only writes \n
      const windows = file.text.includes('\r\n')
      const native = text => windows ? text.replace(/\r?\n/g, '\r\n') : text
      const parts = file.text.split(native(from))
      if (parts.length === 1) return failed(`That text is not in ${name}. Read the file and copy the text exactly, spaces included and without line numbers.`)
      if (parts.length > 2 && all !== true) return failed(`That text appears ${parts.length - 1} times in ${name}: include more of what surrounds it, or use replace_all.`)
      await writeFile(path, file.encode(parts.join(native(to))))
      known.set(path, (await stat(path)).mtimeMs)
      return ok(`${name} was changed${parts.length > 2 ? ` in ${parts.length - 1} places` : ''}.`)
    },

    Glob: async ({ pattern, path }, { signal }) => ok(await search('glob', { cwd, root: fullPath(cwd, path || '.'), pattern }, { signal, ms: searchMs })),
    Grep: async ({ path, ...input }, { signal }) => ok(await search('grep', { ...input, cwd, root: fullPath(cwd, path || '.') }, { signal, ms: searchMs })),

    async command({ command, timeout }, { signal }) {
      const { code, stdout, stderr, stopped, ms } = await runCommand(command, { cwd, env, timeout, signal, platform })
      const said = [stdout, stderr].filter(Boolean).join('\n')
      const response = { stdout, stderr, interrupted: stopped === 'user' }
      if (stopped) return { content: [stopped === 'user' ? 'The user stopped the command.' : `The command was stopped after ${ms} ms.`, said].filter(Boolean).join('\n'), isError: true, response }
      return code === 0 ? { content: said || '(no output)', isError: false, response } : { content: `Exit code ${code ?? 1}\n${said}`.trimEnd(), isError: true, response }
    },
  }
  actions.Bash = actions.PowerShell = actions.command

  return {
    /**
     * @param {string} name @param {object} input @param {{ signal?: AbortSignal }} [options]
     * @returns {Promise<{ content: string, isError: boolean, response: object }>}
     */
    async run(name, input, { signal } = {}) {
      const bad = badInput(name, input)
      if (bad) return failed(bad)
      try {
        return await actions[name](input, { signal })
      } catch (err) {
        return failed(WHY[err.code] ? `${input.file_path ?? input.path ?? name} ${WHY[err.code]}.` : err.message)
      }
    },
  }
}
