import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join, parse, resolve } from 'node:path'
import { after, afterEach, before, test } from 'node:test'
import { almacen } from '../servidor/almacen.mjs'
import { crearConexion } from '../servidor/conectar.mjs'
import { buscar, partes } from '../servidor/ias/programas.mjs'
import { crearServidor } from '../servidor/servidor.mjs'
import { call, fail, say, startMockNvidia } from './nvidia-simulada.mjs'

const raiz = mkdtempSync(join(tmpdir(), 'orbita-prueba-'))
const bin = join(raiz, 'bin'),
  obra = join(raiz, 'obra'),
  otra = join(raiz, 'otra obra'),
  antigua = join(raiz, 'antigua'),
  ajustes = join(raiz, 'claude', 'settings.json')
const simulada = resolve(import.meta.dirname, 'ia-simulada.mjs')
let oficina, base, cookie, nvidia
let contesta = () => say('hola')
async function abrir() {
  oficina = crearServidor({ datos: almacen(join(raiz, 'datos')), pagina: join(raiz, 'pagina.html'), habitual: join(raiz, 'habitual'), nvidiaAnterior: antigua, ajustesClaude: ajustes })
  await new Promise((r) => oficina.servidor.listen(0, '127.0.0.1', r))
  base = 'http://127.0.0.1:' + oficina.servidor.address().port
  cookie = 'orbita=' + oficina.clave
}
const cerrar = () => {
  oficina.sala.cerrar()
  oficina.servidor.closeAllConnections()
  return new Promise((r) => oficina.servidor.close(r))
}
before(async () => {
  for (const d of [bin, obra, otra, antigua, join(antigua, 'conversaciones'), join(raiz, 'claude')]) mkdirSync(d)
  writeFileSync(join(raiz, 'pagina.html'), '<h1>sala</h1>')
  // Se instalan como lo hace npm: en Windows, un .cmd que envuelve otro archivo.
  for (const n of ['claude', 'codex', 'agy', 'otra']) {
    writeFileSync(join(bin, n + '.mjs'), `process.argv.splice(2, 0, '${n}')\nawait import(${JSON.stringify('file:///' + simulada.replaceAll('\\', '/').replace(/^\//, ''))})\n`)
    writeFileSync(join(bin, n + '.cmd'), `@ECHO off\r\n"%_prog%"  "%dp0%\\${n}.mjs" %*\r\n`)
    writeFileSync(join(bin, n), `#!/bin/sh\nexec "${process.execPath}" "${join(bin, n + '.mjs')}" "$@"\n`)
    chmodSync(join(bin, n), 0o755)
  }
  nvidia = await startMockNvidia((b) => (b.messages[0].content === 'Hi' ? say('ok') : contesta(b)))
  process.env.PATH = bin + delimiter + process.env.PATH
  process.env.CLAUDECODE = '1'
  process.env.CLAUDE_CONFIG_DIR = join(raiz, 'claude')
  process.env.ORBITA_NVIDIA_URL = nvidia.url
  await abrir()
})
after(async () => {
  await cerrar()
  await nvidia.close()
  rmSync(raiz, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})
// Cada prueba deja la sala vacía, también si falla.
afterEach(async () => {
  for (const s of (await estado()).sesiones ?? []) await api('DELETE', 'sesiones/' + s.id)
})
async function api(metodo, camino, valor, cabeceras = {}) {
  const r = await fetch(base + '/api/' + camino, {
    method: metodo,
    headers: { cookie, ...(metodo === 'GET' ? {} : { origin: base, 'content-type': 'application/json' }), ...cabeceras },
    body: metodo === 'GET' ? undefined : JSON.stringify(valor ?? {}),
  })
  const t = await r.text()
  return { codigo: r.status, ...(t ? JSON.parse(t) : {}) }
}
const estado = () => api('GET', 'estado')
const sesion = async (id) => (await estado()).sesiones.find((s) => s.id === id)
async function cuando(que, fn) {
  for (let i = 0; i < 250; i++) {
    const v = await fn()
    if (v) return v
    await new Promise((r) => setTimeout(r, 40))
  }
  throw new Error('No llegó: ' + que)
}
const hasta = (id, e) => cuando(`${id} a ${e}`, async () => (await sesion(id))?.estado === e)
const items = async (id) => (await api('GET', 'sesiones/' + id)).items
const dicho = async (id) => (await items(id)).filter((i) => i.kind === 'assistant').at(-1)?.text
const pide = (id) => cuando('petición de ' + id, async () => (await estado()).solicitudes.find((p) => p.sessionId === id))
const empezar = async (tarea, extra = {}) => {
  const r = await api('POST', 'sesiones', { ia: 'claude', carpeta: obra, modo: 'ask', confio: true, tarea, ...extra })
  assert.equal(r.codigo, 200, r.error)
  return r.id
}
const escribir = (id, texto) => api('POST', `sesiones/${id}/mensaje`, { texto })
const raro = 'dile "hola" & echo %PATH% > x.txt\nsegunda línea | ñ 🚀 $(calc) `ls`'

test('separa el comando y encuentra los programas sin mirar la carpeta de trabajo', () => {
  assert.deepEqual(partes(`ia -p "{tarea}" --en 'a b' C:\\x\\y`), ['ia', '-p', '{tarea}', '--en', 'a b', 'C:\\x\\y'])
  assert.throws(() => partes('ia "a'))
  assert.ok(buscar('claude'))
  assert.equal(buscar('./claude'), null)
  assert.equal(buscar('no-existe-esta-ia'), null)
})
test('la sala empieza vacía y pregunta la primera vez por cada carpeta', async () => {
  assert.deepEqual((await estado()).sesiones, [])
  const sin = await api('POST', 'sesiones', { ia: 'claude', carpeta: obra, modo: 'ask', tarea: 'x' })
  assert.deepEqual([sin.codigo, sin.falta, sin.carpeta.toLowerCase()], [400, 'confianza', realpathSync.native(obra).toLowerCase()])
  assert.deepEqual((await estado()).sesiones, [])
  await api('DELETE', 'sesiones/' + (await empezar('x')))
  const e = await estado()
  assert.equal(e.recientes[0].toLowerCase(), realpathSync.native(obra).toLowerCase())
  const con = await api('POST', 'sesiones', { ia: 'claude', carpeta: obra, modo: 'ask', tarea: 'x' })
  assert.equal(con.codigo, 200)
  await api('DELETE', 'sesiones/' + con.id)
  assert.deepEqual((await estado()).sesiones, [])
})
test('Claude: la tarea llega intacta y la misma sesión sigue la conversación', async () => {
  const id = await empezar(raro)
  await hasta(id, 'idle')
  const r = JSON.parse(await dicho(id))
  assert.equal(r.t, raro)
  assert.deepEqual([r.dentro, r.marca, r.modo], [null, '1', 'default'])
  assert.equal(resolve(r.cwd).toLowerCase(), realpathSync.native(obra).toLowerCase())
  assert.doesNotMatch(r.args.join(' '), /dangerous|bypass/i)
  assert.ok(!existsSync(join(obra, 'x.txt')))
  await escribir(id, 'espera 1500')
  await cuando('lo que hace', async () => (await sesion(id)).haciendo === 'Leyendo nota.txt')
  // Lo que se escribe mientras trabaja espera su turno, y se ve.
  assert.equal((await escribir(id, 'segunda')).queued, true)
  assert.equal((await items(id)).at(-1).queued, true)
  await cuando('la segunda', async () => (await dicho(id))?.includes('"segunda"'))
  await hasta(id, 'idle')
  assert.deepEqual((await estado()).ias[0].modelos.map((m) => m.value), ['default', 'haiku'])
  await api('DELETE', 'sesiones/' + id)
})
test('Claude: permiso, pregunta y plan se contestan desde la oficina', async () => {
  const id = await empezar('permiso')
  for (const [respuesta, esperado] of [
    [{ decision: 'allow' }, /"behavior":"allow"/],
    [{ decision: 'allow-remember' }, /"updatedPermissions":\[\{"type":"setMode"/],
    [{ decision: 'deny', message: 'mejor no' }, /"behavior":"deny","message":"mejor no"/],
  ]) {
    const p = await pide(id)
    assert.equal((await sesion(id)).estado, 'waiting')
    assert.equal(p.detail, 'npm test && echo "hola"')
    assert.equal((await api('POST', 'solicitudes/' + p.id, respuesta)).codigo, 200)
    await hasta(id, 'idle')
    assert.match(await dicho(id), esperado)
    assert.equal((await api('POST', 'solicitudes/' + p.id, { decision: 'allow' })).codigo, 400)
    await escribir(id, 'permiso')
  }
  await api('POST', 'solicitudes/' + (await pide(id)).id, { decision: 'deny' })
  await hasta(id, 'idle')
  await escribir(id, 'pregunta')
  let p = await pide(id)
  assert.equal(p.questions.length, 2)
  assert.equal((await api('POST', 'solicitudes/' + p.id, { decision: 'answer', answers: { '¿Qué color?': 'Azul' } })).codigo, 400)
  await api('POST', 'solicitudes/' + p.id, { decision: 'answer', answers: { '¿Qué color?': 'Verde', '¿Qué extras?': 'Uno, Dos' } })
  await hasta(id, 'idle')
  assert.equal(await dicho(id), 'respuesta {"¿Qué color?":"Verde","¿Qué extras?":"Uno, Dos"}')
  await api('POST', `sesiones/${id}/modo`, { modo: 'plan' })
  await escribir(id, 'plan')
  p = await pide(id)
  assert.match(p.plan, /Primero/)
  assert.equal((await sesion(id)).modo, 'plan')
  await api('POST', 'solicitudes/' + p.id, { decision: 'allow' })
  await hasta(id, 'idle')
  assert.equal((await sesion(id)).modo, 'ask')
  assert.equal((await api('POST', `sesiones/${id}/modo`, { modo: 'bypassPermissions' })).codigo, 400)
  await api('DELETE', 'sesiones/' + id)
})
test('se para, se ve por qué falla y se puede retomar', async () => {
  const id = await empezar('espera')
  await hasta(id, 'working')
  await api('POST', `sesiones/${id}/parar`)
  await hasta(id, 'idle')
  assert.equal((await items(id)).at(-1).code, 'interrupted')
  await escribir(id, 'limite')
  await cuando('límite', async () => (await items(id)).at(-1).code === 'limit')
  await escribir(id, 'muere')
  await hasta(id, 'failed')
  assert.match((await sesion(id)).error, /Algo muy malo/)
  assert.equal((await escribir(id, 'x')).codigo, 400)
  const r = await api('POST', 'sesiones', { ia: 'claude', modo: 'ask', retomar: id })
  assert.equal(r.id, id)
  await hasta(id, 'idle')
  assert.equal((await items(id))[0].text, 'espera')
  await escribir(id, 'sigue')
  await cuando('respuesta', async () => (await dicho(id))?.includes('--resume'))
  await api('DELETE', 'sesiones/' + id)
  assert.ok((await api('GET', 'recientes')).sesiones.some((s) => s.id === id && s.titulo === 'espera'))
})
test('los ayudantes entran y salen, y se avisa si dos comparten carpeta', async () => {
  const id = await empezar('ayuda 700')
  const a = await cuando('ayudante', async () => (await sesion(id)).ayudantes.find((x) => x.tarea))
  assert.deepEqual([a.tipo, a.tarea], ['Explore', 'Mirar las pruebas'])
  const dos = await api('POST', 'sesiones', { ia: 'claude', carpeta: obra, modo: 'ask', tarea: 'x' })
  assert.equal(dos.compartida, true)
  await cuando('que se vaya', async () => !(await sesion(id)).ayudantes.length)
  for (const x of [id, dos.id]) await api('DELETE', 'sesiones/' + x)
})
test('Codex: límite de escritura, memoria y motivo del fallo', async () => {
  assert.equal((await api('POST', 'sesiones', { ia: 'codex', carpeta: obra, modo: 'ask', tarea: 'x' })).codigo, 400)
  const id = await empezar(raro, { ia: 'codex', modo: 'read' })
  await hasta(id, 'idle')
  let r = JSON.parse(await dicho(id))
  assert.equal(r.t, raro)
  assert.ok(r.args.includes('sandbox_mode="read-only"') && r.args.includes('--ignore-user-config'))
  assert.deepEqual((await items(id)).filter((i) => i.kind === 'tool').map((i) => [i.summary, i.status, i.output]), [['npm test', 'ok', 'bien']])
  await api('POST', `sesiones/${id}/modo`, { modo: 'edits' })
  await escribir(id, 'sigue')
  await cuando('sigue', async () => (await dicho(id)).includes('"sigue"'))
  r = JSON.parse(await dicho(id))
  assert.ok(r.args.includes('sandbox_mode="workspace-write"') && r.args.includes('approval_policy="never"'))
  assert.deepEqual([r.args[1], r.args.at(-2), r.args.at(-1)], ['resume', 'hilo-1', '-'])
  await hasta(id, 'idle')
  await escribir(id, 'limite')
  await cuando('motivo', async () => /usage limit/.test((await items(id)).at(-1).text))
  await escribir(id, 'espera')
  await hasta(id, 'working')
  await api('POST', `sesiones/${id}/parar`)
  await cuando('parada', async () => (await items(id)).at(-1).code === 'interrupted')
  await api('DELETE', 'sesiones/' + id)
  // Retomada, vuelve con lo hablado y con el mismo hilo.
  assert.equal(await empezar('otra vez', { ia: 'codex', modo: 'read', retomar: id }), id)
  await cuando('otra vez', async () => (await dicho(id))?.includes('otra vez'))
  assert.equal((await items(id))[0].text, raro)
  assert.ok(JSON.parse(await dicho(id)).args.includes('hilo-1'))
  await api('DELETE', 'sesiones/' + id)
})
test('otra IA por comando, con la tarea en el comando o por la entrada', async () => {
  assert.equal((await api('POST', 'ias', { nombre: 'Mala', comando: 'x "y' })).codigo, 400)
  const { id: ia } = await api('POST', 'ias', { nombre: 'Otra', comando: 'otra --modelo m {tarea}' })
  let id = await empezar(raro, { ia, modo: 'own' })
  await hasta(id, 'idle')
  assert.deepEqual(JSON.parse(await dicho(id)).args, ['--modelo', 'm', raro])
  assert.equal((await api('DELETE', 'ias/' + ia)).codigo, 400)
  await api('DELETE', 'sesiones/' + id)
  await api('POST', 'ias', { id: ia, nombre: 'Otra', comando: 'otra' })
  id = await empezar('otra más', { ia, modo: 'own', retomar: id })
  await cuando('otra más', async () => (await dicho(id))?.includes('otra más'))
  const r = JSON.parse(await dicho(id))
  assert.ok(r.t.includes('Conversación anterior') && r.t.includes(raro) && r.t.endsWith('otra más'))
  await api('DELETE', 'sesiones/' + id)
  await api('POST', 'ias', { id: ia, nombre: 'Otra', comando: 'no-existe-esta-ia' })
  assert.match((await api('POST', 'sesiones', { ia, carpeta: obra, modo: 'own', tarea: 'x' })).error, /no está instalado/)
  await api('DELETE', 'ias/' + ia)
  assert.match((await api('POST', 'sesiones', { ia, carpeta: obra, modo: 'own', tarea: 'x' })).error, /ya no está/)
})
test('NVIDIA: con su clave trabaja en la carpeta y pide permiso; la clave no sale nunca', async () => {
  const clave = 'clave-de-mentira-para-las-pruebas'
  assert.match((await api('POST', 'sesiones', { ia: 'nvidia', carpeta: obra, modo: 'ask', tarea: 'x' })).error, /Falta la clave/)
  assert.match((await api('POST', 'nvidia', { clave: 'corta' })).error, /no parece/)
  assert.equal((await estado()).nvidiaAnterior, false)
  // La de la oficina de antes se trae con un botón, con sus conversaciones.
  writeFileSync(join(antigua, 'nvidia.key'), clave)
  writeFileSync(join(antigua, 'conversaciones', 'vieja.jsonl'), [{ type: 'meta', cwd: obra, model: 'z-ai/glm-5.3-flash' }, { type: 'user', uuid: 'u', message: { content: 'de antes' } }].map((l) => JSON.stringify(l)).join('\n'))
  assert.equal((await estado()).nvidiaAnterior, true)
  assert.equal((await api('POST', 'nvidia/anterior')).codigo, 200)
  assert.ok((await api('GET', 'recientes')).sesiones.some((s) => s.id === 'vieja' && s.ia === 'nvidia'))
  contesta = (b) => (b.messages.at(-1).role === 'tool' ? say('Listo') : call([['Write', { file_path: join(obra, 'n.txt'), content: 'hola' }]]))
  const id = await empezar('escribe', { ia: 'nvidia' })
  const p = await pide(id)
  assert.match(p.detail, /n\.txt/)
  assert.ok(!existsSync(join(obra, 'n.txt')))
  await api('POST', 'solicitudes/' + p.id, { decision: 'allow' })
  await hasta(id, 'idle')
  assert.equal(readFileSync(join(obra, 'n.txt'), 'utf8'), 'hola')
  assert.equal(await dicho(id), 'Listo')
  contesta = () => fail(401)
  await escribir(id, 'otra')
  await cuando('aviso', async () => (await items(id)).at(-1).code === 'login')
  assert.doesNotMatch(JSON.stringify([await estado(), await items(id)]), new RegExp(clave))
  assert.equal(nvidia.requests.at(-1).headers.authorization, 'Bearer ' + clave)
  await api('DELETE', 'sesiones/' + id)
  await api('DELETE', 'nvidia')
  assert.equal((await estado()).ias.find((i) => i.id === 'nvidia').lista, false)
})
test('no se trabaja en el disco entero, la carpeta personal ni los datos de la oficina', async () => {
  for (const carpeta of [homedir(), parse(homedir()).root, join(raiz, 'datos'), raiz, 'obra', join(raiz, 'nada'), 7])
    assert.equal((await api('POST', 'sesiones', { ia: 'claude', carpeta, modo: 'ask', tarea: 'x', confio: true })).codigo, 400, String(carpeta))
  for (const mal of [{ modo: 'todo' }, { modelo: '--malo' }, { tarea: ' ' }, { tarea: 'x'.repeat(100001) }, { ia: 'no' }, { retomar: '../x' }])
    assert.equal((await api('POST', 'sesiones', { ia: 'claude', carpeta: obra, modo: 'ask', tarea: 'x', confio: true, ...mal })).codigo, 400, Object.keys(mal)[0])
  assert.deepEqual((await estado()).sesiones, [])
})
test('solo entra quien ha abierto la oficina', async () => {
  assert.equal((await fetch(base + '/api/estado')).status, 401)
  const cerrada = await fetch(base + '/')
  assert.equal(cerrada.status, 401)
  assert.doesNotMatch(await cerrada.text(), /sala/)
  assert.equal((await fetch(base + '/api/sesiones', { method: 'POST', headers: { cookie, origin: 'http://malo.example', 'content-type': 'application/json' }, body: '{}' })).status, 403)
  assert.equal((await fetch(base + '/api/sesiones', { method: 'POST', headers: { cookie, origin: 'http://127.0.0.1:1', 'content-type': 'application/json' }, body: '{}' })).status, 403)
  assert.equal((await api('POST', 'sesiones', {}, { 'content-type': 'text/plain' })).codigo, 400)
  assert.equal((await fetch(base + '/api/sesiones', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' })).status, 403)
  assert.equal((await fetch(base + '/gancho', { method: 'POST', headers: { 'x-orbita-hora': String(Date.now()), 'x-orbita-firma': 'no' }, body: '{}' })).status, 403)
  const otroNombre = await new Promise((r) =>
    request(base + '/api/estado', { headers: { host: 'malo.example', cookie } }, (x) => r(x.statusCode)).end(),
  )
  assert.equal(otroNombre, 403)
  assert.equal((await fetch(base + '/codigo', { method: 'POST', headers: { 'x-orbita-clave': 'no' } })).status, 403)
  const falso = await fetch(base + '/entrar?codigo=no', { redirect: 'manual' })
  assert.equal(falso.headers.get('set-cookie'), null)
  const codigo = await (await fetch(base + '/codigo', { method: 'POST', headers: { 'x-orbita-clave': oficina.clave } })).text()
  const bueno = await fetch(base + '/entrar?codigo=' + codigo, { redirect: 'manual' })
  assert.match(bueno.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/)
  const abierta = await fetch(base + '/', { headers: { cookie } })
  assert.match(await abierta.text(), /sala/)
  assert.match(abierta.headers.get('content-security-policy'), /connect-src 'self'/)
})
/** Lo que hace Claude Code en cada paso: abre el aviso y le da los datos. */
const avisar = (d, env = {}) =>
  new Promise((r) => {
    const h = spawn(process.execPath, [join(raiz, 'datos', 'gancho.mjs')], { env: { ...process.env, ...env } })
    let t = ''
    h.stdout.on('data', (x) => (t += x))
    h.on('close', (codigo) => r({ codigo, t }))
    h.stdin.end(JSON.stringify({ session_id: 'terminal-1', cwd: otra, ...d }))
  })
test('las terminales se conectan con un botón, se ven y se contestan', async () => {
  const antes = { permissions: { allow: ['Read'] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'otro.exe' }] }] } }
  writeFileSync(ajustes, JSON.stringify(antes))
  await api('POST', 'terminales', { conectar: true })
  await api('POST', 'terminales', { conectar: true })
  const puesto = JSON.parse(readFileSync(ajustes, 'utf8'))
  assert.equal(puesto.hooks.Stop.length, 2)
  assert.deepEqual(puesto.hooks.PermissionRequest[0].hooks[0].args, [join(raiz, 'datos', 'gancho.mjs')])
  assert.equal((await estado()).terminales, true)
  // Con la oficina cerrada, ni una palabra.
  assert.deepEqual(await avisar({ hook_event_name: 'Stop' }), { codigo: 0, t: '' })
  almacen(join(raiz, 'datos')).escribir('abierta.json', { puerto: oficina.servidor.address().port })
  await avisar({ hook_event_name: 'UserPromptSubmit', prompt: 'arregla el menú' }, { ORBITA_SESION: '1' })
  assert.equal(await sesion('terminal-1'), undefined)
  await avisar({ hook_event_name: 'UserPromptSubmit', prompt: 'arregla el menú' })
  await avisar({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: 'C:/x/menu.ts' } })
  const s = await sesion('terminal-1')
  assert.deepEqual([s.externa, s.titulo, s.haciendo, s.estado], [true, 'arregla el menú', 'Editando menu.ts', 'working'])
  const permiso = { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'npm i' } }
  const contestado = avisar(permiso)
  await api('POST', 'solicitudes/' + (await pide('terminal-1')).id, { decision: 'allow' })
  assert.deepEqual(JSON.parse((await contestado).t).hookSpecificOutput, { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } })
  // Contestado en la terminal: aquí desaparece y no se dice nada.
  const alli = avisar(permiso)
  await pide('terminal-1')
  await avisar({ ...permiso, hook_event_name: 'PostToolUse' })
  assert.equal((await alli).t, '')
  await avisar({ hook_event_name: 'SessionEnd' })
  assert.equal(await sesion('terminal-1'), undefined)
  await api('POST', 'terminales', { conectar: false })
  assert.deepEqual(JSON.parse(readFileSync(ajustes, 'utf8')), antes)
  writeFileSync(ajustes, '{ roto')
  assert.throws(() => crearConexion({ raiz: join(raiz, 'datos'), ajustes }).conectar(), /dañado/)
  assert.equal(readFileSync(ajustes, 'utf8'), '{ roto')
})
test('al volver a abrir, lo que quedó abierto sale el primero para retomarlo', async () => {
  await api('PUT', 'guardado/office', { agents: [{ id: 'a0' }] })
  const id = await empezar('espera')
  await hasta(id, 'working')
  await empezar('la última').then((x) => hasta(x, 'idle').then(() => api('DELETE', 'sesiones/' + x)))
  await cerrar()
  await abrir()
  assert.deepEqual((await estado()).sesiones, [])
  assert.deepEqual((await estado()).guardado.office, { agents: [{ id: 'a0' }] })
  const [primera] = (await api('GET', 'recientes')).sesiones
  assert.deepEqual([primera.id, primera.abierta, primera.existe], [id, true, true])
  await api('POST', 'sesiones', { ia: 'claude', modo: 'ask', retomar: id })
  assert.equal((await items(id))[0].text, 'espera')
})

test('Gemini: pide permiso, pregunta, enseña su plan y sigue la conversación', async () => {
  const nota = join(obra, 'n.txt')
  const charla = async (id) => JSON.stringify(await items(id))
  rmSync(nota, { force: true })
  await cuando('modelos', async () => (await estado()).ias.find((i) => i.id === 'gemini').modelos.length)
  const id = await empezar('escribe', { ia: 'gemini', modelo: 'gemini-uno' })
  let p = await pide(id)
  assert.equal(p.detail, nota + '\n\nazul')
  assert.ok(!existsSync(nota))
  await api('POST', 'solicitudes/' + p.id, { decision: 'deny' })
  await hasta(id, 'idle')
  assert.ok(!existsSync(nota))
  assert.equal((await items(id)).at(-1).status, 'denied')
  // El motivo de un no le llega.
  await escribir(id, 'comando')
  p = await pide(id)
  assert.equal(p.detail, 'npm test')
  await api('POST', 'solicitudes/' + p.id, { decision: 'deny', message: 'usa otro' })
  await hasta(id, 'idle')
  assert.match(await dicho(id), /No te he dado permiso. usa otro.*"modo":"default","modelo":"gemini-uno"/)
  // En «Aceptar ediciones» escribe solo dentro de su carpeta.
  await api('POST', `sesiones/${id}/modo`, { modo: 'edits' })
  await escribir(id, 'escribe')
  await cuando('nota', () => existsSync(nota))
  await hasta(id, 'idle')
  await escribir(id, 'fuera')
  p = await pide(id)
  await api('POST', 'solicitudes/' + p.id, { decision: 'deny' })
  await hasta(id, 'idle')
  assert.ok(!existsSync(join(obra, '..', 'fuera.txt')))
  await escribir(id, 'pregunta')
  p = await pide(id)
  assert.deepEqual(p.questions[0].options.map((o) => o.label), ['Azul', 'Verde'])
  await api('POST', 'solicitudes/' + p.id, { decision: 'answer', answers: { '¿Color?': 'Verde' } })
  await hasta(id, 'idle')
  assert.match(await dicho(id), /¿Color\? Verde/)
  assert.ok(!(await charla(id)).includes('- [1] Azul'))
  // Planificando no escribe, ni preguntando.
  rmSync(nota)
  await api('POST', `sesiones/${id}/modo`, { modo: 'plan' })
  await escribir(id, 'escribe')
  await cuando('aviso', async () => /Aún no cambies nada/.test(await dicho(id)))
  await hasta(id, 'idle')
  assert.ok(!existsSync(nota))
  await escribir(id, 'plan')
  p = await pide(id)
  assert.deepEqual([p.kind, p.plan], ['plan', '# Mi plan'])
  await api('POST', 'solicitudes/' + p.id, { decision: 'allow' })
  await cuando('aprobado', async () => /Apruebo el plan.*"modo":"default"/.test(await dicho(id)))
  await hasta(id, 'idle')
  assert.equal((await sesion(id)).modo, 'ask')
  await escribir(id, 'espera')
  await hasta(id, 'working')
  await api('POST', `sesiones/${id}/parar`)
  await hasta(id, 'idle')
  assert.equal((await items(id)).at(-1).code, 'interrupted')
})

test('se puede quitar cualquier IA y volver a ponerla', async () => {
  const ver = async (id) => (await estado()).ias.find((i) => i.id === id)
  const id = await empezar('hola', { ia: 'gemini' })
  assert.match((await api('DELETE', 'ias/gemini')).error, /Despídela antes/)
  await hasta(id, 'idle')
  await api('DELETE', 'sesiones/' + id)
  assert.ok((await api('GET', 'recientes')).sesiones.some((s) => s.ia === 'gemini'))
  assert.equal((await api('DELETE', 'ias/gemini')).codigo, 200)
  assert.equal((await ver('gemini')).quitada, true)
  assert.match((await api('POST', 'sesiones', { ia: 'gemini', carpeta: obra, modo: 'ask', tarea: 'x' })).error, /ya no está en la lista/)
  assert.ok(!(await api('GET', 'recientes')).sesiones.some((s) => s.ia === 'gemini'))
  // Se recuerda al volver a abrir la oficina.
  await cerrar()
  await abrir()
  assert.equal((await ver('gemini')).quitada, true)
  assert.equal((await api('POST', 'ias/gemini/poner')).codigo, 200)
  assert.equal((await ver('gemini')).quitada, false)
  assert.ok((await api('GET', 'recientes')).sesiones.some((s) => s.ia === 'gemini'))
})
