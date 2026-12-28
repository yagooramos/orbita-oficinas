/**
 * hooks/install-hooks.sh --status-line-only: the office status line (payroll /
 * electricity / memory) in settings.json, chaining the one that was there, and
 * --uninstall to put it back. The hooks are in claude-hooks.test.ts. Runs the
 * real script with HOME and AGENT_OFFICE_HOME in temp dirs; a CLAUDE_CONFIG_DIR
 * of the developer's is dropped, so it can never reach their real config.
 */

import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const INSTALLER = fileURLToPath(new URL('../hooks/install-hooks.sh', import.meta.url))
const STATUS_SCRIPT = fileURLToPath(new URL('../hooks/status-line.sh', import.meta.url))
const MAIN = { type: 'command', command: `bash "${STATUS_SCRIPT}"`, padding: 0 }
const SUBAGENT = { type: 'command', command: `bash "${STATUS_SCRIPT}" --subagents` }
/** Hooks of the user and of the office: this script leaves both alone */
const HOOKS = { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo foreign' }] }], Stop: [{ hooks: [{ type: 'command', command: 'node', args: ['/x/hooks/office-hook.mjs'] }] }] }

const homes: string[] = []
afterEach(() => {
  while (homes.length) rmSync(homes.pop()!, { recursive: true, force: true })
})
function freshHome() {
  const home = mkdtempSync(join(tmpdir(), 'agent-office-home-'))
  homes.push(home)
  return home
}

/** { status, stdout, stderr, out (both) } of a run, --status-line-only unless told otherwise */
function run(home: string, args: string[] = [], extra: Record<string, string> = {}) {
  const { CLAUDE_CONFIG_DIR: _ignored, ...env } = process.env
  const res = spawnSync('bash', [INSTALLER, '--status-line-only', ...args], { encoding: 'utf8', env: { ...env, HOME: home, AGENT_OFFICE_HOME: join(home, '.oficina-nvidia'), ...extra } })
  return { status: res.status, stdout: res.stdout, stderr: res.stderr, out: res.stdout + res.stderr }
}
const settingsPath = (home: string) => join(home, '.claude', 'settings.json')
const readText = (home: string) => readFileSync(settingsPath(home), 'utf8')
const readSettings = (home: string) => JSON.parse(readText(home))
const prevFile = (home: string, name: string) => join(home, '.oficina-nvidia', name)
const backups = (home: string) => readdirSync(join(home, '.claude')).filter(f => f.startsWith('settings.json.backup.')).sort()
/** Settings written the way the installer does, so a put-back file can be compared byte for byte */
function writeSettings(home: string, settings: unknown) {
  mkdirSync(join(home, '.claude'), { recursive: true })
  const text = typeof settings === 'string' ? settings : JSON.stringify(settings, null, 2) + '\n'
  writeFileSync(settingsPath(home), text)
  return text
}

describe('install', () => {
  it('registers statusLine (padding 0) and subagentStatusLine on a fresh HOME, after a backup; a second run changes nothing', () => {
    const home = freshHome()
    const first = run(home)
    expect(first.status).toBe(0)
    expect(first.out).toContain('[add]  statusLine')
    expect(first.out).toContain('[add]  subagentStatusLine')
    expect(readSettings(home)).toEqual({ statusLine: MAIN, subagentStatusLine: SUBAGENT })
    expect(backups(home)).toHaveLength(1)
    // Nothing was wrapped, so no previous command is saved
    expect(existsSync(prevFile(home, 'statusline-prev'))).toBe(false)

    const before = readText(home)
    const second = run(home)
    expect(readText(home)).toBe(before)
    expect(second.out).toContain('[skip] statusLine already registered')
    expect(second.out).toContain('[skip] subagentStatusLine already registered')
  })

  it('wraps a status line that was already there: saves its command for chaining, keeps its padding/refreshInterval and every hook', () => {
    const home = freshHome()
    const own = 'jq -c \'.tasks[] | {id, content: .label}\''
    writeSettings(home, { hooks: HOOKS, statusLine: { type: 'command', command: '~/.claude/statusline.sh', padding: 2, refreshInterval: 5 }, subagentStatusLine: { type: 'command', command: own } })
    const { out } = run(home)
    expect(readSettings(home)).toEqual({ hooks: HOOKS, statusLine: { ...MAIN, padding: 2, refreshInterval: 5 }, subagentStatusLine: SUBAGENT })
    expect(readFileSync(prevFile(home, 'statusline-prev'), 'utf8')).toBe('~/.claude/statusline.sh\n')
    expect(readFileSync(prevFile(home, 'subagent-statusline-prev'), 'utf8')).toBe(`${own}\n`)
    expect(out).toContain('[wrap] statusLine')
    expect(out).toContain('~/.claude/statusline.sh')
  })

  it('repoints the office status line from a checkout that moved, keeping its options and chained command', () => {
    const home = freshHome()
    mkdirSync(join(home, '.oficina-nvidia'), { recursive: true })
    writeFileSync(prevFile(home, 'statusline-prev'), '~/.claude/statusline.sh\n')
    writeSettings(home, {
      statusLine: { type: 'command', command: 'bash /old/checkout/hooks/status-line.sh', padding: 2, refreshInterval: 5 },
      subagentStatusLine: { type: 'command', command: 'bash "/old/checkout/hooks/status-line.sh" --subagents' },
    })
    const { out } = run(home)
    expect(readSettings(home)).toEqual({ statusLine: { ...MAIN, padding: 2, refreshInterval: 5 }, subagentStatusLine: SUBAGENT })
    expect(out).toContain('[update] statusLine (was /old/checkout/hooks/status-line.sh)')
    expect(out).not.toContain('[wrap]')
    // The chained command is still the user's own, not the stale office command
    expect(readFileSync(prevFile(home, 'statusline-prev'), 'utf8')).toBe('~/.claude/statusline.sh\n')
    expect(existsSync(prevFile(home, 'subagent-statusline-prev'))).toBe(false)
  })

  it('recognises the office status line by path, not by spelling: an unquoted command for this checkout is left alone', () => {
    const home = freshHome()
    writeSettings(home, { statusLine: { type: 'command', command: `bash ${STATUS_SCRIPT}`, padding: 0 } })
    expect(run(home).out).toContain('[skip] statusLine already registered')
    expect(readSettings(home).statusLine.command).toBe(`bash ${STATUS_SCRIPT}`)
  })

  it.each([
    ['bash ~/.claude/my-status-line.sh'],
    ['~/.claude/status-line.sh'],
    ['bash /home/me/bin/status-line.sh --compact'],
  ])('a status line of your own whose command only contains the name (%s) is chained, and put back on uninstall', (command) => {
    const home = freshHome()
    const before = writeSettings(home, { statusLine: { type: 'command', command, padding: 2 } })
    expect(run(home).out).toContain('[wrap] statusLine')
    expect(readFileSync(prevFile(home, 'statusline-prev'), 'utf8')).toBe(`${command}\n`)
    expect(run(home, ['--uninstall']).out).toContain(`[restore] statusLine: ${command}`)
    expect(readText(home)).toBe(before)
  })
})

describe('--uninstall', () => {
  it('after an install on a fresh HOME leaves {}', () => {
    const home = freshHome()
    run(home)
    const { out } = run(home, ['--uninstall'])
    expect(readText(home)).toBe('{}\n')
    expect(out).toContain('[remove] statusLine (was ')
    expect(out).toContain('Uninstall complete')
    expect(out).toMatch(/backup saved: .*settings\.json\.backup\./)
  })

  it('puts back a status line the install wrapped and keeps everything else, byte for byte', () => {
    const home = freshHome()
    const before = writeSettings(home, { model: 'opus', hooks: HOOKS, statusLine: { type: 'command', command: '~/.claude/statusline.sh', padding: 2, refreshInterval: 5 } })
    run(home)
    expect(run(home, ['--uninstall']).out).toContain('[restore] statusLine: ~/.claude/statusline.sh')
    expect(readText(home)).toBe(before)
    // The saved command is back in settings.json, so the file goes
    expect(existsSync(prevFile(home, 'statusline-prev'))).toBe(false)
  })

  it('leaves a file with nothing of ours alone, odd shapes included: no backup, exit 0', () => {
    for (const settings of [{ hooks: HOOKS, statusLine: { type: 'command', command: '~/.claude/my-status-line.sh' } }, { statusLine: 'not an object', subagentStatusLine: { type: 'command' } }, []]) {
      const home = freshHome()
      const before = writeSettings(home, settings)
      const r = run(home, ['--uninstall'])
      expect(r.status).toBe(0)
      expect(r.out).toMatch(/nothing to remove/i)
      expect(r.out).not.toMatch(/Traceback/)
      expect(readText(home)).toBe(before)
      expect(backups(home)).toEqual([])
    }
  })

  it('without a settings file says so and creates none', () => {
    const home = freshHome()
    const r = run(home, ['--uninstall'])
    expect(r).toMatchObject({ status: 0, out: expect.stringMatching(/nothing to remove/i) })
    expect(existsSync(join(home, '.claude'))).toBe(false)
  })
})

describe('the settings file', () => {
  it.each([['install', []], ['--uninstall', ['--uninstall']]])('%s refuses one that is not valid JSON, naming line and column, and leaves it byte for byte with no backup', (_label, args) => {
    const home = freshHome()
    const text = writeSettings(home, '{\n  "model": "opus",\n  "env": { "FOO": "1" }\n  "permissions": {}\n}\n')
    const res = run(home, args)
    expect(res.status).toBe(1)
    expect(res.stderr).toMatch(/is not valid JSON \(line 4, column 3: /)
    expect(res.stderr).toContain('Nothing was changed')
    expect(res.out).not.toMatch(/Traceback/)
    expect(readText(home)).toBe(text)
    expect(backups(home)).toEqual([])
  })

  it('is the one in $CLAUDE_CONFIG_DIR when that is set, and ~/.claude is never created', () => {
    const home = freshHome()
    const config = join(home, 'elsewhere')
    expect(run(home, [], { CLAUDE_CONFIG_DIR: config }).status).toBe(0)
    expect(JSON.parse(readFileSync(join(config, 'settings.json'), 'utf8')).statusLine).toEqual(MAIN)
    expect(existsSync(join(home, '.claude'))).toBe(false)
    expect(run(home, ['--uninstall'], { CLAUDE_CONFIG_DIR: config }).status).toBe(0)
    expect(readFileSync(join(config, 'settings.json'), 'utf8')).toBe('{}\n')
    // An empty one means ~/.claude, as for Claude Code
    run(home, [], { CLAUDE_CONFIG_DIR: '' })
    expect(readSettings(home).statusLine).toEqual(MAIN)
  })

  it('runs in the same second each keep their own backup, never overwriting one that is there', () => {
    const home = freshHome()
    const bin = join(home, 'bin')
    mkdirSync(bin)
    writeFileSync(join(bin, 'date'), '#!/bin/sh\necho 20261015_120000\n')
    chmodSync(join(bin, 'date'), 0o755)
    const clock = { PATH: `${bin}:${process.env.PATH}` }
    const original = writeSettings(home, { statusLine: { type: 'command', command: 'my-status' } })
    writeFileSync(join(home, '.claude', 'settings.json.backup.20261015_120000'), 'an older backup')
    expect(run(home, [], clock).status).toBe(0)
    expect(run(home, ['--uninstall'], clock).status).toBe(0)
    expect(backups(home)).toEqual(['', '.1', '.2'].map(n => `settings.json.backup.20261015_120000${n}`))
    expect(readFileSync(join(home, '.claude', backups(home)[0]), 'utf8')).toBe('an older backup')
    expect(readFileSync(join(home, '.claude', backups(home)[1]), 'utf8')).toBe(original)
  })
})

it('without --status-line-only it changes nothing and names the command for the hooks', () => {
  const home = freshHome()
  const res = spawnSync('bash', [INSTALLER], { encoding: 'utf8', env: { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: '' } })
  expect(res.status).toBe(1)
  expect(res.stderr).toContain('npm run install-hooks')
  expect(existsSync(join(home, '.claude'))).toBe(false)
})
