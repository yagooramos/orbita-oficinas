/** server/nvidia/history.js: the conversations kept on this computer. */
import { appendFileSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createHistory } from '../server/nvidia/history.js'

let home: string, dir: string, history: ReturnType<typeof createHistory>
beforeEach(() => { home = mkdtempSync(join(tmpdir(), 'nvm-')); dir = join(home, 'conversaciones'); history = createHistory({ dir }) })
afterEach(() => rmSync(home, { recursive: true, force: true }))
const user = (text: string, uuid = text) => ({ type: 'user', uuid, timestamp: '2026-01-01T00:00:00Z', message: { role: 'user', content: text } })

it('lists the latest first, titled with the first thing said', async () => {
  history.begin('a', { cwd: '/x', model: 'm' }); history.append('a', user('primera\nlínea')); history.append('a', user('otra'))
  history.begin('b', { cwd: '/y', model: 'm' }); history.append('b', user('segunda'))
  utimesSync(join(dir, 'a.jsonl'), 1, 1)
  expect(await history.listSessions({ limit: 10 })).toMatchObject([{ sessionId: 'b', summary: 'segunda', cwd: '/y' }, { sessionId: 'a', summary: 'primera', cwd: '/x', lastModified: 1000 }])
  expect(await history.listSessions({ limit: 1 })).toHaveLength(1)
})
it('a line cut in half by a power cut does not spoil the rest, nor what comes after', async () => {
  history.begin('a', { cwd: '/x', model: 'm' }); history.append('a', user('uno'))
  appendFileSync(join(dir, 'a.jsonl'), '{"type":"user","mess')
  const later = createHistory({ dir })
  later.append('a', user('dos'))
  expect((await later.getSessionMessages('a')).map((m: any) => m.uuid)).toEqual(['uno', 'dos'])
})
it('a file that is not one of ours, or an id that is a path, is nothing', async () => {
  history.begin('a', { cwd: '/x', model: 'm' })
  writeFileSync(join(dir, 'raro.jsonl'), 'hola')
  expect(await history.listSessions({ limit: 10 })).toEqual([])
  expect(await history.getSessionInfo('../../etc/passwd')).toBeUndefined()
  expect(await history.getSessionInfo('nadie')).toBeUndefined()
  expect(() => history.append('../x', user('x'))).toThrow()
})
it('a conversation taken up with another model says so', async () => {
  history.begin('a', { cwd: '/x', model: 'm' }); history.append('a', user('u')); history.begin('a', { cwd: '/x', model: 'n' })
  expect(await history.getSessionInfo('a')).toMatchObject({ model: 'n' })
})
it.runIf(process.platform !== 'win32')('only their owner can read them', () => {
  history.begin('a', { cwd: '/x', model: 'm' })
  expect(statSync(dir).mode & 0o77).toBe(0)
  expect(statSync(join(dir, readdirSync(dir)[0])).mode & 0o77).toBe(0)
})
