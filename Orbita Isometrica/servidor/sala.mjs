// La oficina por dentro: qué sesiones hay, qué hace cada una, qué te están pidiendo y con qué IA trabajan.
import { randomUUID } from 'node:crypto'
import { mkdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { Aviso } from './aviso.mjs'
import { crearConexion } from './conectar.mjs'
import { createConversations } from './conversacion.mjs'
import { crearExternas } from './externas.mjs'
import * as charlasClaude from './ias/charlas-claude.mjs'
import * as claude from './ias/claude.mjs'
import { crearCodex } from './ias/codex.mjs'
import { buscarGemini, crearGemini, modelosDeGemini } from './ias/gemini.mjs'
import { createHistory } from './ias/historial.mjs'
import { crearNvidia } from './ias/nvidia/index.js'
import { buscar, partes } from './ias/programas.mjs'
import { crearPropia, validarPropia } from './ias/propia.mjs'
import { crearMemoria } from './memoria.mjs'
import { createSessionManager } from './sesiones.mjs'
import { createPermissionStore } from './solicitudes.mjs'
import { baseName, doingOf, oneLine } from './tarjetas.mjs'

const LARGO = 100_000
const RECIENTES = 50
/** El principio de una conversación muy larga se queda en su archivo. */
const HISTORIA = 2000
/** El nombre de un modelo va en una orden: nada que pueda leerse como una opción. */
const MODELO = /^[a-z0-9][\w.:[\]/@-]{0,99}$/i
const ESTADOS = { starting: 'working', running: 'working', idle: 'idle', failed: 'failed' }
const MOTIVOS = {
  'unknown-session': 'Esa sesión ya no está.',
  'session-open': 'Esa conversación ya está abierta.',
  'session-ended': 'Esa sesión ha terminado.',
  'bad-mode': 'Ese modo no existe para esta IA.',
}
const esCarpeta = (ruta) => {
  try {
    return statSync(ruta).isDirectory()
  } catch {
    return false
  }
}

export function crearSala({ datos, cambio = () => {}, publicar = () => {}, habitual = join(homedir(), 'Orbita'), nvidiaAnterior, ajustesClaude }) {
  const memoria = crearMemoria(datos)
  const nvidia = crearNvidia({ raiz: datos.raiz, anterior: nvidiaAnterior })
  const conexion = crearConexion({ raiz: datos.raiz, ajustes: ajustesClaude })
  const historiaDe = (id) => createHistory({ dir: join(datos.raiz, 'conversaciones', id) })

  // ── Las IAs ──────────────────────────────────────────────────────────────
  const deHistoria = (h) => ({ listSessions: h.listSessions, getSessionInfo: h.getSessionInfo, getSessionMessages: h.getSessionMessages })
  function saberGemini(modelos) {
    if (!modelos.length || JSON.stringify(modelos) === JSON.stringify(memoria.modelos('gemini'))) return
    memoria.ponerModelos('gemini', modelos)
    cambio()
  }
  function armar() {
    const historiaCodex = historiaDe('codex'),
      historiaGemini = historiaDe('gemini')
    return [
      {
        id: 'claude', nombre: 'Claude', programa: 'claude', modos: ['ask', 'edits', 'plan', 'auto'],
        instalar: 'Instala Claude Code, ábrelo una vez en una terminal e inicia sesión.',
        query: claude.query, ...charlasClaude,
        modelos: () => memoria.modelos('claude') ?? claude.modelosDeClaude,
      },
      {
        id: 'codex', nombre: 'Codex', programa: 'codex', modos: ['read', 'edits'],
        instalar: 'Instala Codex, ábrelo una vez en una terminal e inicia sesión.',
        query: crearCodex(historiaCodex), ...deHistoria(historiaCodex), modelos: () => [],
      },
      {
        id: 'gemini', nombre: 'Gemini', hay: buscarGemini, modos: ['ask', 'edits', 'plan'],
        instalar: 'Instala Antigravity CLI de Google, abre una terminal y ejecuta: agy login',
        query: crearGemini(historiaGemini, { raiz: datos.raiz, alSaberModelos: saberGemini }), ...deHistoria(historiaGemini),
        modelos: () => memoria.modelos('gemini') ?? [],
      },
      {
        id: 'nvidia', nombre: 'NVIDIA', modos: ['ask', 'edits', 'plan'], instalar: 'Pega tu clave de NVIDIA.',
        query: nvidia.query, ...deHistoria(nvidia.historia), modelos: nvidia.modelos.list,
      },
      ...memoria.propias().map((p) => {
        const h = historiaDe(p.id)
        return { ...p, propia: true, programa: partes(p.comando)[0], modos: ['own'], instalar: 'No encuentro ese programa. Comprueba que se abre desde una terminal.', query: crearPropia(p, h), ...deHistoria(h), modelos: () => [] }
      }),
    ]
  }
  let ias = armar()
  let listas = {}
  const mirar = () => (listas = Object.fromEntries(ias.filter((i) => i.hay || i.programa).map((i) => [i.id, !!(i.hay ? i.hay() : buscar(i.programa))])))
  mirar()
  const lista = (ia) => (ia.id === 'nvidia' ? nvidia.hayClave() : listas[ia.id])
  const iaDe = (id) => {
    const ia = ias.find((i) => i.id === id)
    if (!ia) throw new Aviso('Esa IA ya no está en la lista. Elige otra.')
    return ia
  }

  // ── Lo que pasa en la sala ───────────────────────────────────────────────
  let actividad = datos.leer('actividad.json', []).filter((a) => a.quien)
  let porGuardar
  const guardarActividad = () => {
    clearTimeout(porGuardar)
    porGuardar = undefined
    datos.escribir('actividad.json', actividad)
  }
  /** `s` es una sesión de la terminal o de la oficina. */
  function anotar(s, texto, estado) {
    actividad = [{ id: randomUUID(), sesion: s.id ?? s.sessionId, quien: baseName(s.carpeta ?? s.cwd), texto, estado, hora: Date.now() }, ...actividad].slice(0, 200)
    porGuardar ??= setTimeout(guardarActividad, 500)
    cambio()
  }
  /** Lo que se ve de cada sesión de la oficina y no sabe el gestor. */
  const vistas = new Map()
  const vista = (id) => {
    if (!vistas.has(id)) vistas.set(id, { haciendo: '', ayudantes: [], encargos: [], turno: false, desde: Date.now() })
    return vistas.get(id)
  }

  const solicitudes = createPermissionStore({
    broadcast(ev) {
      if (ev.type === 'permission_request') {
        const p = ev.permission
        const texto = p.kind === 'question' ? 'Tiene una pregunta' : p.kind === 'plan' ? 'Tiene un plan listo' : 'Pide permiso: ' + p.summary
        anotar({ id: p.sessionId, carpeta: p.cwd }, texto, 'waiting')
      }
      cambio()
    },
  })
  const charlas = createConversations({ publish: publicar })
  const gestor = createSessionManager({
    queryOf: (ia) => iaDe(ia).query,
    store: solicitudes,
    onHook(d) {
      const v = vistas.get(d.session_id)
      if (!v || !d.agent_id || !d.agent_type) return
      if (d.hook_event_name === 'SubagentStart') v.ayudantes = [...v.ayudantes, { id: d.agent_id, tipo: oneLine(d.agent_type, 40), tarea: v.encargos.shift() }]
      if (d.hook_event_name === 'SubagentStop') v.ayudantes = v.ayudantes.filter((a) => a.id !== d.agent_id)
      cambio()
    },
    onMessage(id, m) {
      charlas.onMessage(id, m)
      const v = vista(id)
      if (m.type === 'system' && m.subtype === 'turn_wait') {
        v.turno = !!m.waiting
        cambio()
      }
      if (m.type === 'result') {
        Object.assign(v, { haciendo: '', turno: false, encargos: [] })
        anotar(gestor.get(id), m.is_error ? (/^aborted/.test(m.terminal_reason ?? '') ? 'Se ha parado' : 'No ha podido terminar') : 'Termina su turno', 'idle')
      }
      if (m.parent_tool_use_id || m.type !== 'assistant' || m.error) return
      for (const b of m.message.content) {
        if (b.type === 'tool_use') v.haciendo = doingOf(b.name, b.input)
        if (b.type !== 'tool_use' || (b.name !== 'Agent' && b.name !== 'Task')) continue
        // El ayudante puede llegar antes que el encargo.
        const tarea = oneLine(b.input?.description, 60)
        const sinTarea = v.ayudantes.find((a) => !a.tarea)
        if (sinTarea) v.ayudantes = v.ayudantes.map((a) => (a === sinTarea ? { ...a, tarea } : a))
        else v.encargos.push(tarea)
      }
      cambio()
    },
    onSent(id, { id: mensaje, text, queued }) {
      charlas.onSent(id, { id: mensaje, text, queued })
      anotar(gestor.get(id), (queued ? 'Le escribes: ' : 'Empieza: ') + oneLine(text, 90), 'working')
    },
    onChange(s) {
      charlas.onChange(s)
      if (s.state === 'closed') {
        vistas.delete(s.sessionId)
        memoria.cerrada(s.sessionId)
      } else {
        vista(s.sessionId)
        memoria.abierta(s)
        if (s.state === 'failed') {
          Object.assign(vista(s.sessionId), { haciendo: '', ayudantes: [], turno: false })
          anotar(s, 'Se ha detenido de repente', 'idle')
        }
      }
      cambio()
    },
    onModels: (ia, modelos) =>
      ia === 'claude' && memoria.ponerModelos(ia, modelos.map(({ value, displayName, description }) => ({ value, displayName, description }))),
  })
  const externas = crearExternas({ solicitudes, esPropia: (id) => !!gestor.get(id), cambio, anotar })

  /** Los avisos del gestor, con palabras. */
  async function conPalabras(hacer) {
    try {
      return await hacer()
    } catch (e) {
      if (MOTIVOS[e.code]) throw new Aviso(MOTIVOS[e.code])
      throw e
    }
  }

  // ── Las carpetas ─────────────────────────────────────────────────────────
  function carpetaBuena(texto) {
    const escrita = typeof texto === 'string' ? texto.trim().replace(/^"(.*)"$/, '$1').replace(/^~(?=$|[\\/])/, () => homedir()) : ''
    if (!isAbsolute(escrita)) throw new Aviso('Elige una carpeta con su ruta completa.')
    let ruta = resolve(escrita)
    if (ruta === habitual) mkdirSync(ruta, { recursive: true })
    if (!esCarpeta(ruta)) throw new Aviso('Esa carpeta no existe.')
    ruta = realpathSync.native(ruta)
    // Ni el disco entero ni la carpeta personal, ni donde Órbita guarda lo suyo.
    const casa = realpathSync.native(homedir()),
      propia = realpathSync.native(datos.raiz)
    const dentro = (hijo, padre) => {
      const r = relative(padre, hijo)
      return !r.startsWith('..') && !isAbsolute(r)
    }
    if (dirname(ruta) === ruta || dentro(casa, ruta) || dentro(propia, ruta) || dentro(ruta, propia))
      throw new Aviso('Es una carpeta demasiado amplia. Elige una de un proyecto concreto.')
    return ruta
  }
  const texto = (t) => {
    if (typeof t !== 'string' || !t.trim()) throw new Aviso('Escribe algo primero.')
    if (t.length > LARGO) throw new Aviso('Es demasiado largo: 100.000 caracteres como máximo.')
    return t
  }
  const abierta = (id) => externas.tiene(id) || (gestor.get(id) && gestor.get(id).state !== 'failed')

  // Se mira al abrir quién contesta hoy, sin hacer esperar a nadie.
  if (!memoria.quitada('nvidia')) nvidia.revisar().then(cambio, () => {})
  const mirarGemini = () => listas.gemini && !memoria.quitada('gemini') && !memoria.modelos('gemini') && modelosDeGemini().then(saberGemini, () => {})
  mirarGemini()
  try {
    conexion.alDia()
  } catch {}

  return {
    estado() {
      const pide = new Set()
      const pendientes = solicitudes.pending()
      for (const p of pendientes) pide.add(p.sessionId)
      const propias = gestor.list().map((s) => {
        const v = vista(s.sessionId)
        return {
          id: s.sessionId, ia: s.ia, carpeta: s.cwd, titulo: s.title, modo: s.mode, modelo: s.model, error: s.error,
          reemplaza: s.replaces, estado: ESTADOS[s.state], haciendo: v.haciendo, turno: v.turno, ayudantes: v.ayudantes, desde: v.desde,
        }
      })
      const deFuera = externas.lista().map(({ visto, ...s }) => s)
      return {
        habitual,
        ias: ias.map((i) => ({ id: i.id, nombre: i.nombre, lista: lista(i), modos: i.modos, modelos: i.modelos(), propia: !!i.propia, quitada: memoria.quitada(i.id), comando: i.comando, instalar: i.instalar })),
        nvidiaAnterior: nvidia.hayAnterior(),
        terminales: conexion.conectadas(),
        recientes: memoria.recientes(),
        sesiones: [...propias, ...deFuera].map((s) => (pide.has(s.id) ? { ...s, estado: 'waiting' } : s)),
        solicitudes: pendientes,
        actividad,
      }
    },
    async empezar({ ia: iaId, carpeta, tarea, modelo, modo, retomar, copia, confio } = {}) {
      const ia = iaDe(iaId)
      if (memoria.quitada(ia.id)) throw new Aviso('Esa IA ya no está en la lista. Elige otra.')
      if (!lista(ia)) throw new Aviso(ia.id === 'nvidia' ? 'Falta la clave de NVIDIA.' : `${ia.nombre} no está instalado. ${ia.instalar}`)
      if (!ia.modos.includes(modo)) throw new Aviso(MOTIVOS['bad-mode'])
      if (modelo && (typeof modelo !== 'string' || !MODELO.test(modelo))) throw new Aviso('Ese modelo no existe.')
      const prompt = retomar && !tarea ? '' : texto(tarea)
      const fork = copia === true
      let guardada
      if (retomar !== undefined) {
        if (fork && ia.id !== 'claude') throw new Aviso('Esa conversación no se puede copiar.')
        if (!fork && abierta(retomar)) throw new Aviso(MOTIVOS['session-open'])
        guardada = typeof retomar === 'string' ? await ia.getSessionInfo(retomar).catch(() => null) : null
        if (!guardada) throw new Aviso('Esa conversación ya no está en este ordenador.')
      }
      // Una conversación sigue en la carpeta a la que pertenece.
      const cwd = carpetaBuena(guardada?.cwd ?? carpeta)
      if (!memoria.confia(cwd) && confio !== true)
        throw new Aviso('La oficina aún no ha trabajado en esa carpeta.', { falta: 'confianza', carpeta: cwd })
      memoria.usar(cwd)
      const historia = guardada ? await ia.getSessionMessages(retomar) : []
      const compartida = [...externas.lista().map((s) => s.carpeta), ...gestor.list().filter((s) => s.state !== 'failed').map((s) => s.cwd)].some((c) => c && memoria.mismaCarpeta(c, cwd))
      if (guardada && !fork) charlas.forget(retomar)
      const model = ia.id === 'nvidia' ? nvidia.modelos.pick(modelo, guardada?.model) : modelo || undefined
      const { sessionId } = await conPalabras(() => gestor.start({ ia: ia.id, cwd, prompt, title: guardada?.summary, model, mode: modo, resume: retomar, fork }))
      charlas.load(sessionId, historia.slice(-HISTORIA))
      return { id: sessionId, compartida }
    },
    charla(id) {
      if (!gestor.get(id)) throw new Aviso(MOTIVOS['unknown-session'])
      return { items: charlas.items(id) }
    },
    escribir: (id, t) => conPalabras(() => gestor.send(id, texto(t))),
    parar: (id) => conPalabras(() => gestor.interrupt(id)),
    async modo(id, modo) {
      const s = gestor.get(id)
      if (s && !iaDe(s.ia).modos.includes(modo)) throw new Aviso(MOTIVOS['bad-mode'])
      await conPalabras(() => gestor.setMode(id, modo))
    },
    async despedir(id) {
      const s = gestor.get(id)
      if (s) anotar(s, 'Se va', 'idle')
      await conPalabras(() => gestor.close(id))
    },
    async recientes() {
      const antes = new Map(memoria.abiertas().map((a) => [a.id, a]))
      const todas = await Promise.all(
        ias.filter((ia) => !memoria.quitada(ia.id)).map(async (ia) => (await ia.listSessions({ limit: RECIENTES + gestor.list().length + externas.lista().length }).catch(() => [])).map((s) => ({ ...s, ia }))),
      )
      return todas
        .flat()
        .filter((s) => !abierta(s.sessionId))
        .sort((a, b) => antes.has(b.sessionId) - antes.has(a.sessionId) || b.lastModified - a.lastModified)
        .slice(0, RECIENTES)
        .map(({ sessionId, summary, cwd, lastModified, ia }) => {
          const a = antes.get(sessionId)
          return { id: sessionId, ia: ia.id, titulo: summary, carpeta: cwd, hora: lastModified, existe: esCarpeta(cwd), ...(a ? { abierta: true, modo: a.modo, modelo: a.modelo } : {}) }
        })
    },
    contestar(id, respuesta) {
      const r = solicitudes.decide(id, respuesta)
      if (r.error) throw new Aviso(r.code === 400 ? 'Falta contestar algo.' : 'Esa petición ya no está pendiente.')
    },
    async guardarClave(clave) {
      await nvidia.guardarClave(clave).catch((e) => { throw new Aviso(e.message) })
      cambio()
    },
    async traerNvidia() {
      if (!nvidia.hayAnterior()) throw new Aviso('No hay nada que traer de la Oficina NVIDIA.')
      await nvidia.traerAnterior().catch((e) => { throw new Aviso(e.message) })
      cambio()
    },
    olvidarClave() {
      nvidia.olvidarClave()
      cambio()
    },
    terminales(conectar) {
      if (conectar) conexion.conectar()
      else conexion.desconectar()
      cambio()
    },
    externas,
    guardarPropia(ia) {
      let nueva
      try {
        nueva = validarPropia(ia)
      } catch (e) {
        throw new Aviso(e.message)
      }
      const antes = memoria.propias()
      const i = antes.findIndex((p) => p.id === nueva.id)
      if (i < 0 && antes.length >= 20) throw new Aviso('Ya hay 20 IAs propias. Quita alguna.')
      memoria.ponerPropias(i < 0 ? [...antes, nueva] : antes.map((p, j) => (j === i ? nueva : p)))
      this.revisar()
      return nueva.id
    },
    /** Una propia se borra. Una de las preparadas se esconde, y se puede volver a poner. */
    quitarIa(id) {
      const ia = iaDe(id)
      if (gestor.list().some((s) => s.ia === id)) throw new Aviso('Hay una sesión abierta con esa IA. Despídela antes.')
      if (ia.propia) memoria.ponerPropias(memoria.propias().filter((p) => p.id !== id))
      else memoria.ponerQuitada(id, true)
      this.revisar()
    },
    ponerIa(id) {
      memoria.ponerQuitada(iaDe(id).id, false)
      this.revisar()
    },
    revisar() {
      ias = armar()
      mirar()
      mirarGemini()
      cambio()
    },
    async cerrar() {
      if (porGuardar) guardarActividad()
      await gestor.shutdown()
    },
  }
}
