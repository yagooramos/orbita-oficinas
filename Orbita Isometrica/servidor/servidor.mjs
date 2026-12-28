// La página y su API. Solo para este ordenador y solo para quien ha abierto la oficina.
import { createReadStream, readdirSync, realpathSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { Aviso } from './aviso.mjs'
import { crearSala } from './sala.mjs'

const igual = (a, b) => {
  const h = (t) => createHash('sha256').update(String(t)).digest()
  return timingSafeEqual(h(a), h(b))
}
const politica =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const puerta = `<!doctype html><html lang="es"><meta charset="utf-8"><title>Órbita</title><body style="margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#0c0f23;color:#f5f4ff;font:18px/1.5 sans-serif"><h1>Tu oficina está cerrada con llave</h1><p>Ábrela con doble clic en <b>Orbita.cmd</b>, o con <code>npm start</code>.</p>`
const guardables = ['office', 'library', 'prefs']

export function crearServidor({ datos, pagina, ...ajustes }) {
  let clave = datos.leer('clave.json', '')
  if (typeof clave !== 'string' || clave.length < 32) datos.escribir('clave.json', (clave = randomBytes(32).toString('hex')))
  const codigos = new Map()
  const oyentes = new Set()
  const difundir = (tipo, valor) => {
    const texto = `event: ${tipo}\ndata: ${JSON.stringify(valor)}\n\n`
    for (const r of oyentes) r.write(texto)
  }
  let aviso
  // Varios cambios seguidos salen en un solo envío.
  const cambio = () => {
    aviso ??= setTimeout(() => {
      aviso = undefined
      if (oyentes.size) difundir('estado', sala.estado())
    }, 60)
  }
  const sala = crearSala({ datos, cambio, publicar: (ev) => difundir('charla', ev), ...ajustes })
  const codigo = () => {
    const c = randomBytes(18).toString('hex')
    codigos.set(c, Date.now() + 60000)
    return c
  }

  async function leer(req, tope = 24e6) {
    const trozos = []
    let largo = 0
    for await (const t of req) {
      if ((largo += t.length) > tope) throw new Aviso('Es demasiado grande.')
      trozos.push(t)
    }
    return Buffer.concat(trozos).toString('utf8')
  }
  async function cuerpo(req) {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Aviso('Petición no válida.')
    let valor
    try {
      valor = JSON.parse(await leer(req))
    } catch (e) {
      if (e instanceof Aviso) throw e
    }
    if (!valor || typeof valor !== 'object') throw new Aviso('Petición no válida.')
    return valor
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
    const pide = [req.method, que, ...(id ? [':id'] : []), ...(accion ? [accion] : [])].join(' ')
    if (pide === 'GET estado')
      return json({ ...sala.estado(), guardado: Object.fromEntries(guardables.map((k) => [k, datos.leer(k + '.json', null)])) })
    if (pide === 'GET eventos') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' })
      res.write('event: estado\ndata: ' + JSON.stringify(sala.estado()) + '\n\n')
      const latido = setInterval(() => res.write(': \n\n'), 25000)
      oyentes.add(res)
      return res.on('close', () => {
        clearInterval(latido)
        oyentes.delete(res)
      })
    }
    if (pide === 'GET recientes') return json({ sesiones: await sala.recientes() })
    if (pide === 'GET sesiones :id') return json(sala.charla(id))
    if (req.method === 'GET') return res.writeHead(404).end()
    const valor = await cuerpo(req)
    if (pide === 'PUT guardado :id' && guardables.includes(id)) return json(datos.escribir(id + '.json', valor))
    if (pide === 'POST sesiones') return json(await sala.empezar(valor))
    if (pide === 'POST sesiones :id mensaje') return json(await sala.escribir(id, valor.texto))
    if (pide === 'POST sesiones :id parar') return json(await sala.parar(id))
    if (pide === 'POST sesiones :id modo') return json(await sala.modo(id, valor.modo))
    if (pide === 'DELETE sesiones :id') return json(await sala.despedir(id))
    if (pide === 'POST solicitudes :id') return json(sala.contestar(id, valor))
    if (pide === 'POST carpetas') return json(carpetas(valor.ruta))
    if (pide === 'POST revisar') return json(sala.revisar())
    if (pide === 'POST ias') return json({ id: sala.guardarPropia(valor) })
    if (pide === 'DELETE ias :id') return json(sala.quitarIa(id))
    if (pide === 'POST ias :id poner') return json(sala.ponerIa(id))
    if (pide === 'POST nvidia') return json(await sala.guardarClave(valor.clave))
    if (pide === 'POST nvidia :id' && id === 'anterior') return json(await sala.traerNvidia())
    if (pide === 'DELETE nvidia') return json(sala.olvidarClave())
    if (pide === 'POST terminales') return json(sala.terminales(valor.conectar === true))
    res.writeHead(404).end()
  }

  /** El aviso de una terminal, firmado con la clave de la oficina. La respuesta va firmada también. */
  async function gancho(req, res) {
    const { firma, hora } = { firma: req.headers['x-orbita-firma'], hora: Number(req.headers['x-orbita-hora']) }
    if (req.method !== 'POST' || req.headers.origin || !firma || !(Math.abs(Date.now() - hora) < 60000)) return res.writeHead(403).end()
    const firmar = (t) => createHmac('sha256', clave).update(t).digest('hex')
    const texto = await leer(req)
    if (!igual(firma, firmar(`terminal\n${hora}\n${texto}`))) return res.writeHead(403).end()
    const { aviso: dicho, espera, numero } = JSON.parse(texto)
    let respuesta = {}
    if (typeof espera === 'string') {
      // Si la terminal cuelga, es que ya se contestó allí.
      const colgar = () => res.writableEnded || sala.externas.abandona(espera)
      res.on('close', colgar)
      respuesta = await sala.externas.espera(espera, 20000)
    } else if (dicho && typeof dicho === 'object') respuesta = { espera: sala.externas.llega(dicho) }
    if (res.destroyed) return
    const salida = JSON.stringify(respuesta)
    res.writeHead(200, { 'Content-Type': 'application/json', 'x-orbita-firma': firmar(`oficina\n${numero}\n${salida}`) })
    res.end(salida)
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
      if (req.url === '/gancho') return await gancho(req, res)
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
      res.end(JSON.stringify(e instanceof Aviso ? { error: e.message, ...e.datos } : { error: 'Algo ha fallado en la oficina. Mira la ventana de Órbita.' }))
    }
  })
  return { servidor, sala, codigo, clave }
}
