/** server/nvidia/key.js, models.js and routes.js: the key of the user, and what can be hired with it. */
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createKeyStore } from '../server/nvidia/key.js'
import { createModels } from '../server/nvidia/models.js'
import { mountNvidia } from '../server/nvidia/routes.js'
import { fail, say, startMockNvidia } from './mock-nvidia.mjs'

type Json = Record<string, any>
const KEY = 'nvapi-0123456789_abcdefghij-KLMNOP'
let home: string, file: string
beforeEach(() => { home = mkdtempSync(join(tmpdir(), 'nvk-')); file = join(home, 'nvidia.key') })
afterEach(() => rmSync(home, { recursive: true, force: true }))

describe('the key', () => {
  it('is kept between runs, for its owner only, and can be forgotten', () => {
    createKeyStore({ file }).set(KEY)
    expect(createKeyStore({ file }).get()).toBe(KEY)
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o77).toBe(0)
    const store = createKeyStore({ file })
    store.forget()
    expect(store.get()).toBeNull()
    expect(existsSync(file)).toBe(false)
  })
  it.each(['', 'hola', `${KEY}\nX-Otra: 1`, 'clave con espacios dentro aaaaaaaaaaaa', 'ñ'.repeat(40)])('%j is not a key', text => {
    expect(createKeyStore({ file }).clean(text)).toBeNull()
  })
  it('takes it with what gets copied around it', () => {
    expect(createKeyStore({ file }).clean(`  "${KEY}" \n`)).toBe(KEY)
    expect(createKeyStore({ file }).clean(`NVIDIA_API_KEY=${KEY}`)).toBe(KEY)
  })
  it('a damaged file is as if there were none', () => {
    writeFileSync(file, 'a\nb')
    expect(createKeyStore({ file }).get()).toBeNull()
  })
})

describe('the models', () => {
  it('are those that can use tools, each with its family, and one of them first', () => {
    const list = createModels().list()
    expect(list.length).toBeGreaterThan(8)
    expect(new Set(list.map(m => m.value)).size).toBe(list.length)
    for (const m of list) expect(m).toEqual({ value: expect.stringMatching(/^[\w.-]+\/[\w.-]+$/), displayName: expect.any(String), family: expect.any(String), about: expect.any(String), context: expect.any(Number) })
    expect(createModels().first()).toBe(list[0].value)
  })
  it('knows the size of each, and is careful with one it does not know', () => {
    const models = createModels()
    expect(models.info('moonshotai/kimi-k3.1-pro')).toMatchObject({ context: 1048576, output: 65536 })
    expect(models.info('nadie/nuevo')).toMatchObject({ id: 'nadie/nuevo', context: 32768 })
  })
  it('adds what the API says it has with tools, and nothing else of it', () => {
    const models = createModels()
    const before = models.list().length
    models.learn([{ id: 'nuevo/uno-9b', supports_tools: true, context_window: 99000 }, { id: 'nuevo/sin' }, { id: 'z-ai/glm-5.3-flash', supports_tools: true }, { id: '--raro', supports_tools: true }])
    expect(models.list().slice(before)).toEqual([expect.objectContaining({ value: 'nuevo/uno-9b', family: 'other' })])
    expect(models.info('nuevo/uno-9b').context).toBe(99000)
  })
  it('one that NVIDIA took away is no longer offered', () => {
    const models = createModels()
    const gone = models.first()
    models.gone(gone)
    expect(models.list().some(m => m.value === gone)).toBe(false)
    expect(models.first()).not.toBe(gone)
    expect(models.pick(undefined, gone)).toBe(models.first())
    expect(models.pick('nadie/nuevo')).toBe('nadie/nuevo')
  })
})

describe('the routes', () => {
  let api: Awaited<ReturnType<typeof startMockNvidia>>
  let server: http.Server
  let url: string
  async function open(reply: (body: Json) => any, models: Json[] = []) {
    api = await startMockNvidia(reply, { models })
    const app = express()
    app.use(express.json())
    const requireUi = (req: any, res: any, next: any) => req.headers.authorization === 'Bearer ui' ? next() : res.status(401).end()
    mountNvidia(app, { requireUi, keys: createKeyStore({ file }), models: createModels(), baseUrl: api.url, checkMs: 150 })
    server = app.listen(0, '127.0.0.1')
    await new Promise(r => server.once('listening', r))
    url = `http://127.0.0.1:${(server.address() as any).port}/office/nvidia`
  }
  afterEach(async () => { await api.close(); await new Promise(r => server.close(r)) })
  const ask = async (method: string, path = '', body?: Json, auth = 'Bearer ui') => {
    const res = await fetch(url + path, { method, headers: { authorization: auth, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
    const text = await res.text()
    return { status: res.status, text, json: text ? JSON.parse(text) : null }
  }

  it('only for the page of the office', async () => {
    await open(() => say('ok'))
    for (const [m, p] of [['GET', ''], ['POST', '/key'], ['DELETE', '/key']]) expect((await ask(m, p, undefined, 'Bearer x')).status).toBe(401)
  })
  it('tries the key before keeping it, and never gives it back', async () => {
    await open(() => say('ok'), [{ id: 'nuevo/x', supports_tools: true }])
    expect((await ask('GET')).json).toMatchObject({ hasKey: false })
    const saved = await ask('POST', '/key', { key: ` ${KEY} ` })
    expect(saved.status).toBe(200)
    expect(saved.json).toMatchObject({ hasKey: true })
    expect(saved.json.models.some((m: Json) => m.value === 'nuevo/x')).toBe(true)
    expect(readFileSync(file, 'utf8').trim()).toBe(KEY)
    expect(api.chats()[0].headers.authorization).toBe(`Bearer ${KEY}`)
    expect(api.chats()[0].body.max_tokens).toBeLessThan(20)
    expect(saved.text + (await ask('GET')).text).not.toContain(KEY)
    expect((await ask('DELETE', '/key')).json).toMatchObject({ hasKey: false })
    expect(existsSync(file)).toBe(false)
  })
  it.each([[401, 400, 'key-refused'], [403, 400, 'key-refused']])('a key that NVIDIA refuses (%i) is not kept', async (from, status, error) => {
    await open(() => fail(from))
    expect(await ask('POST', '/key', { key: KEY })).toMatchObject({ status, json: { error } })
    expect(existsSync(file)).toBe(false)
  })
  it.each([429, 503, 410])('a busy server (%i) says nothing against the key', async status => {
    await open(() => fail(status))
    expect((await ask('POST', '/key', { key: KEY })).status).toBe(200)
  })
  it('without a network it is not kept, and that is what it says', async () => {
    await open(() => say('ok'))
    await api.close()
    expect(await ask('POST', '/key', { key: KEY })).toMatchObject({ status: 502, json: { error: 'no-network' } })
    expect(existsSync(file)).toBe(false)
  })
  it('the models that do not answer go last, marked, and those this account lacks are not offered', async () => {
    const [mute, missing, refused, good] = createModels().list().map(m => m.value)
    await open(({ model }) => model === mute ? new Promise(() => {}) : model === missing ? fail(404) : model === refused ? fail(403) : say('ok'))
    const { json } = await ask('POST', '/key', { key: KEY })
    expect(json).toMatchObject({ hasKey: true, firstModel: good })
    expect(json.models.some((m: Json) => m.value === missing)).toBe(false)
    expect(json.models.filter((m: Json) => m.quiet).map((m: Json) => m.value)).toEqual([mute, refused])
    expect(json.models.slice(-2).map((m: Json) => m.value)).toEqual([mute, refused])
  })
  it('what is not a key is told at once', async () => {
    await open(() => say('ok'))
    for (const key of ['hola', 5, undefined]) expect(await ask('POST', '/key', { key })).toMatchObject({ status: 400, json: { error: 'bad-key' } })
    expect(api.requests).toHaveLength(0)
  })
})
