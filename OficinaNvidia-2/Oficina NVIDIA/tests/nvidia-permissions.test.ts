/** server/nvidia/permissions.js: what a robot may do without asking. */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPermissions } from '../server/nvidia/permissions.js'

let base: string, cwd: string
beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'nvp-')))
  cwd = join(base, 'tienda')
  mkdirSync(join(cwd, 'src'), { recursive: true })
  writeFileSync(join(cwd, 'src/a.js'), '')
  writeFileSync(join(base, 'fuera.txt'), '')
})
afterEach(() => rmSync(base, { recursive: true, force: true }))

const verdict = (mode: string, tool: string, input: object, extra: object = {}) => createPermissions({ cwd, mode, ...extra }).check(tool, input).verdict

describe('reading', () => {
  it.each(['default', 'acceptEdits', 'plan'])('is free inside the project (%s)', mode => {
    expect(verdict(mode, 'Read', { file_path: 'src/a.js' })).toBe('allow')
    expect(verdict(mode, 'Read', { file_path: join(cwd, 'src/a.js') })).toBe('allow')
    expect(verdict(mode, 'Grep', { pattern: 'x' })).toBe('allow')
    expect(verdict(mode, 'Glob', { pattern: '**', path: 'src' })).toBe('allow')
  })

  it('asks outside it, however the path gets there', () => {
    symlinkSync(join(base, 'fuera.txt'), join(cwd, 'enlace.txt'))
    symlinkSync(base, join(cwd, 'carpeta'))
    symlinkSync(join(base, 'no-existe'), join(cwd, 'roto'))
    for (const file_path of ['../fuera.txt', join(base, 'fuera.txt'), '/etc/passwd', '~/x', 'enlace.txt', 'carpeta/fuera.txt', 'roto', `${cwd}-otra/x`]) {
      expect([file_path, verdict('acceptEdits', 'Read', { file_path })]).toEqual([file_path, 'ask'])
    }
    expect(verdict('default', 'Grep', { pattern: 'x', path: '..' })).toBe('ask')
  })

  it.each(['.env', '.env.production', 'conf/id_rsa', 'cert.pem', '.npmrc', '.ssh/config', 'credentials.json', '.ENV'])('asks for %s, which may hold passwords', file_path => {
    expect(verdict('default', 'Read', { file_path })).toBe('ask')
  })
  it('an example of settings is no secret', () => {
    expect(verdict('default', 'Read', { file_path: '.env.example' })).toBe('allow')
  })

  it('on Windows, does not touch the network to look at a path, nor falls for its other names of a file', () => {
    const win = (file_path: string) => verdict('default', 'Read', { file_path }, { platform: 'win32' })
    for (const p of ['\\\\evil\\share\\x', '//evil/share/x', '\\\\?\\C:\\x', '.env::$DATA', '.env.', '.env ']) expect([p, win(p)]).toEqual([p, 'ask'])
  })

  it('never the file of the key, not even asking', () => {
    const key = join(base, 'clave')
    writeFileSync(key, 'x')
    symlinkSync(key, join(cwd, 'inocente'))
    for (const file_path of [key, 'inocente', '../clave']) {
      for (const tool of ['Read', 'Write', 'Edit']) expect(verdict('acceptEdits', tool, { file_path }, { forbidden: [key] })).toBe('deny')
    }
  })
})

describe('writing', () => {
  it('asks, or not when edits are accepted, but only inside the project', () => {
    for (const tool of ['Write', 'Edit']) {
      expect(verdict('default', tool, { file_path: 'src/a.js' })).toBe('ask')
      expect(verdict('acceptEdits', tool, { file_path: 'src/nuevo/b.js' })).toBe('allow')
      expect(verdict('acceptEdits', tool, { file_path: '../fuera.txt' })).toBe('ask')
      expect(verdict('acceptEdits', tool, { file_path: join(homedir(), '.bashrc') })).toBe('ask')
    }
  })
  it.each(['.git/hooks/pre-commit', '.vscode/tasks.json', '.husky/pre-commit', '.env', '.claude/settings.json', '.GIT/config'])('always asks for %s: it can run commands later, or holds secrets', file_path => {
    expect(verdict('acceptEdits', 'Write', { file_path })).toBe('ask')
  })
  it('is not possible while planning', () => {
    for (const tool of ['Write', 'Edit', 'Bash', 'PowerShell']) expect(verdict('plan', tool, { file_path: 'src/a.js', command: 'ls' })).toBe('deny')
  })
})

describe('commands, questions and the rest', () => {
  it('a command always asks', () => {
    expect(verdict('default', 'Bash', { command: 'ls' })).toBe('ask')
    expect(verdict('acceptEdits', 'PowerShell', { command: 'ls' })).toBe('ask')
  })
  it('a question and a plan go to the user; a helper is free, for what it does is asked on its own', () => {
    expect(verdict('default', 'AskUserQuestion', {})).toBe('ask')
    expect(verdict('plan', 'ExitPlanMode', {})).toBe('ask')
    expect(verdict('default', 'Agent', {})).toBe('allow')
  })
  it('a tool nobody knows asks, and never passes', () => {
    expect(verdict('acceptEdits', 'Otra', {})).toBe('ask')
  })
  it('a mode nobody knows is the one that asks', () => {
    expect(verdict('bypassPermissions', 'Write', { file_path: 'src/a.js' })).toBe('ask')
  })
})

describe('"always allow"', () => {
  it('remembers that very command, and no other', () => {
    const p = createPermissions({ cwd, mode: 'default' })
    p.remember(p.check('Bash', { command: 'npm test' }).suggestions)
    expect(p.check('Bash', { command: 'npm test' }).verdict).toBe('allow')
    expect(p.check('Bash', { command: 'npm test; rm -rf .' }).verdict).toBe('ask')
    expect(p.check('PowerShell', { command: 'npm test' }).verdict).toBe('ask')
  })
  it('of an edit accepts the edits of this session', () => {
    const p = createPermissions({ cwd, mode: 'default' })
    p.remember(p.check('Write', { file_path: 'src/a.js' }).suggestions)
    expect(p.mode).toBe('acceptEdits')
  })
  it('of a file outside opens its folder to reading only', () => {
    const p = createPermissions({ cwd, mode: 'default' })
    p.remember(p.check('Read', { file_path: '../fuera.txt' }).suggestions)
    expect(p.check('Read', { file_path: join(base, 'otro.txt') }).verdict).toBe('allow')
    expect(p.check('Read', { file_path: join(base, '.env') }).verdict).toBe('ask')
    expect(p.check('Write', { file_path: join(base, 'otro.txt') }).verdict).toBe('ask')
  })
  it('is not offered for secrets, nor for a command too long to be read whole', () => {
    const p = createPermissions({ cwd, mode: 'default' })
    expect(p.check('Read', { file_path: '.env' }).suggestions).toEqual([])
    expect(p.check('Write', { file_path: '.git/config' }).suggestions).toEqual([])
    expect(p.check('Bash', { command: 'x'.repeat(2000) }).suggestions).toEqual([])
  })
})
