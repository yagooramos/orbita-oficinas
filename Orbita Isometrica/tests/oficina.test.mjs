import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join, parse, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { almacen } from '../servidor/almacen.mjs'
import { buscar, partes } from '../servidor/ias.mjs'
import { crearServidor } from '../servidor/servidor.mjs'

const raiz = mkdtempSync(join(tmpdir(), 'orbita-prueba-'))
const bin = join(raiz, 'bin'),
  obra = join(raiz, 'obra')
const simulada = resolve(import.meta.dirname, 'ia-simulada.mjs')
let oficina, base, cookie
const datos = () => almacen(join(raiz, 'datos'))
async function abrir() {
  oficina = crearServidor({ datos: datos(), pagina: join(raiz, 'pagina.html'), habitual: join(raiz, 'habitual') })
  await new Promise((r) => oficina.servidor.listen(0, '127.0.0.1', r))
  base = 'http://127.0.0.1:' + oficina.servidor.address().port
  cookie = 'orbita=' + oficina.clave
}
const cerrar = () => {
  oficina.equipo.cerrar()
  oficina.servidor.closeAllConnections()
  return new Promise((r) => oficina.servidor.close(r))
}
before(async () => {
  mkdirSync(bin)
  mkdirSync(obra)
  writeFileSync(join(raiz, 'pagina.html'), '<h1>sala</h1>')
  // Se instalan como lo hace npm: en Windows, un .cmd que envuelve otro archivo.
  for (const n of ['claude', 'codex', 'otra']) {
    writeFileSync(join(bin, n + '.mjs'), `process.argv.splice(2, 0, '${n}')\nawait import(${JSON.stringify('file:///' + simulada.replaceAll('\\', '/').replace(/^\//, ''))})\n`)
    writeFileSync(join(bin, n + '.cmd'), `@ECHO off\r\n"%_prog%"  "%dp0%\\${n}.mjs" %*\r\n`)
    writeFileSync(join(bin, n), `#!/bin/sh\nexec "${process.execPath}" "${join(bin, n + '.mjs')}" "$@"\n`)
    chmodSync(join(bin, n), 0o755)
  }
  process.env.PATH = bin + delimiter + process.env.PATH
  process.env.CLAUDECODE = '1'
  await abrir()
})
after(async () => {
  await cerrar()
  rmSync(raiz, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})
async function api(metodo, camino, valor, cabeceras = {}) {
  const r = await fetch(base + '/api/' + camino, {
    method: metodo,
    headers: { cookie, ...(metodo === 'GET' ? {} : { origin: base, 'content-type': 'application/json' }), ...cabeceras },
    body: metodo === 'GET' ? undefined : JSON.stringify(valor ?? {}),
  })
  const t = await r.text()
  return { codigo: r.status, ...(t && t[0] === '{' ? JSON.parse(t) : { lista: t && JSON.parse(t) }) }
}
const agente = async (id) => (await api('GET', 'estado')).agentes[id]
async function hasta(id, estado) {
  for (let i = 0; i < 200; i++) {
    if ((await agente(id))?.estado === estado) return
    await new Promise((r) => setTimeout(r, 40))
  }
  throw new Error(id + ' no llegó a ' + estado)
}
const ultimo = async (id, de = 'agente') => (await api('GET', 'agentes/' + id)).lista.filter((m) => m.de === de).at(-1)?.texto
const preparar = (id, ia, permiso = 'leer') => api('PUT', 'agentes/' + id, { ia, carpeta: obra, permiso })
const mandar = (id, texto) => api('POST', `agentes/${id}/tarea`, { texto, nombre: 'Nova', rol: 'Pruebas' })
const raro = 'dile "hola" & echo %PATH% > x.txt\nsegunda línea | ñ 🚀 $(calc) `ls`'

test('separa el comando y encuentra los programas sin mirar la carpeta de trabajo', () => {
  assert.deepEqual(partes(`ia -p "{tarea}" --en 'a b' C:\\x\\y`), ['ia', '-p', '{tarea}', '--en', 'a b', 'C:\\x\\y'])
  assert.throws(() => partes('ia "a'))
  assert.ok(buscar('claude'))
  assert.equal(buscar('./claude'), null)
  assert.equal(buscar('no-existe-esta-ia'), null)
})
test('Claude: la tarea llega intacta, en su carpeta y sin poder escribir', async () => {
  assert.equal((await preparar('a0', 'claude')).codigo, 200)
  assert.equal((await mandar('a0', raro)).codigo, 200)
  await hasta('a0', 'idle')
  const r = JSON.parse(await ultimo('a0'))
  assert.equal(r.t, raro)
  assert.equal(r.dentro, null)
  assert.equal(resolve(r.cwd).toLowerCase(), resolve(realpathSync(obra)).toLowerCase())
  assert.equal(r.args[r.args.indexOf('--tools') + 1], 'Read,Glob,Grep,WebFetch,WebSearch')
  assert.ok(!r.args.join(' ').match(/dangerous|bypass/i))
  assert.ok(!existsSync(join(obra, 'x.txt')))
  // La segunda tarea sigue la misma conversación.
  await mandar('a0', 'otra')
  await hasta('a0', 'idle')
  const s = JSON.parse(await ultimo('a0'))
  assert.equal(s.args[s.args.indexOf('--resume') + 1], 'sesion-1')
})
test('Claude: el permiso se ve entero y se puede dar o negar', async () => {
  await preparar('a1', 'claude', 'editar')
  for (const [permitir, esperado] of [[true, 'allow'], [false, 'deny']]) {
    await mandar('a1', 'permiso')
    await hasta('a1', 'waiting')
    const [p] = (await agente('a1')).permisos
    assert.equal(p.detalle, 'npm test && echo "hola"')
    assert.equal((await mandar('a1', 'otra')).codigo, 400)
    await api('POST', 'agentes/a1/permiso', { permiso: p.id, permitir })
    await hasta('a1', 'idle')
    assert.equal(await ultimo('a1'), 'respuesta ' + esperado)
    assert.equal((await api('POST', 'agentes/a1/permiso', { permiso: p.id, permitir: true })).codigo, 400)
  }
})
test('se ve por qué falla y se puede detener', async () => {
  await preparar('a2', 'claude')
  await mandar('a2', 'limite')
  await hasta('a2', 'idle')
  assert.equal(await ultimo('a2', 'error'), 'Has llegado a tu límite de uso')
  await mandar('a2', 'muere')
  await hasta('a2', 'idle')
  assert.equal(await ultimo('a2', 'error'), 'Claude se cerró antes de terminar.')
  await mandar('a2', 'espera')
  await hasta('a2', 'working')
  await api('POST', 'agentes/a2/parar')
  await hasta('a2', 'idle')
  assert.equal(await ultimo('a2', 'aviso'), 'Tarea detenida.')
})
test('Codex: límite de escritura, memoria y motivo del fallo', async () => {
  await preparar('a3', 'codex')
  await mandar('a3', raro)
  await hasta('a3', 'idle')
  let r = JSON.parse(await ultimo('a3'))
  assert.ok(r.t.endsWith(raro))
  assert.ok(r.args.includes('sandbox_mode="read-only"') && r.args.includes('--ignore-user-config'))
  await preparar('a3', 'codex', 'editar')
  await mandar('a3', 'sigue')
  await hasta('a3', 'idle')
  r = JSON.parse(await ultimo('a3'))
  assert.equal(r.t, 'sigue')
  assert.ok(r.args.includes('sandbox_mode="workspace-write"') && r.args.includes('approval_policy="never"'))
  assert.deepEqual([r.args[1], r.args.at(-2), r.args.at(-1)], ['resume', 'hilo-1', '-'])
  await mandar('a3', 'limite')
  await hasta('a3', 'idle')
  assert.match(await ultimo('a3', 'error'), /usage limit/)
})
test('otra IA por comando, con la tarea en el comando o por la entrada', async () => {
  assert.equal((await api('POST', 'ias', { nombre: 'Mala', comando: 'x "y' })).codigo, 400)
  const { id } = await api('POST', 'ias', { nombre: 'Otra', comando: 'otra --modelo m {tarea}' })
  await preparar('a4', id)
  await mandar('a4', raro)
  await hasta('a4', 'idle')
  let r = JSON.parse(await ultimo('a4'))
  assert.deepEqual(r.args.slice(0, 2), ['--modelo', 'm'])
  assert.ok(r.args[2].endsWith(raro) && r.args.length === 3)
  await api('POST', 'ias', { id, nombre: 'Otra', comando: 'otra' })
  await mandar('a4', 'segunda')
  await hasta('a4', 'idle')
  r = JSON.parse(await ultimo('a4'))
  assert.ok(r.t.includes('Conversación anterior') && r.t.includes(raro) && r.t.endsWith('segunda'))
  await api('POST', 'ias', { id, nombre: 'Otra', comando: 'no-existe-esta-ia' })
  assert.match((await mandar('a4', 'x')).error, /no está instalado/)
  await api('DELETE', 'ias/' + id)
  assert.match((await mandar('a4', 'x')).error, /ya no está/)
})
test('no se trabaja en el disco entero, la carpeta personal ni los datos de la oficina', async () => {
  for (const carpeta of [homedir(), parse(homedir()).root, join(raiz, 'datos'), raiz, 'obra', join(raiz, 'nada'), 7])
    assert.equal((await api('PUT', 'agentes/a5', { ia: 'claude', carpeta, permiso: 'leer' })).codigo, 400, String(carpeta))
  assert.equal((await api('PUT', 'agentes/a5', { ia: 'claude', carpeta: join(raiz, 'habitual'), permiso: 'leer' })).codigo, 200)
  assert.equal((await api('PUT', 'agentes/a5', { ia: 'claude', carpeta: obra, permiso: 'todo' })).codigo, 400)
  assert.notEqual((await api('PUT', 'agentes/' + encodeURIComponent('../x'), { ia: 'claude', carpeta: obra, permiso: 'leer' })).codigo, 200)
})
test('solo entra quien ha abierto la oficina', async () => {
  assert.equal((await fetch(base + '/api/estado')).status, 401)
  const cerrada = await fetch(base + '/')
  assert.equal(cerrada.status, 401)
  assert.doesNotMatch(await cerrada.text(), /sala/)
  assert.equal((await api('POST', 'agentes/a0/tarea', { texto: 'x' }, { origin: 'http://malo.example' })).codigo, 403)
  assert.equal((await api('POST', 'agentes/a0/tarea', { texto: 'x' }, { origin: 'http://127.0.0.1:1' })).codigo, 403)
  assert.equal((await api('POST', 'agentes/a0/tarea', { texto: 'x' }, { 'content-type': 'text/plain' })).codigo, 400)
  const sinOrigen = await fetch(base + '/api/agentes/a0/tarea', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' })
  assert.equal(sinOrigen.status, 403)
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
test('al quitar un agente de la sala, deja de trabajar', async () => {
  await preparar('a6', 'claude')
  await mandar('a6', 'espera')
  await hasta('a6', 'working')
  await api('PUT', 'guardado/office', { agents: [{ id: 'a0' }] })
  await hasta('a6', 'idle')
  assert.deepEqual((await api('GET', 'estado')).guardado.office, { agents: [{ id: 'a0' }] })
})
test('cerrar a medias se cuenta al volver y la conversación sigue ahí', async () => {
  await preparar('a7', 'claude')
  await mandar('a7', 'espera')
  await hasta('a7', 'working')
  while ((await agente('a7')).tarea !== 'Leer nota.txt') await new Promise((r) => setTimeout(r, 40))
  const guardado = readFileSync(join(raiz, 'datos', 'equipo.json'), 'utf8')
  await cerrar()
  await new Promise((r) => setTimeout(r, 500))
  writeFileSync(join(raiz, 'datos', 'equipo.json'), guardado)
  await abrir()
  assert.match(await ultimo('a7', 'error'), /se cerró antes/)
  await mandar('a7', 'sigue')
  await hasta('a7', 'idle')
  assert.ok(JSON.parse(await ultimo('a7')).args.includes('--resume'))
  await api('POST', 'agentes/a7/nueva')
  assert.equal(await ultimo('a7'), undefined)
})
