// Gemini, con Antigravity CLI (`agy`) y su propio inicio de sesión. Se le habla por ACP, el protocolo que usan los
// editores: así puede parar a pedir permiso, preguntar y enseñar su plan.
import { mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { ejecutar, porTurnos } from './por-turnos.mjs'
import { abrir, buscar, cerrar, corto, limpio } from './programas.mjs'

const DATOS_AGY = join(homedir(), '.gemini', 'antigravity-cli')
const MODOS = { default: 'default', acceptEdits: 'accept-edits', plan: 'plan' }
const NO = 'La persona ha dicho que no.'
const SIGUE = 'Sigue planificando.'

/** Recién instalado, su carpeta puede no estar aún en el PATH de la oficina. */
export const buscarGemini = () =>
  buscar('agy') ??
  buscar(process.platform === 'win32' ? join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'agy', 'bin', 'agy.exe') : join(homedir(), '.local', 'bin', 'agy'))

/** Los modelos de la cuenta, o nada si no se pueden saber. */
export async function modelosDeGemini() {
  const programa = buscarGemini()
  if (!programa) return []
  let salida = ''
  await ejecutar(programa, ['models'], { cwd: homedir(), entrada: '', senal: AbortSignal.timeout(30000), texto: (t) => (salida += t) })
  return salida.split(/\r?\n/).flatMap((l) => {
    const [value, displayName] = l.split('\t')
    return displayName && /^[a-z0-9][\w.-]*$/i.test(value) ? [{ value, displayName: displayName.trim() }] : []
  })
}

/** La ruta de verdad, también si el archivo aún no existe. */
function real(ruta) {
  try {
    return realpathSync.native(ruta)
  } catch {
    const padre = dirname(ruta)
    return padre === ruta ? ruta : join(real(padre), basename(ruta))
  }
}
function dentro(ruta, carpeta) {
  const r = relative(real(carpeta), real(resolve(carpeta, ruta)))
  return !!r && !r.startsWith('..') && !isAbsolute(r)
}

/** Lo que usa Gemini, con los nombres que la oficina ya sabe enseñar. */
function herramienta({ name, title, kind, rawInput = {}, content = [], locations = [] }) {
  const i = rawInput,
    ruta = i.Path ?? i.AbsolutePath ?? locations[0]?.path
  if (name === 'run_command' && typeof i.CommandLine === 'string') return ['Bash', { command: i.CommandLine }]
  if (name === 'write_file' && typeof i.Content === 'string') return ['Write', { file_path: ruta, content: i.Content }]
  if (name === 'edit_file' && typeof i.Target === 'string' && typeof i.Replacement === 'string')
    return ['Edit', { file_path: ruta, old_string: i.Target, new_string: i.Replacement, ...(i.AllowMultiple === true ? { replace_all: true } : {}) }]
  if (kind === 'read' && ruta) return ['Read', { file_path: ruta }]
  const cambios = content.filter((c) => c.type === 'diff')
  if (cambios.length && ruta) return ['MultiEdit', { file_path: ruta, edits: cambios.map((c) => ({ old_string: c.oldText ?? '', new_string: c.newText })) }]
  return [name ?? title ?? 'Herramienta', i]
}
const textoDe = (u) => (u.content ?? []).flatMap((c) => (c.type === 'content' && c.content?.type === 'text' ? [c.content.text] : [])).join('\n')

export function crearGemini(historia, { raiz, alSaberModelos = () => {} }) {
  const propia = join(raiz, 'gemini')
  rmSync(join(propia, 'log'), { recursive: true, force: true })
  /** Tus reglas de Antigravity siguen valiendo. Aquí, además, escribir siempre pasa por la oficina. */
  function ajustes() {
    let tuyos = {}
    try {
      tuyos = JSON.parse(readFileSync(join(DATOS_AGY, 'settings.json'), 'utf8')) ?? {}
    } catch {}
    const reglas = tuyos.permissions ?? {}
    const todos = {
      ...tuyos,
      agentMode: '',
      toolPermission: tuyos.toolPermission === 'strict' ? 'strict' : 'request-review',
      permissions: { ...reglas, ask: [...(Array.isArray(reglas.ask) ? reglas.ask : []), 'write_file(*)'] },
    }
    mkdirSync(propia, { recursive: true, mode: 0o700 })
    writeFileSync(join(propia, 'settings.json'), JSON.stringify(todos, null, 2), { mode: 0o600 })
    return relative(DATOS_AGY, propia)
  }

  async function turno({ texto, cwd, env, model, modoActual, ponerModo, hilo, senal, trozo, cerrarTexto, usar, resultado, negar, pedirPermiso }) {
    const programa = buscarGemini()
    if (!programa) throw new Error('Gemini no está instalado en este ordenador.')
    const hijo = abrir(programa, ['acp', '--cli_dir_name', ajustes()], cwd, env)
    let numero = 0,
      errores = '',
      mensaje,
      sesion = hilo,
      cerrado = null,
      plan = null,
      preguntas = null,
      motivo = ''
    const esperas = new Map(),
      usos = new Map(),
      negadas = new Set(),
      preguntadas = new Set()
    const di = (m) => hijo.stdin.writable && hijo.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n')
    const pide = (method, params) =>
      new Promise((bien, mal) => {
        if (cerrado) return mal(cerrado)
        esperas.set(++numero, { bien, mal })
        di({ id: numero, method, params })
      })

    async function permiso(id, llamada) {
      const responde = (si) => {
        const o = llamada.options.find((x) => x.kind === (si ? 'allow_once' : 'reject_once'))
        di({ id, result: { outcome: o ? { outcome: 'selected', optionId: o.optionId } : { outcome: 'cancelled' } } })
      }
      const t = llamada.toolCall
      const [nombre, entrada] = herramienta(t)
      const escribe = t.kind === 'edit' || ['Write', 'Edit', 'MultiEdit'].includes(nombre)
      // Sus notas y sus planes los guarda en su propia carpeta.
      if (escribe && entrada.file_path && dentro(entrada.file_path, join(DATOS_AGY, 'brain', sesion))) return responde(true)
      const uso = apuntar(t)
      if (escribe && modoActual() === 'plan') {
        negadas.add(t.toolCallId)
        negar(uso)
        motivo = 'Aún no cambies nada: termina el plan y espera a que lo apruebe.'
        return responde(false)
      }
      if (escribe && modoActual() === 'acceptEdits' && entrada.file_path && dentro(entrada.file_path, cwd)) return responde(true)
      const d = await pedirPermiso(nombre, entrada, { signal: senal, suggestions: [], toolUseID: uso }).catch(() => ({ behavior: 'deny' }))
      if (senal.aborted) return
      if (d.behavior !== 'allow') {
        negadas.add(t.toolCallId)
        negar(uso)
        if (d.message && d.message !== NO) motivo = d.message
      }
      responde(d.behavior === 'allow')
    }
    /** Una herramienta se cuenta una sola vez, aunque llegue por varios avisos. */
    function apuntar(t) {
      if (!usos.has(t.toolCallId)) {
        cerrarTexto()
        const [nombre, entrada] = herramienta(t)
        usos.set(t.toolCallId, { id: usar(nombre, entrada), hecho: false })
      }
      return usos.get(t.toolCallId).id
    }
    function novedad(u) {
      if (u.sessionUpdate === 'agent_message_chunk') {
        // Sin número de mensaje es la pregunta escrita, que ya se enseña como tarjeta.
        if (u.content?.type !== 'text' || (preguntas && !u.messageId)) return
        if (u.messageId !== mensaje) cerrarTexto()
        mensaje = u.messageId
        trozo(u.content.text)
      } else if (u.sessionUpdate === 'tool_call' || u.sessionUpdate === 'tool_call_update') {
        if (u.name === 'ask_question') {
          // El turno siguiente vuelve a nombrar la pregunta ya contestada.
          if (!preguntadas.has(u.toolCallId) && u.rawInput?.questions?.length) preguntas = u.rawInput.questions
          preguntadas.add(u.toolCallId)
          return
        }
        if (u.rawInput?.ArtifactMetadata) {
          if (u.rawInput.ArtifactMetadata.RequestFeedback && u.rawInput.Content) plan = u.rawInput.Content
          return
        }
        const uso = apuntar(u)
        const visto = usos.get(u.toolCallId)
        if (visto.hecho || !['completed', 'failed'].includes(u.status)) return
        visto.hecho = true
        const mal = u.status === 'failed'
        resultado(uso, negadas.has(u.toolCallId) ? NO : textoDe(u), mal)
      }
    }

    hijo.stdin.on('error', () => {})
    hijo.stderr.setEncoding('utf8').on('data', (t) => (errores = (errores + limpio(t)).slice(-2000)))
    const final = new Promise((listo) => {
      const acabar = (e) => {
        cerrado ??= e
        for (const { mal } of esperas.values()) mal(cerrado)
        esperas.clear()
        listo()
      }
      hijo.on('error', acabar)
      hijo.on('close', (codigo) => acabar(new Error(errores.trim() || `Gemini se cerró antes de terminar (código ${codigo}).`)))
    })
    createInterface({ input: hijo.stdout.setEncoding('utf8') }).on('line', (l) => {
      let m
      try {
        m = JSON.parse(l)
      } catch {
        return
      }
      if (m.method === 'session/update') novedad(m.params.update)
      else if (m.method === 'session/request_permission') permiso(m.id, m.params)
      else if (m.method && m.id !== undefined) di({ id: m.id, error: { code: -32601, message: 'No disponible en Órbita' } })
      else if (esperas.has(m.id)) {
        const { bien, mal } = esperas.get(m.id)
        esperas.delete(m.id)
        if (m.error) mal(Object.assign(new Error(m.error.message), { codigo: m.error.code }))
        else bien(m.result ?? {})
      }
    })
    let prisa
    const parar = () => {
      di({ method: 'session/cancel', params: { sessionId: sesion } })
      prisa = setTimeout(() => cerrar(hijo), 2000)
    }
    senal.addEventListener('abort', parar, { once: true })
    try {
      await pide('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'orbita', version: '1' } })
      const donde = { cwd, mcpServers: [] }
      let abierta
      if (hilo)
        abierta = await pide('session/resume', { sessionId: hilo, ...donde }).catch((e) => {
          if (!/failed to read session|not found/i.test(e.message)) throw e
          throw Object.assign(new Error('Gemini ya no guarda esta conversación. Repite el mensaje y empezará de nuevo.'), { olvidar: true })
        })
      else sesion = (abierta = await pide('session/new', donde)).sessionId
      const lista = abierta.models?.availableModels
      if (lista?.length) alSaberModelos(lista.map((x) => ({ value: x.modelId, displayName: x.name })))
      if (model) await pide('session/set_model', { sessionId: sesion, modelId: model })

      let peticion = texto
      while (peticion && !senal.aborted) {
        plan = preguntas = null
        motivo = ''
        await pide('session/set_mode', { sessionId: sesion, modeId: MODOS[modoActual()] })
        const { stopReason } = await pide('session/prompt', { sessionId: sesion, prompt: [{ type: 'text', text: peticion }] })
        cerrarTexto()
        peticion = ''
        if (senal.aborted || stopReason === 'cancelled') break
        if (preguntas) peticion = await preguntar()
        else if (plan && modoActual() === 'plan') peticion = await aprobar()
        // Al decir que no, Gemini se calla. Si hubo un motivo, tiene que saberlo.
        else if (motivo) peticion = 'No te he dado permiso. ' + motivo
      }
    } catch (e) {
      if (senal.aborted) return sesion
      if (/auth|log ?in|sign ?in|credential/i.test(e.message)) throw new Error('Gemini pide iniciar sesión. Abre una terminal y ejecuta: agy login')
      throw Object.assign(new Error(corto(e.message, 600)), { olvidar: e.olvidar })
    } finally {
      clearTimeout(prisa)
      senal.removeEventListener('abort', parar)
      cerrarTexto()
      cerrar(hijo)
      await final
    }
    return sesion

    async function preguntar() {
      const questions = preguntas.slice(0, 4).map((q) => ({
        question: String(q.question), header: '', multiSelect: q.is_multi_select === true,
        options: (q.options ?? []).map((o) => ({ label: String(o?.label ?? o), description: '' })),
      }))
      const uso = usar('AskUserQuestion', { questions })
      const d = await pedirPermiso('AskUserQuestion', { questions }, { signal: senal, suggestions: [], toolUseID: uso })
      if (senal.aborted) return ''
      if (d.behavior !== 'allow') return negar(uso), resultado(uso, NO, true), 'Prefiero no contestar. Sigue con lo que te parezca mejor.'
      const dicho = Object.entries(d.updatedInput.answers).map(([q, a]) => `${q} ${a}`).join('\n')
      resultado(uso, dicho)
      return dicho
    }
    async function aprobar() {
      const uso = usar('ExitPlanMode', { plan })
      const d = await pedirPermiso('ExitPlanMode', { plan }, { signal: senal, suggestions: [], toolUseID: uso })
      if (senal.aborted) return ''
      if (d.behavior !== 'allow') return negar(uso), resultado(uso, d.message ?? SIGUE, true), d.message && d.message !== SIGUE ? 'Cambia el plan: ' + d.message : ''
      resultado(uso, 'Aprobado')
      ponerModo('default')
      return 'Apruebo el plan. Hazlo.'
    }
  }
  return porTurnos({ historia, turno })
}
