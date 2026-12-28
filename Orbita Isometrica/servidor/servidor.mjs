// La página y su API. Solo para este ordenador y solo para quien ha abierto la oficina.
import { createReadStream, readdirSync, realpathSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { Aviso, crearEquipo, idValido } from './equipo.mjs'

const igual = (a, b) => {
  const h = (t) => createHash('sha256').update(String(t)).digest()
  return timingSafeEqual(h(a), h(b))
}
const politica =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const puerta = `<!doctype html><html lang="es"><meta charset="utf-8"><title>Órbita</title><body style="margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#0c0f23;color:#f5f4ff;font:18px/1.5 sans-serif"><h1>Tu oficina está cerrada con llave</h1><p>Ábrela con doble clic en <b>Orbita.cmd</b>, o con <code>npm start</code>.</p>`
const guardables = ['office', 'library', 'prefs']

export function crearServidor({ datos, pagina, habitual }) {
  let clave = datos.leer('clave.json', '')
  if (typeof clave !== 'string' || clave.length < 32) datos.escribir('clave.json', (clave = randomBytes(32).toString('hex')))
  const codigos = new Map()
  const oyentes = new Set()
  let aviso
  // Varios cambios seguidos salen en un solo envío.
  const cambio = () => {
    aviso ??= setTimeout(() => {
      aviso = undefined
      const texto = 'data: ' + JSON.stringify(equipo.estado()) + '\n\n'
      for (const r of oyentes) r.write(texto)
    }, 60)
  }
  const equipo = crearEquipo({ datos, cambio, habitual })
  const codigo = () => {
    const c = randomBytes(18).toString('hex')
    codigos.set(c, Date.now() + 60000)
    return c
  }

  async function cuerpo(req, tope = 24e6) {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Aviso('Petición no válida.')
    const trozos = []
    let largo = 0
    for await (const t of req) {
      if ((largo += t.length) > tope) throw new Aviso('Es demasiado grande.')
      trozos.push(t)
    }
    try {
      return JSON.parse(Buffer.concat(trozos).toString('utf8'))
    } catch {
      throw new Aviso('Petición no válida.')
    }
  }
  function carpetas(ruta) {
    const aqui = typeof ruta === 'string' && isAbsolute(ruta) ? resolve(ruta) : homedir()
    try {
      const real = realpathSync(aqui)
      const dentro = readdirSync(real, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !/^[.$]/.test(d.name))
        .map((d) => d.name)
        .sort((a, b) => a.localeCompare(b, 'es'))
        .slice(0, 500)
      return { ruta: real, arriba: dirname(real) === real ? '' : dirname(real), dentro: dentro.map((n) => ({ nombre: n, ruta: join(real, n) })) }
    } catch {
      throw new Aviso('No se puede abrir esa carpeta.')
    }
  }

  async function api(req, res, partes) {
    const json = (valor = { bien: true }) => {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(valor))
    }
    const [que, id, accion] = partes
    const pide = req.method + ' ' + que
    if (pide === 'GET estado')
      return json({ ...equipo.estado(), guardado: Object.fromEntries(guardables.map((k) => [k, datos.leer(k + '.json', null)])) })
    if (pide === 'GET eventos') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' })
      res.write('data: ' + JSON.stringify(equipo.estado()) + '\n\n')
      const latido = setInterval(() => res.write(': \n\n'), 25000)
      oyentes.add(res)
      return res.on('close', () => {
        clearInterval(latido)
        oyentes.delete(res)
      })
    }
    if (pide === 'PUT guardado' && guardables.includes(id)) {
      const valor = await cuerpo(req)
      datos.escribir(id + '.json', valor)
      if (id === 'office' && Array.isArray(valor?.agents)) equipo.presentes(valor.agents.map((a) => a?.id))
      return json()
    }
    if (pide === 'POST carpetas') return json(carpetas((await cuerpo(req)).ruta))
    if (pide === 'POST revisar') return json(equipo.revisar())
    if (pide === 'POST ias') return json({ id: equipo.guardarPropia(await cuerpo(req)) })
    if (pide === 'DELETE ias') return json(equipo.quitarPropia(id))
    if (que === 'agentes' && idValido(id)) {
      if (req.method === 'GET') return json(equipo.charla(id))
      if (req.method === 'PUT') return json(equipo.configurar(id, await cuerpo(req)))
      if (req.method === 'POST') {
        const datosPeticion = await cuerpo(req)
        if (accion === 'tarea') return json(equipo.mandar(id, datosPeticion))
        if (accion === 'permiso') return json(equipo.responder(id, datosPeticion.permiso, datosPeticion.permitir))
        if (accion === 'parar') return json(equipo.parar(id))
        if (accion === 'nueva') return json(equipo.nueva(id))
      }
    }
    res.writeHead(404).end()
  }

  const servidor = createServer(async (req, res) => {
    const puerto = servidor.address()?.port
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cache-Control', 'no-store')
    try {
      // Una web cualquiera no puede hacerse pasar por la oficina ni mandarle órdenes.
      const casa = '127.0.0.1:' + puerto
      if (req.headers.host !== casa) return res.writeHead(403).end()
      if (req.headers.origin ? req.headers.origin !== 'http://' + casa : !['GET', 'HEAD'].includes(req.method) && !req.headers['x-orbita-clave'])
        return res.writeHead(403).end()
      const url = new URL(req.url, 'http://' + casa)
      const camino = url.pathname.split('/').filter(Boolean)
      if (camino[0] === 'codigo' && req.method === 'POST') {
        if (!igual(req.headers['x-orbita-clave'] ?? '', clave)) return res.writeHead(403).end()
        return res.end(codigo())
      }
      if (camino[0] === 'entrar') {
        const c = url.searchParams.get('codigo')
        if ((codigos.get(c) ?? 0) > Date.now()) res.setHeader('Set-Cookie', `orbita=${clave}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`)
        return res.writeHead(303, { Location: '/' }).end()
      }
      const cookie = (req.headers.cookie ?? '').match(/(?:^|;\s*)orbita=([0-9a-f]+)/)?.[1] ?? ''
      const dentro = igual(cookie, clave)
      if (camino[0] === 'api') {
        if (!dentro) return res.writeHead(401).end()
        return await api(req, res, camino.slice(1).map(decodeURIComponent))
      }
      if (camino.length || req.method !== 'GET') return res.writeHead(404).end()
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Content-Security-Policy', politica)
      if (!dentro) return res.writeHead(401).end(puerta)
      res.setHeader('Content-Length', statSync(pagina).size)
      createReadStream(pagina).on('error', () => res.destroy()).pipe(res)
    } catch (e) {
      if (!(e instanceof Aviso)) console.error(e)
      if (res.headersSent) return res.destroy()
      res.writeHead(e instanceof Aviso ? 400 : 500, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: e instanceof Aviso ? e.message : 'Algo ha fallado en la oficina. Mira la ventana de Órbita.' }))
    }
  })
  return { servidor, equipo, codigo, clave }
}
