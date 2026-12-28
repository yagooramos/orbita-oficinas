/**
 * scripts/claude-hooks.mjs: registers hooks/office-hook.mjs in Claude Code's
 * settings.json and takes it back out. Every run works in a temp dir; the
 * command line gets its environment by hand, so it can never reach the real
 * ~/.claude.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { hookPathOf, installHooks, main, uninstallHooks } from '../scripts/claude-hooks.mjs'
import { HOOK_EVENTS } from '../shared/hook-event.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const HOOK = join(ROOT, 'hooks', 'office-hook.mjs')
const NODE = process.execPath
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

const entry = (hook = HOOK, node = NODE) => ({ type: 'command', command: node, args: [hook], timeout: 600 })
const group = (...hooks: unknown[]) => ({ matcher: '', hooks })
/** Windows keeps no file modes, has no $HOME and gets no status line. */
const posix = process.platform !== 'win32'
const legacy = (dir = '/old/checkout') => ({ type: 'command', command: `bash "${dir}/hooks/agent-tracker.sh"` })
const foreign = { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo mine' }] }

let dir: string
let file: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'claude-hooks-'))
  file = join(dir, '.claude', 'settings.json')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const write = (settings: unknown) => {
  mkdirSync(join(dir, '.claude'), { recursive: true })
  const text = typeof settings === 'string' ? settings : JSON.stringify(settings, null, 2) + '\n'
  writeFileSync(file, text)
  return text
}
const text = () => readFileSync(file, 'utf8')
const read = () => JSON.parse(text())
const backups = () => readdirSync(join(dir, '.claude')).filter(f => f.startsWith('settings.json.backup.')).sort()

describe('installHooks', () => {
  it('registers the 23 events on a machine without settings, run without a shell', () => {
    expect(installHooks(file, HOOK, NODE)).toEqual({ changed: true })
    const { hooks } = read()
    expect(Object.keys(hooks).sort()).toEqual([...HOOK_EVENTS].sort())
    expect(Object.keys(hooks)).toHaveLength(23)
    for (const groups of Object.values(hooks)) expect(groups).toEqual([group(entry())])
    // A command hook there would replace git's worktree creation
    expect(hooks).not.toHaveProperty('WorktreeCreate')
  })

  it('keeps every other hook and setting where it was, and backs the file up first', () => {
    const before = write({ model: 'opus', permissions: { allow: ['Bash(ls:*)'] }, hooks: { PreToolUse: [foreign], WorktreeCreate: [foreign] } })
    const { changed, backup } = installHooks(file, HOOK, NODE)
    expect(changed).toBe(true)
    expect(readFileSync(backup!, 'utf8')).toBe(before)
    const after = read()
    expect(after).toMatchObject({ model: 'opus', permissions: { allow: ['Bash(ls:*)'] } })
    expect(after.hooks.PreToolUse).toEqual([foreign, group(entry())])
    expect(after.hooks.WorktreeCreate).toEqual([foreign])
  })

  it('a second run changes nothing, not even with a timeout of your own', () => {
    installHooks(file, HOOK, NODE)
    const settings = read()
    settings.hooks.Stop[0].hooks[0].timeout = 30
    const before = write(settings)
    expect(installHooks(file, HOOK, NODE)).toEqual({ changed: false })
    expect(text()).toBe(before)
    expect(backups()).toEqual([])
  })

  it('adds only what an older install lacks', () => {
    installHooks(file, HOOK, NODE)
    const settings = read()
    delete settings.hooks.TeammateIdle
    write(settings)
    expect(installHooks(file, HOOK, NODE).changed).toBe(true)
    expect(read().hooks.TeammateIdle).toEqual([group(entry())])
  })

  it('repoints an install that moved, and one whose Node is another, in place', () => {
    write({ hooks: { PreToolUse: [foreign, { matcher: '', hooks: [{ type: 'command', command: 'echo first' }, entry('/old/hooks/office-hook.mjs')] }], Stop: [group(entry(HOOK, '/old/node'))] } })
    installHooks(file, HOOK, NODE)
    const { hooks } = read()
    expect(hooks.PreToolUse).toEqual([foreign, group({ type: 'command', command: 'echo first' }, entry())])
    expect(hooks.Stop).toEqual([group(entry())])
  })

  it('replaces the entries of the old agent-tracker.sh, however they were quoted, and drops duplicates', () => {
    write({
      hooks: {
        PreToolUse: [group(legacy())],
        PostToolUse: [group({ type: 'command', command: 'bash /home/me/My\\ App/hooks/agent-tracker.sh' })],
        Stop: [group({ type: 'command', command: 'bash "C:\\Users\\José\\Mi app\\hooks\\agent-tracker.sh"' })],
        SessionStart: [group(legacy('/a')), foreign, group(legacy('/b')), group(entry('/c/hooks/office-hook.mjs'))],
      },
    })
    installHooks(file, HOOK, NODE)
    const { hooks } = read()
    for (const event of ['PreToolUse', 'PostToolUse', 'Stop']) expect(hooks[event]).toEqual([group(entry())])
    expect(hooks.SessionStart).toEqual([group(entry()), foreign])
    expect(text()).not.toContain('agent-tracker.sh')
  })

  it('works with a Windows path with accents and spaces', () => {
    const hook = 'C:\\Users\\José\\Mi app\\hooks\\office-hook.mjs'
    const node = 'C:\\Program Files\\nodejs\\node.exe'
    installHooks(file, hook, node)
    expect(read().hooks.Stop).toEqual([group(entry(hook, node))])
    expect(installHooks(file, hook, node)).toEqual({ changed: false })
    expect(uninstallHooks(file).changed).toBe(true)
    expect(read()).toEqual({})
  })

  it('leaves look-alikes alone', () => {
    const mine = [
      group({ type: 'command', command: 'bash ~/bin/my-agent-tracker.sh --log /tmp/x' }),
      group({ type: 'command', command: 'node', args: ['/me/office-hook.mjs'] }),
      group({ type: 'command', command: 'node /me/hooks/my-office-hook.mjs' }),
    ]
    write({ hooks: { PreToolUse: mine } })
    installHooks(file, HOOK, NODE)
    expect(read().hooks.PreToolUse).toEqual([...mine, group(entry())])
    uninstallHooks(file)
    expect(read()).toEqual({ hooks: { PreToolUse: mine } })
  })

  it('refuses a file that is not valid JSON, and writes nothing', () => {
    for (const broken of ['{"model": "opus",}', '{ nope', '[]', '"x"']) {
      write(broken)
      expect(() => installHooks(file, HOOK, NODE)).toThrow(/settings\.json.*Nothing was changed/s)
      expect(() => uninstallHooks(file)).toThrow(/Nothing was changed/)
      expect(text()).toBe(broken)
      expect(backups()).toEqual([])
    }
  })

  it('takes an empty file, or one that starts with a byte order mark, as what it is', () => {
    write('\n  \n')
    installHooks(file, HOOK, NODE)
    expect(Object.keys(read())).toEqual(['hooks'])
    write('\uFEFF{"model":"opus"}')
    installHooks(file, HOOK, NODE)
    expect(read().model).toBe('opus')
  })

  it('survives shapes Claude Code itself would reject, and says what it repaired', () => {
    const said: string[] = []
    write({ hooks: { PreToolUse: foreign, PostToolUse: { matcher: '', hooks: ['junk', legacy()] }, SubagentStop: ['junk', 42, group(legacy())], Stop: 'nope' } })
    installHooks(file, HOOK, NODE, { log: (s: string) => said.push(s) })
    const { hooks } = read()
    expect(hooks.PreToolUse).toEqual([foreign, group(entry())])
    expect(hooks.PostToolUse).toEqual([group('junk', entry())])
    expect(hooks.SubagentStop).toEqual(['junk', 42, group(entry())])
    expect(hooks.Stop).toEqual([group(entry())])
    expect(said.join('\n')).toMatch(/hooks\.Stop/)
    write({ model: 'opus', hooks: [] })
    installHooks(file, HOOK, NODE)
    expect(read()).toMatchObject({ model: 'opus', hooks: { Stop: [group(entry())] } })
  })

  it.runIf(posix)('never overwrites a backup, and writes through a symlinked settings file keeping its mode', () => {
    const real = join(dir, 'dotfiles.json')
    writeFileSync(real, '{"model":"a"}', { mode: 0o600 })
    mkdirSync(join(dir, '.claude'))
    symlinkSync(real, file)
    const now = () => new Date(2026, 9, 15, 12, 0, 0)
    installHooks(file, HOOK, NODE, { now })
    uninstallHooks(file, { now })
    expect(backups()).toEqual(['settings.json.backup.20261015_120000', 'settings.json.backup.20261015_120000.1'])
    expect(readFileSync(join(dir, '.claude', backups()[0]), 'utf8')).toBe('{"model":"a"}')
    expect(lstatSync(file).isSymbolicLink()).toBe(true)
    expect(read()).toEqual({ model: 'a' })
    expect(statSync(real).mode & 0o777).toBe(0o600)
  })
})

describe('uninstallHooks', () => {
  it('gives the file back byte for byte after an install', () => {
    const before = write({ model: 'opus', hooks: { PreToolUse: [foreign], Stop: [] } })
    installHooks(file, HOOK, NODE)
    // An event that was there empty gets our group; taking it out leaves nothing of the event
    expect(uninstallHooks(file).changed).toBe(true)
    expect(read()).toEqual({ model: 'opus', hooks: { PreToolUse: [foreign] } })
    write(before)
    expect(uninstallHooks(file)).toEqual({ changed: false })
    expect(text()).toBe(before)
  })

  it('takes out the old and the new hook, wherever they point, and only them', () => {
    write({ hooks: { PreToolUse: [foreign, group(legacy()), group(entry('/moved/hooks/office-hook.mjs'))], PostToolUse: [group({ type: 'command', command: 'echo x' }, legacy())], Stop: group(legacy()), Custom: [group(legacy())] } })
    uninstallHooks(file)
    expect(read()).toEqual({ hooks: { PreToolUse: [foreign], PostToolUse: [group({ type: 'command', command: 'echo x' })] } })
  })

  it('does nothing, and creates nothing, without a settings file', () => {
    expect(uninstallHooks(file)).toEqual({ changed: false })
    expect(existsSync(join(dir, '.claude'))).toBe(false)
  })
})

it('hookPathOf names the hook an entry runs, or null when it is not ours', () => {
  expect(hookPathOf(entry())).toBe(HOOK)
  expect(hookPathOf(legacy())).toBe('/old/checkout/hooks/agent-tracker.sh')
  expect(hookPathOf({ command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/hooks/office-hook.mjs'] })).toBe('${CLAUDE_PLUGIN_ROOT}/hooks/office-hook.mjs')
  for (const other of [null, 'x', {}, { command: 'say done' }, { command: 7, args: [3] }]) expect(hookPathOf(other)).toBeNull()
})

describe('the command line', () => {
  const statusCalls: string[][] = []
  function run(argv: string[], { platform = 'linux', env = {}, status = 0 }: { platform?: string; env?: Record<string, string>; status?: number } = {}) {
    let out = ''
    let err = ''
    statusCalls.length = 0
    const code = main(argv, {
      env: { HOME: dir, ...env },
      home: dir,
      platform,
      out: { write: (s: string) => { out += s } },
      err: { write: (s: string) => { err += s } },
      runStatusLine: (args: string[]) => { statusCalls.push(args); return status },
    })
    return { code, out, err }
  }

  it('installs in ~/.claude and hands the status line to its own script', () => {
    const r = run([])
    expect(r).toMatchObject({ code: 0, err: '' })
    expect(read().hooks.Stop).toEqual([group(entry())])
    expect(statusCalls).toEqual([['--status-line-only']])
    expect(r.out).toContain(file)
    expect(run(['--uninstall']).code).toBe(0)
    expect(statusCalls).toEqual([['--uninstall', '--status-line-only']])
    expect(read()).toEqual({})
  })

  it('--no-status-line leaves the status line alone; --status-line-only leaves the hooks alone; both together are refused', () => {
    run(['--no-status-line'])
    expect(statusCalls).toEqual([])
    rmSync(file)
    run(['--status-line-only'])
    expect(statusCalls).toEqual([['--status-line-only']])
    expect(existsSync(file)).toBe(false)
    const both = run(['--no-status-line', '--status-line-only'])
    expect(both.code).toBe(1)
    expect(both.err).toContain('leave nothing to do')
  })

  it('on Windows installs the hooks with nothing else, and says the meters are not there', () => {
    const r = run([], { platform: 'win32' })
    expect(r.code).toBe(0)
    expect(statusCalls).toEqual([])
    expect(r.out).toMatch(/status line.*Windows/i)
    expect(read().hooks.Stop).toEqual([group(entry())])
  })

  it('a status line that could not be registered does not undo the hooks', () => {
    const r = run([], { status: 1 })
    expect(r.code).toBe(0)
    expect(r.err).toMatch(/status line/)
    expect(run(['--status-line-only'], { status: 1 }).code).toBe(1)
  })

  it('honours CLAUDE_CONFIG_DIR, and an empty one means ~/.claude', () => {
    const config = join(dir, 'elsewhere')
    run([], { env: { CLAUDE_CONFIG_DIR: config } })
    expect(existsSync(join(config, 'settings.json'))).toBe(true)
    expect(existsSync(file)).toBe(false)
    run([], { env: { CLAUDE_CONFIG_DIR: '' } })
    expect(existsSync(file)).toBe(true)
  })

  it('warns when the plugin is enabled too: every event would arrive twice', () => {
    write({ enabledPlugins: { 'agent-office@agent-office': true } })
    expect(run([]).out).toMatch(/agent-office@agent-office plugin is enabled too.*twice/s)
  })

  it('says why it stopped, in one line, on broken JSON or an unknown option', () => {
    write('{ nope')
    const r = run([])
    expect(r.code).toBe(1)
    expect(r.err).toContain('is not valid JSON')
    expect(r.err.trimEnd().split('\n')).toHaveLength(1)
    expect(statusCalls).toEqual([])
    expect(run(['--nope'])).toMatchObject({ code: 1, err: expect.stringContaining('--nope') })
  })

  it.runIf(posix)('is what the npm scripts run, and --tool goes to the installer of the other tools', () => {
    expect(pkg.scripts['install-hooks']).toBe('node scripts/claude-hooks.mjs')
    expect(pkg.scripts['uninstall-hooks']).toBe('node scripts/claude-hooks.mjs --uninstall')
    expect(pkg.scripts['install-status-line']).toBe('node scripts/claude-hooks.mjs --status-line-only')
    expect(pkg.files).toContain('scripts/claude-hooks.mjs')
    mkdirSync(join(dir, '.gemini'))
    const r = spawnSync(NODE, [join(ROOT, 'scripts', 'claude-hooks.mjs'), '--tool', 'gemini'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir } })
    expect(r.status).toBe(0)
    expect(readFileSync(join(dir, '.gemini', 'settings.json'), 'utf8')).toContain('office-relay.py')
    expect(existsSync(file)).toBe(false)
  })

  it.runIf(posix)('run for real, registers the hooks and the status line', () => {
    const r = spawnSync(NODE, [join(ROOT, 'scripts', 'claude-hooks.mjs')], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir } })
    expect(r.stderr).toBe('')
    expect(r.status).toBe(0)
    expect(read().hooks.Stop).toEqual([group(entry())])
    expect(read().statusLine.command).toBe(`bash "${join(ROOT, 'hooks', 'status-line.sh')}"`)
  })
})
