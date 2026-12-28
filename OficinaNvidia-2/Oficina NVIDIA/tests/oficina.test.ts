/** scripts/oficina.mjs — what a double click on Oficina-NVIDIA.cmd does before the office opens. */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { main } from '../scripts/oficina.mjs'

let root: string
let home: string
let done: string[]
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'oficina-'))
  home = mkdtempSync(join(tmpdir(), 'oficina-home-'))
  done = []
  for (const [name, text] of Object.entries({ 'package-lock.json': '{}', 'src/a.ts': 'a', 'index.html': '<html>' })) write(name, text)
})
afterEach(() => { for (const dir of [root, home]) rmSync(dir, { recursive: true, force: true }) })
const write = (name: string, text: string) => { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), text) }

let failing: string | null = null
const printed: string[] = []
const open = (argv: string[] = []) => {
  done = []
  printed.length = 0
  return main(argv, {
    root, env: { AGENT_OFFICE_HOME: home },
    out: { write: (text: string) => { printed.push(text); return true } },
    run: (what: string) => {
      done.push(what)
      if (failing === what) return false
      if (what === 'install') write('node_modules/x', '')
      if (what === 'build') write('dist/index.html', '')
      return true
    },
    loadCli: async () => ({ main: async (args: string[]) => { done.push(args.join(' ')); return 0 } }),
  })
}
beforeEach(() => { failing = null })

describe('opening the office', () => {
  it('the first time it installs, builds and starts, and touches nothing of Claude Code; then only starts', async () => {
    expect(await open()).toBe(0)
    expect(done).toEqual(['install', 'build', 'start'])
    expect(await open(['--no-open'])).toBe(0)
    expect(done).toEqual(['start --no-open'])
  })

  it('after an update it prepares again what changed, and nothing else', async () => {
    await open()
    write('src/a.ts', 'b')
    await open()
    expect(done).toEqual(['build', 'start'])
    write('package-lock.json', '{"new":1}')
    await open()
    expect(done).toEqual(['install', 'build', 'start'])
  })

  it('what fails is said, stops there, and is tried again the next time', async () => {
    failing = 'build'
    expect(await open()).toBe(1)
    expect(done).toEqual(['install', 'build'])
    expect(printed.join('')).toMatch(/no se ha podido/i)
    failing = null
    await open()
    expect(done).toEqual(['build', 'start'])
  })
})

describe('Oficina-NVIDIA.cmd', () => {
  it('runs from its own folder, and says where to get Node when it is missing', () => {
    const cmd = readFileSync(new URL('../Oficina-NVIDIA.cmd', import.meta.url), 'latin1')
    expect(cmd).toContain('cd /d "%~dp0"')
    expect(cmd).toContain('node scripts\\oficina.mjs %*')
    expect(cmd).toContain('https://nodejs.org')
    // cmd.exe reads its files in the console's code page: anything else comes out garbled
    expect(cmd).toMatch(/^[\x00-\x7f]*$/)
    // It loses its labels in a file with bare line feeds
    expect(cmd.replaceAll('\r\n', '')).not.toContain('\n')
  })
})
