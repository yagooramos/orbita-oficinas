// Para las IAs que abren un programa por cada tarea, como Codex o un comando propio. Las presenta a la oficina como
// una sesión continua: guarda lo hablado, pone en cola lo que llega a destiempo y cuenta cada paso.
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import { abrir, cerrar, limpio } from './programas.mjs'

const INTERRUMPIDO = '[Request interrupted by user]'

/** Abre el programa, le da la entrada y espera a que acabe. `linea` recibe cada línea; sin ella, `texto` recibe todo. */
export function ejecutar(programa, args, { cwd, env, entrada, senal, linea, texto }) {
  return new Promise((bien, mal) => {
    const hijo = abrir(programa, args, cwd, env)
    const parar = () => cerrar(hijo)
    let errores = ''
    senal.addEventListener('abort', parar, { once: true })
    hijo.stdin.on('error', () => {})
    hijo.stderr.setEncoding('utf8').on('data', (t) => (errores = (errores + t).slice(-3000)))
    hijo.stdout.setEncoding('utf8')
    if (linea)
      createInterface({ input: hijo.stdout }).on('line', (l) => {
        let m
        try {
          m = JSON.parse(l)
        } catch {
          return
        }
        if (m && typeof m === 'object') linea(m)
      })
    else hijo.stdout.on('data', texto)
    hijo.on('error', mal)
    hijo.on('close', (codigo) => {
      senal.removeEventListener('abort', parar)
      bien({ codigo, errores: limpio(errores).trim() })
    })
    if (senal.aborted) parar()
    hijo.stdin.end(entrada)
  })
}

/**
 * @param {{ historia: object, turno: Function }} partes `turno` hace una tarea y devuelve lo que haya que recordar
 *   (el hilo de Codex); si algo va mal, lanza un error con el motivo.
 */
export function porTurnos({ historia, turno }) {
  return function query({ prompt, options }) {
    const { cwd, resume, model, env, canUseTool } = options
    const id = resume ?? options.sessionId
    let modo = options.permissionMode
    let hilo = resume ? historia.meta(id).hilo : undefined
    let empezada = false,
      acabado = false,
      corte = null
    const cola = [],
      nuevos = []
    let despertarSalida = () => {},
      despertarTurno = () => {}
    const emitir = (m) => {
      cola.push({ session_id: id, parent_tool_use_id: null, uuid: randomUUID(), ...m })
      despertarSalida()
    }
    /** Lo que se dice y se guarda. */
    const anotar = (type, content, uuid = randomUUID(), mensaje = 'msg_' + randomUUID()) => {
      const message = type === 'assistant' ? { id: mensaje, role: type, content } : { role: type, content }
      try {
        historia.append(id, { type, uuid, timestamp: new Date().toISOString(), message })
      } catch (e) {
        console.error('No se ha podido guardar una conversación: ' + e.code)
      }
      return { type, message }
    }
    let aMedias = null,
      negados = []
    const voz = {
      /** Un trozo de lo que está diciendo. `cerrarTexto` lo da por dicho. */
      trozo(texto) {
        if (!aMedias) {
          aMedias = { id: 'msg_' + randomUUID(), texto: '' }
          emitir({ type: 'stream_event', event: { type: 'message_start', message: { id: aMedias.id } } })
          emitir({ type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'text' } } })
        }
        aMedias.texto += texto
        emitir({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: texto } } })
      },
      cerrarTexto() {
        if (aMedias?.texto.trim()) emitir(anotar('assistant', [{ type: 'text', text: aMedias.texto }], undefined, aMedias.id))
        aMedias = null
      },
      pedirPermiso: (...p) => canUseTool(...p),
      negar: (usoId) => void negados.push({ tool_use_id: usoId }),
      modoActual: () => modo,
      ponerModo(m) {
        modo = m
        emitir({ type: 'system', subtype: 'status', permissionMode: m })
      },
      decir: (texto) => emitir(anotar('assistant', [{ type: 'text', text: texto }])),
      usar(name, input, usoId = randomUUID()) {
        emitir(anotar('assistant', [{ type: 'tool_use', id: usoId, name, input }]))
        return usoId
      },
      resultado: (usoId, content, is_error = false) => emitir(anotar('user', [{ type: 'tool_result', tool_use_id: usoId, content, is_error }])),
    }

    async function unTurno() {
      const leidos = nuevos.splice(0)
      const texto = leidos.map((m) => m.texto).join('\n\n')
      const entradas = historia.messages(id)
      corte = new AbortController()
      const { signal } = corte
      if (!empezada) historia.begin(id, { cwd, model, hilo })
      empezada = true
      for (const m of leidos) anotar('user', m.texto, m.uuid)
      emitir({ type: 'system', subtype: 'messages_read', user_message_uuids: leidos.map((m) => m.uuid) })
      emitir({ type: 'system', subtype: 'init', cwd, model, permissionMode: modo })
      let error
      try {
        const nuevo = await turno({ texto, entradas, cwd, env, model, modo, hilo, senal: signal, ...voz })
        if (nuevo && nuevo !== hilo) historia.begin(id, { cwd, model, hilo: (hilo = nuevo) })
      } catch (e) {
        error = e.message
        if (e.olvidar) historia.begin(id, { cwd, model, hilo: (hilo = null) })
      }
      const parado = signal.aborted
      corte = null
      if (acabado) return
      if (parado) emitir(anotar('user', [{ type: 'text', text: INTERRUMPIDO }]))
      emitir({
        type: 'result',
        is_error: parado || !!error,
        errors: error && !parado ? [error] : [],
        permission_denials: negados.splice(0),
        ...(parado ? { terminal_reason: 'aborted_by_user' } : {}),
      })
    }
    ;(async () => {
      for await (const { uuid, message } of prompt) {
        nuevos.push({ uuid, texto: String(message.content) })
        despertarTurno()
      }
    })()
    ;(async () => {
      while (!acabado) {
        if (nuevos.length) await unTurno()
        else await new Promise((r) => (despertarTurno = r))
      }
    })()

    async function* mensajes() {
      for (;;) {
        if (cola.length) yield cola.shift()
        else if (acabado) return
        else await new Promise((r) => (despertarSalida = r))
      }
    }
    return Object.assign(mensajes(), {
      interrupt: async () => corte?.abort(),
      setPermissionMode: async (m) => void (modo = m),
      close() {
        acabado = true
        corte?.abort()
        despertarTurno()
        despertarSalida()
      },
    })
  }
}
