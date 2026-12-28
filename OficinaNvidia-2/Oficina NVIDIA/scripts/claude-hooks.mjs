#!/usr/bin/env node
/**
 * claude-hooks.mjs - connects the sessions of a terminal to the office:
 * registers hooks/office-hook.mjs in Claude Code's settings.json
 * ($CLAUDE_CONFIG_DIR, else ~/.claude), and takes it back out.
 *
 *   npm run install-hooks    [-- --no-status-line | --status-line-only | --tool <id>]
 *   npm run uninstall-hooks  [-- the same]
 *
 * The entry names Node and the hook by path, with `args`, so no shell takes
 * part and spaces, accents and Windows need no quoting. Running it again
 * repairs: missing events are added, an install that moved is repointed, and
 * the entries of the old agent-tracker.sh are replaced. An entry is ours when
 * it runs a file ending in hooks/office-hook.mjs or hooks/agent-tracker.sh;
 * nothing else in the file is touched. A file that is not valid JSON is
 * refused, and one that changes is backed up first.
 *
 * The status line (the meters) is a bash script with its own installer,
 * hooks/install-hooks.sh, so there is none on Windows. --tool connects another
 * AI tool instead (install-tool-hooks.mjs).
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, constants, copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HOOK_EVENTS } from '../shared/hook-event.mjs'
import { main as toolHooks } from './install-tool-hooks.mjs'

const REPO_HOOKS = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'hooks')
const TIMEOUT_S = 600
const OURS = /(?:^|[\\/])hooks[\\/](?:office-hook\.mjs|agent-tracker\.sh)$/
const PLUGIN_NAME = 'agent-office'

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v)
const isGroup = g => isObject(g) && Array.isArray(g.hooks)
const quiet = () => {}

/** Split a shell command into words, honouring quotes and backslashes (enough for a hook command). */
export function shellWords(command) {
  const words = []
  let cur = ''
  let quote = null
  let has = false
  for (let i = 0; i < command.length; i++) {
    const ch = command[i]
    if (quote) {
      if (ch === quote) quote = null
      else if (ch === '\\' && quote === '"' && i + 1 < command.length) cur += command[++i]
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      has = true
    } else if (ch === '\\' && i + 1 < command.length) {
      cur += command[++i]
      has = true
    } else if (/\s/.test(ch)) {
      if (has || cur) words.push(cur)
      cur = ''
      has = false
    } else {
      cur += ch
      has = true
    }
  }
  if (has || cur) words.push(cur)
  return words
}

/**
 * The office hook a settings entry runs, the current one or the old
 * agent-tracker.sh, or null when the entry is someone else's.
 * @param {any} entry
 * @returns {string | null}
 */
export function hookPathOf(entry) {
  if (!isObject(entry)) return null
  const words = Array.isArray(entry.args) ? entry.args.filter(a => typeof a === 'string') : []
  if (typeof entry.command === 'string') {
    // Read twice: a backslash is an escape in a shell and a separator in a Windows path
    words.push(...shellWords(entry.command), ...shellWords(entry.command.replaceAll('\\', '/')))
  }
  return words.find(w => OURS.test(w)) ?? null
}

/** The enabled agent-office plugin, whose hooks do the same as these, or null. */
export function enabledPlugin(settings) {
  const plugins = isObject(settings?.enabledPlugins) ? settings.enabledPlugins : {}
  return Object.keys(plugins).find(k => plugins[k] && (k === PLUGIN_NAME || k.startsWith(`${PLUGIN_NAME}@`))) ?? null
}

/** The settings, {} for a missing or blank file. Throws for anything else that is not an object. */
function readSettings(file) {
  const text = existsSync(file) ? readFileSync(file, 'utf8').replace(/^\uFEFF/, '') : ''
  if (!text.trim()) return {}
  const refuse = why => new Error(`${file} ${why}. Nothing was changed: fix it (Claude Code cannot read it either) and run this again.`)
  let settings
  try { settings = JSON.parse(text) } catch (e) { throw refuse(`is not valid JSON (${e.message})`) }
  if (!isObject(settings)) throw refuse('does not hold a JSON object')
  return settings
}

const stamp = d => {
  const two = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`
}

/** Copy the file aside under a name no other backup has. */
function backUp(file, now) {
  const base = `${file}.backup.${stamp(now())}`
  for (let n = 0; ; n++) {
    const name = n ? `${base}.${n}` : base
    try {
      copyFileSync(file, name, constants.COPYFILE_EXCL)
      return name
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
    }
  }
}

/** Write the settings whole or not at all; a symlinked file stays a symlink. */
function save(file, settings, now) {
  const exists = existsSync(file)
  const backup = exists ? backUp(file, now) : undefined
  const target = exists ? realpathSync(file) : file
  mkdirSync(dirname(target), { recursive: true })
  const tmp = `${target}.${process.pid}.tmp`
  writeFileSync(tmp, `${JSON.stringify(settings, null, 2)}\n`, { mode: 0o600 })
  if (exists) chmodSync(tmp, statSync(target).mode & 0o777)
  renameSync(tmp, target)
  return { changed: true, ...(backup ? { backup } : {}) }
}

/**
 * Register the hook for every event the office listens to.
 * @param {string} settingsFile
 * @param {string} hookPath absolute path of hooks/office-hook.mjs
 * @param {string} nodePath the Node that will run it
 * @param {{ log?: (line: string) => void, now?: () => Date }} [opts]
 * @returns {{ changed: boolean, backup?: string }}
 */
export function installHooks(settingsFile, hookPath, nodePath, { log = quiet, now = () => new Date() } = {}) {
  const settings = readSettings(settingsFile)
  const counts = { added: 0, updated: 0, unchanged: 0 }
  let repaired = false
  const repair = message => { repaired = true; log(`[warn] ${message}`) }

  if (!isObject(settings.hooks)) {
    if ('hooks' in settings) repair('"hooks" was not an object; replaced')
    settings.hooks = {}
  }
  const { hooks } = settings

  for (const event of HOOK_EVENTS) {
    if (isObject(hooks[event])) {
      repair(`"hooks.${event}" was a single group; wrapped in a list`)
      hooks[event] = [hooks[event]]
    } else if (!Array.isArray(hooks[event])) {
      if (event in hooks) repair(`"hooks.${event}" was not a list; replaced`)
      hooks[event] = []
    }
    const groups = hooks[event]
    const ours = groups.filter(isGroup).flatMap(g => g.hooks.filter(h => hookPathOf(h)).map(h => ({ g, h })))

    if (!ours.length) {
      groups.push({ matcher: '', hooks: [{ type: 'command', command: nodePath, args: [hookPath], timeout: TIMEOUT_S }] })
      counts.added++
      continue
    }
    const [{ h: kept }, ...extra] = ours
    if (kept.command === nodePath && Array.isArray(kept.args) && kept.args.length === 1 && kept.args[0] === hookPath) {
      if (!extra.length) counts.unchanged++
    } else {
      log(`[update] ${event} (was ${hookPathOf(kept)})`)
      Object.assign(kept, { type: 'command', command: nodePath, args: [hookPath], timeout: TIMEOUT_S })
      counts.updated++
    }
    // A second entry of ours would tell the office everything twice
    for (const { g, h } of extra) {
      log(`[drop] ${event}: duplicate (${hookPathOf(h)})`)
      g.hooks.splice(g.hooks.indexOf(h), 1)
      if (!g.hooks.length) groups.splice(groups.indexOf(g), 1)
      repaired = true
    }
  }

  log(`hooks: ${counts.added} added, ${counts.updated} updated, ${counts.unchanged} unchanged`)
  return repaired || counts.added || counts.updated ? save(settingsFile, settings, now) : { changed: false }
}

/**
 * Take every office hook out, whatever checkout it points at, with the groups
 * and events that leaves empty.
 * @param {string} settingsFile
 * @param {{ log?: (line: string) => void, now?: () => Date }} [opts]
 * @returns {{ changed: boolean, backup?: string }}
 */
export function uninstallHooks(settingsFile, { log = quiet, now = () => new Date() } = {}) {
  const settings = readSettings(settingsFile)
  const { hooks } = settings
  let removed = 0
  for (const event of isObject(hooks) ? Object.keys(hooks) : []) {
    const single = isObject(hooks[event])
    const groups = single ? [hooks[event]] : hooks[event]
    if (!Array.isArray(groups)) continue
    const before = removed
    const left = groups.filter(g => {
      if (!isGroup(g)) return true
      const kept = g.hooks.filter(h => !hookPathOf(h))
      const gone = g.hooks.length - kept.length
      g.hooks = kept
      removed += gone
      return !gone || kept.length > 0
    })
    if (removed === before) continue
    log(`[remove] ${event}`)
    if (!left.length) delete hooks[event]
    else if (!single) hooks[event] = left
  }
  log(`hooks: ${removed} removed`)
  if (!removed) return { changed: false }
  if (!Object.keys(hooks).length) delete settings.hooks
  return save(settingsFile, settings, now)
}

// ── CLI ─────────────────────────────────────────────────────────────────────

const USAGE = 'Usage: npm run install-hooks (or uninstall-hooks) [-- --no-status-line | --status-line-only | --tool <id>]'

/** Run the status line's own installer (bash), its output passed through. */
function statusLineInstaller({ hooksDir, env, out, err }) {
  return args => {
    const res = spawnSync('bash', [join(hooksDir, 'install-hooks.sh'), ...args], { env, encoding: 'utf8' })
    if (res.stdout) out.write(res.stdout)
    if (res.stderr) err.write(res.stderr)
    return res.status ?? 1
  }
}

/**
 * @param {string[]} argv
 * @param {object} [opts] hooksDir is where the hook will live (the npx command passes its copy)
 * @returns {number} exit code
 */
export function main(argv, {
  env = process.env, home = homedir(), platform = process.platform, out = process.stdout, err = process.stderr,
  hooksDir = REPO_HOOKS, nodePath = process.execPath, runStatusLine = statusLineInstaller({ hooksDir, env, out, err }),
} = {}) {
  if (argv.some(a => a === '--tool' || a.startsWith('--tool='))) return toolHooks(argv, { out, err, home, hooksDir })
  if (argv.includes('--help') || argv.includes('-h')) { out.write(`${USAGE}\n`); return 0 }
  const unknown = argv.find(a => !['--uninstall', '--no-status-line', '--status-line-only'].includes(a))
  const [uninstall, noStatusLine, statusLineOnly] = ['--uninstall', '--no-status-line', '--status-line-only'].map(a => argv.includes(a))
  if (unknown || (noStatusLine && statusLineOnly)) {
    err.write(`${unknown ? `Unknown option: ${unknown}` : '--no-status-line and --status-line-only together leave nothing to do'}\n${USAGE}\n`)
    return 1
  }
  const settingsFile = join(env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'settings.json')
  const log = line => out.write(`  ${line}\n`)

  if (!statusLineOnly) {
    try {
      out.write(`${uninstall ? 'Taking the office hooks out of' : 'Registering the office hooks in'} ${settingsFile}\n`)
      const { changed, backup } = uninstall ? uninstallHooks(settingsFile, { log }) : installHooks(settingsFile, join(hooksDir, 'office-hook.mjs'), nodePath, { log })
      out.write(changed ? `  Done.${backup ? ` Your previous settings are in ${backup}` : ''}\n` : '  Nothing to change.\n')
      const plugin = uninstall ? null : enabledPlugin(readSettings(settingsFile))
      if (plugin) {
        log(`[warn] the ${plugin} plugin is enabled too, so every event reaches the office twice. Keep one:`)
        log(`       npm run uninstall-hooks -- --no-status-line, or claude plugin uninstall ${plugin}`)
      }
      if (changed) out.write('  Claude Code sessions that are already open notice when they restart.\n')
    } catch (e) {
      err.write(`${e.message}\n`)
      return 1
    }
  }

  if (noStatusLine) return 0
  if (platform === 'win32') {
    out.write('The status line (payroll, electricity and memory meters) is not available on Windows; the rest of the office does not need it.\n')
    return 0
  }
  const code = runStatusLine([...(uninstall ? ['--uninstall'] : []), '--status-line-only'])
  if (code === 0) return 0
  err.write('The status line (the meters) could not be set up; see above.\n')
  // The hooks are what the office runs on: they are in, and that is what was asked for
  return statusLineOnly ? code : 0
}

function isMainModule() {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isMainModule()) process.exitCode = main(process.argv.slice(2))
