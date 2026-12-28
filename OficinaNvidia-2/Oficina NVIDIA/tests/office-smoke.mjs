/**
 * office-smoke - opens the office the way a person does (Oficina-NVIDIA.cmd on
 * Windows) and works in it from end to end: the real server and its engine,
 * and a stand-in for NVIDIA's API (tests/mock-nvidia.mjs). For the CI jobs,
 * Windows above all, but it runs anywhere:
 *
 *   node tests/office-smoke.mjs
 *
 * On Windows its PATH has Node and the system, and nothing else: no Git Bash,
 * no Python. It uses only Node's own modules, because the first thing it
 * tries is that the office installs itself. Exits 1 on failure.
 */

import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { call, fail, say, startMockNvidia } from './mock-nvidia.mjs'

const windows = process.platform === 'win32'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// Why: the first start runs npm ci, which on a cold Windows runner takes minutes
const OPEN_MS = 8 * 60_000
const STEP_MS = 60_000

const freePort = () => new Promise(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)) }) })
const sleep = ms => new Promise(done => setTimeout(done, ms))
const step = text => console.log(`· ${text}`)

const temp = realpathSync.native(mkdtempSync(join(tmpdir(), 'office-smoke-')))
const home = join(temp, 'José')
const folder = name => { const path = join(temp, 'Mis proyectos', name); mkdirSync(path, { recursive: true }); return path }
mkdirSync(home)

const KEY = 'nvapi-humo-0123456789abcdefghijklmnop'
const QUESTION = { question: '¿Color favorito?', header: 'Color', multiSelect: false, options: [{ label: 'rojo', description: 'cálido' }, { label: 'azul', description: 'frío' }] }
const shell = windows ? 'PowerShell' : 'Bash'

/** What the user typed last decides what the model asks for. */
const mock = await startMockNvidia(({ messages }, _n, req) => {
  if (req.headers.authorization !== `Bearer ${KEY}`) return fail(401)
  let from = messages.length - 1
  while (from > 0 && messages[from].role !== 'user') from--
  const typed = messages[from].content
  const ran = messages.length - 1 - from ? messages.slice(from + 1).filter(m => m.role === 'tool').length : 0
  const write = (path, content) => call([['Write', { file_path: path, content }]])
  if (typed.includes('informe')) return say('informe: todo bien')
  const steps = typed.includes('mi color favorito')
    ? [call([['AskUserQuestion', { questions: [QUESTION] }]]), call([['ExitPlanMode', { plan: 'Crear hola.txt' }]]), write('hola.txt', 'verde')]
    : typed.includes('escribe ') ? [write(/escribe (\S+)/.exec(typed)[1], 'verde')]
    : typed.includes('ejecuta') ? [call([[shell, { command: 'node -p "6*7"' }]])]
    : typed.includes('ayudante') ? [call([['Agent', { description: 'revisa', prompt: 'haz un informe' }]])] : []
  return steps[ran] ?? say(`hola: ${ran ? messages.at(-1).content : ''}`)
})
const port = await freePort()
const base = `http://127.0.0.1:${port}`

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(ANTHROPIC|CLAUDE|AGENT_OFFICE|OFICINA_|PATH$)/i.test(name)))
Object.assign(env, {
  PATH: windows ? [dirname(process.execPath), ...['', '\\Wbem', '\\WindowsPowerShell\\v1.0'].map(d => `${process.env.SystemRoot}\\System32${d}`)].join(';') : process.env.PATH,
  HOME: home, USERPROFILE: home,
  AGENT_OFFICE_HOME: join(home, '.oficina-nvidia'), AGENT_OFFICE_PORT: String(port),
  // As on a computer with no compiler, which is most of them
  MAKE: 'no-compiler', npm_config_msvs_version: 'none',
  OFICINA_NVIDIA_API_URL: mock.url, NO_PROXY: '127.0.0.1',
})

/** Open the office and connect as its page does. */
async function openOffice() {
  const [command, args] = windows ? ['cmd.exe', ['/d', '/c', 'Oficina-NVIDIA.cmd', '--no-open']] : [process.execPath, [join('scripts', 'oficina.mjs'), '--no-open']]
  const child = spawn(command, args, { cwd: ROOT, env, stdio: ['ignore', 'inherit', 'inherit'] })
  let ended = null
  child.once('exit', code => { ended = code ?? 'signal' })
  for (const from = Date.now(); !(await fetch(`${base}/health`).then(r => r.ok, () => false)); await sleep(500)) {
    assert.equal(ended, null, `the office closed before it opened (${ended})`)
    assert.ok(Date.now() - from < OPEN_MS, 'the office did not open in time')
  }

  const token = readFileSync(join(env.AGENT_OFFICE_HOME, 'auth-token'), 'utf8').trim()
  const events = []
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, ['agent-office', `agent-office.token.${token}`])
  socket.addEventListener('message', ({ data }) => events.push(JSON.parse(data)))
  const until = async (what, matches) => {
    for (const from = Date.now(); Date.now() - from < STEP_MS; await sleep(50)) {
      const i = events.findIndex(matches)
      if (i >= 0) return events.splice(i, 1)[0]
    }
    throw new Error(`waited in vain for: ${what}`)
  }
  const { uiToken } = await until('the first picture of the office', e => e.type === 'snapshot')
  assert.ok(uiToken, 'the page is not trusted')

  const ask = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { authorization: `Bearer ${uiToken}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
    const text = await res.text()
    return { code: res.status, ...(text ? JSON.parse(text) : {}) }
  }
  return {
    ask, until,
    launch: async options => { const { code, sessionId, error } = await ask('POST', '/office/sessions', options); assert.equal(code, 201, `not launched: ${error}`); return sessionId },
    request: async (sessionId, toolName) => (await until(`${toolName} to be asked`, e => e.type === 'permission_request' && e.permission.sessionId === sessionId && e.permission.toolName === toolName)).permission,
    answer: async (id, answer) => assert.equal((await ask('POST', `/permission/${id}`, answer)).code, 200),
    finished: sessionId => until('the turn to end', e => e.type === 'office_session' && e.session.sessionId === sessionId && e.session.state === 'idle'),
    close: async () => {
      socket.close()
      // Closing the window ends everything in it
      if (windows) spawnSync('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'])
      else child.kill('SIGINT')
      for (const from = Date.now(); ended === null; await sleep(100)) assert.ok(Date.now() - from < STEP_MS, 'the office did not close')
      assert.ok(!(await fetch(`${base}/health`).then(r => r.ok, () => false)), 'closed, but its server still runs')
    },
  }
}

let office
let failed = false
try {
  step('opens from nothing: installs, builds, starts')
  office = await openOffice()
  assert.match(await (await fetch(`${base}/`)).text(), /<div id="root">/)
  assert.ok(!existsSync(join(home, '.claude')), 'it touched the files of Claude Code')

  const shop = folder('tienda')
  step('nothing opens without a key; a wrong one is refused, the right one kept')
  assert.equal((await office.ask('POST', '/office/sessions', { cwd: shop, prompt: 'hola', trust: true })).error, 'no-key')
  assert.equal((await office.ask('POST', '/office/nvidia/key', { key: KEY.replace('humo', 'nada') })).error, 'key-refused')
  const saved = await office.ask('POST', '/office/nvidia/key', { key: KEY })
  assert.ok(saved.hasKey && saved.models.length && !JSON.stringify(saved).includes(KEY), 'the key was not saved, or came back')

  step('a new folder is not entered without asking')
  assert.equal((await office.ask('POST', '/office/sessions', { cwd: shop, prompt: 'hola' })).error, 'untrusted-folder')

  step('a question answered in your own words, a plan approved, a permission given')
  const first = await office.launch({ cwd: shop, prompt: 'mi color favorito', mode: 'plan', trust: true })
  const question = await office.request(first, 'AskUserQuestion')
  await office.answer(question.id, { decision: 'answer', answers: { [question.questions[0].question]: 'verde lima' } })
  const plan = await office.request(first, 'ExitPlanMode')
  assert.match(plan.plan, /hola\.txt/)

  step('meanwhile, another session in another folder')
  const blog = folder('blog')
  const second = await office.launch({ cwd: blog, prompt: 'escribe nota.txt', trust: true })
  const note = await office.request(second, 'Write')

  await office.answer(plan.id, { decision: 'allow' })
  const file = await office.request(first, 'Write')
  assert.ok(!existsSync(join(shop, 'hola.txt')), 'written before it was allowed')
  await office.answer(file.id, { decision: 'allow' })
  await office.finished(first)
  assert.equal(readFileSync(join(shop, 'hola.txt'), 'utf8'), 'verde')

  step('stopping a robot takes its card away and runs nothing')
  assert.ok((await office.ask('POST', `/office/sessions/${second}/interrupt`)).code < 300)
  await office.until('the card to go', e => e.type === 'permission_resolved' && e.permissionId === note.id)
  await office.finished(second)

  step('a permission denied is not run')
  await office.ask('POST', `/office/sessions/${second}/messages`, { text: 'escribe otra.txt' })
  await office.answer((await office.request(second, 'Write')).id, { decision: 'deny', message: 'mejor no' })
  await office.finished(second)
  assert.ok(!existsSync(join(blog, 'nota.txt')) && !existsSync(join(blog, 'otra.txt')), 'written without permission')

  step('a command runs once it is allowed, and its answer reaches the model')
  await office.ask('POST', `/office/sessions/${second}/messages`, { text: 'ejecuta la cuenta' })
  await office.answer((await office.request(second, shell)).id, { decision: 'allow' })
  await office.finished(second)
  const said = async id => (await office.ask('GET', `/office/sessions/${id}/conversation`)).items.filter(i => i.kind === 'assistant').map(i => i.text).join('\n')
  assert.match(await said(second), /42/)

  step('a robot calls a helper, which comes into the office')
  await office.ask('POST', `/office/sessions/${second}/messages`, { text: 'pide un ayudante' })
  await office.until('the helper', e => e.type === 'agent_spawned')
  await office.finished(second)
  assert.match(await said(second), /informe: todo bien/)

  step('closed and opened again, a conversation goes on where it was')
  await office.close()
  office = await openOffice()
  const { sessions } = await office.ask('GET', '/office/recent')
  assert.ok(sessions.some(s => s.sessionId === first && s.folderExists), 'the conversation is not among the recent ones')
  await office.launch({ resume: first })
  const { items } = await office.ask('GET', `/office/sessions/${first}/conversation`)
  assert.ok(items.some(i => i.kind === 'user' && i.text === 'mi color favorito'), 'the conversation came back empty')
  assert.equal((await office.ask('GET', '/office/nvidia')).hasKey, true)
  console.log('The office works from end to end.')
} catch (e) {
  failed = true
  console.error(`FAIL ${e.stack}`)
} finally {
  await office?.close().catch(e => { failed = true; console.error(`FAIL ${e.message}`) })
  mock.close()
  rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
}
process.exit(failed ? 1 : 0)
