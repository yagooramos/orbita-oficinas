/**
 * What a robot may do on its own, what it asks the user, and what it cannot
 * do at all. It decides; asking is the engine's business.
 *
 * Reading inside the project is free. Writing asks, unless the user accepted
 * edits for this session. A command always asks. Whatever this file does not
 * know asks too.
 */
import { dirname, sep } from 'node:path'
import { fullPath, isInside, isOddWindowsPath, isSecret, realPlace } from './paths.js'

const READS = new Set(['Read', 'Glob', 'Grep'])
const WRITES = new Set(['Write', 'Edit'])
const SHELLS = new Set(['Bash', 'PowerShell'])
/** Files in these folders run commands later on, without asking. */
const GUARDED_FOLDER = /^\.(git|husky|vscode|idea|claude|github)$/i
/** "Always" is only offered for a command the card shows whole and at a glance. */
const REMEMBER_MAX = 300

const PLANNING = 'You are in plan mode: you can only read. Present your plan with ExitPlanMode and wait for the user to approve it.'
const FORBIDDEN = 'That file belongs to the office and cannot be opened.'
const ALLOW = Object.freeze({ verdict: 'allow' })
const ask = (suggestions = []) => ({ verdict: 'ask', suggestions })
const deny = message => ({ verdict: 'deny', message })
const always = (toolName, ruleContent) => [{ type: 'addRules', behavior: 'allow', destination: 'session', rules: [{ toolName, ruleContent }] }]

/**
 * @param {{ cwd: string, mode?: string, forbidden?: string[], platform?: NodeJS.Platform }} options
 *   `forbidden`: files and folders no robot opens, not even with permission
 */
export function createPermissions({ cwd, mode = 'default', forbidden = [], platform = process.platform }) {
  const project = realPlace(cwd) ?? cwd
  const closed = forbidden.map(f => realPlace(f) ?? f)
  /** The commands allowed for this session, word for word. */
  const commands = new Set()
  /** The folders outside the project it may read. */
  const folders = new Set()

  const command = (tool, text) => `${tool}\0${text}`

  /** @returns {{ real: string | null, inside: boolean, secret: boolean }} */
  function place(path) {
    const typed = String(path ?? '.') || '.'
    if (platform === 'win32' && isOddWindowsPath(typed)) return { real: null, inside: false, secret: true }
    const real = realPlace(fullPath(cwd, typed))
    return { real, inside: !!real && isInside(project, real), secret: !real || isSecret(real) || isSecret(typed) }
  }
  const isClosed = real => !!real && closed.some(f => isInside(f, real))

  function checkRead(tool, input) {
    const { real, inside, secret } = place(tool === 'Read' ? input.file_path : input.path)
    if (isClosed(real)) return deny(FORBIDDEN)
    if (secret) return ask()
    if (inside || Array.from(folders).some(f => isInside(f, real))) return ALLOW
    const folder = tool === 'Read' ? dirname(real) : real
    return ask(always('Read', `${folder}${folder.endsWith(sep) ? '' : sep}**`))
  }

  function checkWrite(input) {
    const { real, inside, secret } = place(input.file_path)
    if (isClosed(real)) return deny(FORBIDDEN)
    if (mode === 'plan') return deny(PLANNING)
    const guarded = !real || real.slice(project.length).split(/[\\/]/).some(part => GUARDED_FOLDER.test(part))
    if (!inside || secret || guarded) return ask()
    return mode === 'acceptEdits' ? ALLOW : ask([{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }])
  }

  return {
    get mode() { return mode },
    setMode(next) { mode = next },
    /** @returns {{ verdict: 'allow' } | { verdict: 'ask', suggestions: object[] } | { verdict: 'deny', message: string }} */
    check(tool, input) {
      if (READS.has(tool)) return checkRead(tool, input)
      if (WRITES.has(tool)) return checkWrite(input)
      if (SHELLS.has(tool)) {
        if (mode === 'plan') return deny(PLANNING)
        const text = String(input.command ?? '')
        if (commands.has(command(tool, text))) return ALLOW
        return ask(text.length <= REMEMBER_MAX ? always(tool, text) : [])
      }
      return tool === 'Agent' ? ALLOW : ask()
    },
    /** The user said "always": exactly what `check` offered. */
    remember(updates) {
      for (const update of updates ?? []) {
        if (update.type === 'setMode') mode = update.mode
        for (const { toolName, ruleContent } of update.rules ?? []) {
          if (toolName === 'Read') folders.add(ruleContent.slice(0, -3) || sep)
          else commands.add(command(toolName, ruleContent))
        }
      }
    },
  }
}
