/** server/office-sessions/prefs.js: what the office remembers about its own sessions between runs. */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPrefs } from '../server/office-sessions/prefs.js'

let dir: string
let file: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'office-prefs-'))
  file = join(dir, 'office-sessions.json')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))
const open = (platform = 'linux') => createPrefs({ file, platform: platform as NodeJS.Platform })

it('starts empty and remembers what it is told', () => {
  const prefs = open()
  expect(prefs.recentFolders()).toEqual([])
  prefs.used('/a')
  prefs.used('/b')
  prefs.used('/a')
  prefs.trust('/a')
  prefs.setModels([{ value: 'sonnet' }])
  prefs.opened({ sessionId: 's1', cwd: '/a', mode: 'edits', model: 'sonnet' })
  const again = open()
  expect(again.recentFolders()).toEqual(['/a', '/b'])
  expect(again.isTrusted('/a')).toBe(true)
  expect(again.models()).toEqual([{ value: 'sonnet' }])
  expect(again.open()).toEqual([{ sessionId: 's1', cwd: '/a', mode: 'edits', model: 'sonnet' }])
  again.closed('s1')
  expect(open().open()).toEqual([])
})

it('keeps twelve folders', () => {
  const prefs = open()
  for (let i = 0; i < 15; i++) prefs.used(`/f${i}`)
  expect(prefs.recentFolders()).toHaveLength(12)
  expect(prefs.recentFolders()[0]).toBe('/f14')
})

it('trusts that folder only: not the ones above, below or beside it', () => {
  const prefs = open()
  prefs.trust('/home/me/app')
  for (const other of ['/home/me', '/home/me/app/sub', '/home/me/app2', '/home/me/APP']) expect(prefs.isTrusted(other), other).toBe(false)
})

it('on Windows a folder is the same however its letters are typed', () => {
  const prefs = open('win32')
  prefs.trust('C:\\Users\\José\\App')
  prefs.used('C:\\Users\\José\\App')
  prefs.used('c:\\users\\josé\\app')
  expect(prefs.isTrusted('c:\\users\\JOSÉ\\app')).toBe(true)
  expect(prefs.recentFolders()).toEqual(['c:\\users\\josé\\app'])
})

it('writes nothing when nothing changed', () => {
  const prefs = open()
  const session = { sessionId: 's1', cwd: '/a', mode: 'ask' }
  prefs.opened({ ...session, state: 'starting' })
  writeFileSync(file, 'x')
  prefs.opened({ ...session, state: 'running' })
  expect(readFileSync(file, 'utf8')).toBe('x')
})

describe('a damaged file', () => {
  beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}) })
  afterEach(() => vi.restoreAllMocks())

  it.each(['{ "recentFolders": [', '[]', 'null'])('%s: starts empty and keeps the damaged one beside it', text => {
    writeFileSync(file, text)
    const prefs = open()
    expect(prefs.recentFolders()).toEqual([])
    prefs.used('/a')
    expect(readFileSync(`${file}.corrupt`, 'utf8')).toBe(text)
    expect(open().recentFolders()).toEqual(['/a'])
  })

  it('drops the entries that make no sense', () => {
    writeFileSync(file, JSON.stringify({ recentFolders: ['/a', 3], trustedFolders: 'no', open: [{ sessionId: 's' }, null, { sessionId: 's2', cwd: '/b', mode: 'ask' }], models: {} }))
    const prefs = open()
    expect(prefs.recentFolders()).toEqual(['/a'])
    expect(prefs.open()).toEqual([{ sessionId: 's2', cwd: '/b', mode: 'ask' }])
    expect(prefs.models()).toEqual([])
    expect(existsSync(`${file}.corrupt`)).toBe(false)
  })
})
