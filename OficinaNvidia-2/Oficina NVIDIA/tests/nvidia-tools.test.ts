/** server/nvidia/tools.js: what the robots work with, on real files and real commands. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createTools, toolsFor } from '../server/nvidia/tools.js'

type Json = Record<string, any>
let cwd: string
let tools: ReturnType<typeof createTools>
beforeEach(() => {
  cwd = realpathSync(mkdtempSync(join(tmpdir(), 'nvt-')))
  tools = createTools({ cwd, env: { PATH: process.env.PATH, NVIDIA_API_KEY: 'x', AGENT_OFFICE_HOME: 'y', MIO: 'z' } })
})
afterEach(() => rmSync(cwd, { recursive: true, force: true }))

const run = (name: string, input: Json, signal?: AbortSignal) => tools.run(name, input, { signal })
const put = (name: string, text: string | Buffer) => { mkdirSync(join(cwd, name, '..'), { recursive: true }); writeFileSync(join(cwd, name), text) }
const get = (name: string) => readFileSync(join(cwd, name), 'utf8')
const shell = process.platform === 'win32' ? 'PowerShell' : 'Bash'

describe('Read', () => {
  it('numbers the lines, and reads a part', async () => {
    put('a.txt', 'uno\r\ndos\r\ntres\r\n')
    expect((await run('Read', { file_path: 'a.txt' })).content).toBe('1\tuno\n2\tdos\n3\ttres')
    expect((await run('Read', { file_path: 'a.txt', offset: 2, limit: 1 })).content).toMatch(/^2\tdos\n/)
  })
  it('says when a file is empty, missing, a folder or not text', async () => {
    put('vacio', '')
    put('foto.png', Buffer.from([137, 80, 78, 71, 0, 1, 2]))
    mkdirSync(join(cwd, 'dir'))
    expect(await run('Read', { file_path: 'vacio' })).toMatchObject({ isError: false, content: expect.stringMatching(/empty/) })
    for (const file_path of ['nada', 'foto.png', 'dir']) expect((await run('Read', { file_path })).isError).toBe(true)
  })
  it('cuts what is too long and says so', async () => {
    put('largo.txt', Array.from({ length: 5000 }, (_, i) => `linea ${i}`).join('\n'))
    const { content } = await run('Read', { file_path: 'largo.txt' })
    expect(content.length).toBeLessThan(60_000)
    expect(content).toMatch(/offset/)
  })
  it('reads the UTF-16 that PowerShell writes', async () => {
    put('ps.txt', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('añadido', 'utf16le')]))
    expect((await run('Read', { file_path: 'ps.txt' })).content).toBe('1\tañadido')
  })
})

describe('Write and Edit', () => {
  it('writes a new file, folders included', async () => {
    expect((await run('Write', { file_path: 'x/y/z.txt', content: 'hola' })).isError).toBe(false)
    expect(get('x/y/z.txt')).toBe('hola')
  })
  it('does not write over a file it has not read, nor one that changed since', async () => {
    put('a.txt', 'importante')
    expect(await run('Write', { file_path: 'a.txt', content: 'x' })).toMatchObject({ isError: true, content: expect.stringMatching(/Read/) })
    expect(get('a.txt')).toBe('importante')
    await run('Read', { file_path: 'a.txt' })
    await new Promise(r => setTimeout(r, 20))
    put('a.txt', 'cambiado por ti')
    expect((await run('Write', { file_path: 'a.txt', content: 'x' })).isError).toBe(true)
    await run('Read', { file_path: 'a.txt' })
    expect((await run('Write', { file_path: 'a.txt', content: 'x' })).isError).toBe(false)
    expect((await run('Write', { file_path: 'a.txt', content: 'y' })).isError).toBe(false)
  })
  it('replaces one exact text, dollars included', async () => {
    put('a.js', 'const a = 1\nconst b = 1\n')
    expect((await run('Edit', { file_path: 'a.js', old_string: 'const a = 1', new_string: "const a = '$&$1'" })).isError).toBe(false)
    expect(get('a.js')).toBe("const a = '$&$1'\nconst b = 1\n")
  })
  it('refuses a text that is not there, that is there twice, or that changes nothing', async () => {
    put('a.js', 'x x')
    for (const [old_string, new_string] of [['z', 'y'], ['x', 'y'], ['x', 'x'], ['', 'y']]) {
      expect((await run('Edit', { file_path: 'a.js', old_string, new_string })).isError).toBe(true)
    }
    expect(get('a.js')).toBe('x x')
    await run('Edit', { file_path: 'a.js', old_string: 'x', new_string: 'y', replace_all: true })
    expect(get('a.js')).toBe('y y')
  })
  it('keeps the line endings of Windows and the mark at the start', async () => {
    put('w.txt', '\ufeffuno\r\ndos\r\ntres\r\n')
    expect((await run('Edit', { file_path: 'w.txt', old_string: 'uno\ndos', new_string: 'UNO\nDOS' })).isError).toBe(false)
    expect(get('w.txt')).toBe('\ufeffUNO\r\nDOS\r\ntres\r\n')
  })
})

describe('Glob and Grep', () => {
  beforeEach(() => {
    put('src/a.ts', 'const precio = 1\nexport default precio\n')
    put('src/ui/b.tsx', 'Precio\n')
    put('README.md', 'el precio\n')
    put('.env', 'precio=secreto\n')
    put('node_modules/x/i.js', 'precio\n')
    put('.git/config', 'precio\n')
    put('foto.bin', Buffer.from('precio\0'))
  })
  const lines = (r: Json) => r.content.split('\n').filter(Boolean).sort()

  it('finds files by name, and leaves the dependencies out', async () => {
    expect(lines(await run('Glob', { pattern: '**/*.{ts,tsx}' }))).toEqual(['src/a.ts', 'src/ui/b.tsx'])
    expect(lines(await run('Glob', { pattern: '*.md' }))).toEqual(['README.md'])
    expect(lines(await run('Glob', { pattern: 'src/*' }))).toEqual(['src/a.ts'])
    expect(lines(await run('Glob', { pattern: '*.tsx', path: 'src/ui' }))).toEqual(['src/ui/b.tsx'])
    expect((await run('Glob', { pattern: '*.zig' })).content).toMatch(/No files/)
  })
  it('finds text, never in what may hold passwords', async () => {
    expect(lines(await run('Grep', { pattern: 'precio' }))).toEqual(['README.md', 'src/a.ts'])
    expect(lines(await run('Grep', { pattern: 'PRECIO', case_insensitive: true, glob: '*.tsx' }))).toEqual(['src/ui/b.tsx'])
    expect((await run('Grep', { pattern: 'export', output_mode: 'content', context: 1 })).content).toBe('src/a.ts-1-const precio = 1\nsrc/a.ts:2:export default precio')
    expect(lines(await run('Grep', { pattern: 'precio', path: 'README.md' }))).toEqual(['README.md'])
  })
  it('a wrong expression is explained', async () => {
    expect(await run('Grep', { pattern: '(' })).toMatchObject({ isError: true })
  })
  it('an expression that never ends is stopped, and the office goes on meanwhile', async () => {
    put('malo.txt', `${'a'.repeat(40)}!`)
    let beats = 0
    const heart = setInterval(() => { beats++ }, 20)
    const slow = createTools({ cwd, searchMs: 400 })
    expect((await slow.run('Grep', { pattern: '^(a+)+$' })).isError).toBe(true)
    clearInterval(heart)
    expect(beats).toBeGreaterThan(5)
  })
  it('does not follow a link out of the folder', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'nvo-'))
    writeFileSync(join(outside, 'x.md'), 'precio')
    symlinkSync(outside, join(cwd, 'enlace'))
    expect(lines(await run('Glob', { pattern: '**/*.md' }))).toEqual(['README.md'])
    rmSync(outside, { recursive: true })
  })
})

describe('commands', () => {
  it('runs in the project and gives what it says', async () => {
    expect(await run(shell, { command: 'echo hola' })).toMatchObject({ isError: false, content: 'hola', response: { stdout: 'hola' } })
    expect((await run(shell, { command: 'node -e "console.log(process.cwd())"' })).content).toBe(cwd)
  })
  it('a failure tells its code and what went to the error output', async () => {
    const r = await run(shell, { command: 'node -e "console.error(\'ay\'); process.exit(3)"' })
    expect(r.isError).toBe(true)
    expect(r.content).toBe('Exit code 3\nay')
  })
  it('does not see the key nor the office', async () => {
    const { content } = await run(shell, { command: 'node -e "console.log(Object.keys(process.env).join())"' })
    expect(content).toContain('MIO')
    expect(content).not.toMatch(/NVIDIA_API_KEY|AGENT_OFFICE/)
  })
  it.runIf(process.platform !== 'win32')('when time is up, or it is stopped, its children go too', async () => {
    const late = (name: string) => `(sleep 1; touch ${name}) & wait`
    expect((await run('Bash', { command: late('tarde'), timeout: 100 })).content).toMatch(/stopped after/)
    const stop = new AbortController()
    setTimeout(() => stop.abort(), 100)
    expect((await run('Bash', { command: late('tarde2') }, stop.signal)).isError).toBe(true)
    await new Promise(r => setTimeout(r, 1200))
    expect(existsSync(join(cwd, 'tarde')) || existsSync(join(cwd, 'tarde2'))).toBe(false)
  })
  it.runIf(process.platform !== 'win32')('does not wait for ever on what it leaves running', async () => {
    const began = Date.now()
    await run('Bash', { command: 'sleep 5 & echo listo' })
    expect(Date.now() - began).toBeLessThan(2000)
  })
  it('keeps the start and the end of a very long output', async () => {
    const { content } = await run(shell, { command: 'node -e "for(let i=0;i<60000;i++)console.log(i)"' })
    expect(content.length).toBeLessThan(35_000)
    expect(content.startsWith('0\n1\n')).toBe(true)
    expect(content.endsWith('59999')).toBe(true)
  })
})

it('a call with something missing or of another kind is explained, not a crash', async () => {
  for (const [name, input] of [['Read', {}], ['Write', { file_path: 'a' }], ['Edit', { file_path: 3 }], [shell, {}], ['Inventada', {}]] as [string, Json][]) {
    expect(await run(name, input)).toMatchObject({ isError: true, content: expect.any(String) })
  }
})

describe('toolsFor', () => {
  const names = (o: Json) => toolsFor(o).map((t: Json) => t.function.name)
  it('gives each one what it can use', () => {
    expect(names({ mode: 'default', platform: 'linux' })).toEqual(['Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash', 'AskUserQuestion', 'Agent'])
    expect(names({ mode: 'default', platform: 'win32' })).toContain('PowerShell')
    expect(names({ mode: 'plan', platform: 'linux' })).toEqual(['Read', 'Glob', 'Grep', 'AskUserQuestion', 'Agent', 'ExitPlanMode'])
    expect(names({ mode: 'default', platform: 'linux', helper: true })).toEqual(['Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash'])
  })
})
