// Cómo se encuentra, se arranca y se entiende cada IA.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, delimiter, dirname, extname, isAbsolute, join } from 'node:path'
import { createInterface } from 'node:readline'

const windows = process.platform === 'win32'
const esArchivo = (ruta) => {
  try {
    return statSync(ruta).isFile()
  } catch {
    return false
  }
}

/** Los .cmd de npm solo envuelven otro programa. Se abre ese, para no pasar nunca por el intérprete de órdenes. */
function detras(cmd) {
  const linea = readFileSync(cmd, 'utf8').match(/"%(?:~dp0|dp0%)\\?([^"]+)"\s+%\*/)
  const destino = linea && join(dirname(cmd), linea[1])
  if (!destino || !esArchivo(destino)) return null
  if (/\.(exe|com)$/i.test(destino)) return { archivo: destino, previos: [] }
  const esNode = /\.[cm]?js$/i.test(destino) || /^#!.*\bnode\b/.test(readFileSync(destino, 'utf8').slice(0, 200))
  return esNode ? { archivo: process.execPath, previos: [destino] } : null
}

/** Busca un programa en el PATH, nunca en la carpeta de trabajo. */
export function buscar(nombre, entorno = process.env) {
  const camino = entorno.PATH ?? entorno.Path ?? ''
  const bases = isAbsolute(nombre)
    ? [nombre]
    : /[\\/]/.test(nombre)
      ? []
      : camino.split(delimiter).filter(isAbsolute).map((d) => join(d, nombre))
  for (const base of bases) {
    const formas = !windows || extname(base) ? [base] : []
    if (windows) formas.push(base + '.exe', base + '.com', base + '.cmd', base + '.bat')
    for (const ruta of formas) {
      if (!esArchivo(ruta)) continue
      if (/\.(cmd|bat)$/i.test(ruta)) {
        const real = detras(ruta)
        if (real) return real
      } else if (!windows || /\.(exe|com)$/i.test(ruta)) return { archivo: ruta, previos: [] }
      else if (/\.[cm]?js$/i.test(ruta)) return { archivo: process.execPath, previos: [ruta] }
    }
  }
  return null
}

/** Separa una línea de comando en partes, respetando las comillas. Las barras de Windows se conservan. */
export function partes(linea) {
  const lista = []
  let actual = null,
    comilla = ''
  for (const c of linea) {
    if (comilla) {
      if (c === comilla) comilla = ''
      else actual += c
    } else if (c === '"' || c === "'") {
      comilla = c
      actual ??= ''
    } else if (/\s/.test(c)) {
      if (actual !== null) lista.push(actual)
      actual = null
    } else actual = (actual ?? '') + c
  }
  if (comilla) throw new Error('Falta cerrar unas comillas en el comando.')
  if (actual !== null) lista.push(actual)
  return lista
}

function entornoLimpio() {
  const env = { ...process.env, NO_COLOR: '1' }
  // Si la oficina se abrió desde una terminal de Claude, sus agentes no deben parecer parte de ella.
  for (const k of ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SSE_PORT', 'CLAUDE_CODE_SESSION_ID', 'FORCE_COLOR'])
    delete env[k]
  return env
}

function abrir({ archivo, previos }, argumentos, carpeta) {
  return spawn(archivo, [...previos, ...argumentos], {
    cwd: carpeta,
    env: entornoLimpio(),
    windowsHide: true,
    detached: !windows,
    stdio: 'pipe',
  })
}
/** Cierra el programa y todo lo que él haya abierto. */
function cerrar(hijo) {
  if (!hijo.pid || hijo.exitCode !== null || hijo.signalCode) return
  if (windows) spawn('taskkill', ['/pid', String(hijo.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => hijo.kill())
  else
    try {
      process.kill(-hijo.pid, 'SIGKILL')
    } catch {
      hijo.kill('SIGKILL')
    }
}

/** Lo común a todas: un proceso por tarea, que avisa una sola vez de que ha terminado. */
function lanzar(programa, argumentos, carpeta, avisar, { linea, texto, final }) {
  const hijo = abrir(programa, argumentos, carpeta)
  let errores = '',
    fallo = '',
    cerrado = false
  const fin = (error) => {
    if (cerrado) return
    cerrado = true
    avisar({ tipo: 'fin', error })
  }
  hijo.stdin.on('error', () => {})
  hijo.stderr.setEncoding('utf8').on('data', (t) => (errores = (errores + t).slice(-3000)))
  hijo.stdout.setEncoding('utf8')
  if (texto) hijo.stdout.on('data', texto)
  else
    createInterface({ input: hijo.stdout }).on('line', (l) => {
      let mensaje
      try {
        mensaje = JSON.parse(l)
      } catch {
        return
      }
      if (mensaje && typeof mensaje === 'object') linea(mensaje)
    })
  hijo.on('error', (e) => fin('No se ha podido abrir: ' + e.message))
  hijo.on('close', (codigo) => {
    // null: terminó bien, aunque después se le haya cerrado a la fuerza.
    const propio = final()
    fin(fallo || propio || (propio !== null && codigo ? limpio(errores).trim() || 'Se cerró con el código ' + codigo + '.' : undefined))
  })
  return { hijo, fallar: (m) => (fallo ||= m), parar: () => cerrar(hijo) }
}
const limpio = (t) => t.replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\))/g, '').replace(/\r(?!\n)/g, '\n')
const corto = (t, n = 160) => {
  const s = String(t ?? '').replace(/\s+/g, ' ').trim()
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

function pasoDeClaude(nombre, e = {}) {
  const archivo = e.file_path || e.notebook_path || e.path
  if (nombre === 'Bash' || nombre === 'PowerShell') return 'Ejecutar: ' + corto(e.command)
  if (nombre === 'Read') return 'Leer ' + basename(String(archivo ?? 'un archivo'))
  if (nombre === 'Write') return 'Crear ' + basename(String(archivo ?? 'un archivo'))
  if (nombre === 'Edit' || nombre === 'NotebookEdit') return 'Cambiar ' + basename(String(archivo ?? 'un archivo'))
  if (nombre === 'Glob' || nombre === 'Grep') return 'Buscar ' + corto(e.pattern, 80)
  if (nombre === 'WebFetch') return 'Abrir ' + corto(e.url)
  if (nombre === 'WebSearch') return 'Buscar en internet: ' + corto(e.query)
  if (nombre === 'Task' || nombre === 'Agent') return 'Pedir ayuda: ' + corto(e.description)
  if (nombre === 'TodoWrite' || /^Task[A-Z]/.test(nombre)) return 'Organizar los pasos'
  return 'Usar ' + nombre
}
/** Lo que se va a aprobar, entero: nadie debe permitir algo que no ha podido leer. */
const detalleDe = (nombre, e = {}) =>
  nombre === 'Bash' || nombre === 'PowerShell' ? String(e.command ?? '') : JSON.stringify(e, null, 2)

const claude = {
  id: 'claude',
  nombre: 'Claude',
  programa: 'claude',
  recuerda: true,
  instalar: 'Instala Claude Code, ábrelo una vez en una terminal e inicia sesión.',
  iniciar({ programa, texto, sesion, carpeta, permiso, presentacion }, avisar) {
    const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose']
    args.push('--permission-prompt-tool', 'stdio', '--append-system-prompt', presentacion)
    if (permiso === 'editar')
      args.push('--permission-mode', 'acceptEdits', '--disallowed-tools', 'AskUserQuestion,EnterPlanMode,ExitPlanMode')
    else args.push('--permission-mode', 'default', '--tools', 'Read,Glob,Grep,WebFetch,WebSearch', '--strict-mcp-config')
    if (sesion) args.push('--resume', sesion)
    const pendientes = new Map()
    let terminado = false
    const enviar = (m) => tarea.hijo.stdin.writable && tarea.hijo.stdin.write(JSON.stringify(m) + '\n')
    const contestar = (request_id, response) =>
      enviar({ type: 'control_response', response: { subtype: 'success', request_id, response } })
    const tarea = lanzar(programa, args, carpeta, avisar, {
      linea(m) {
        if (m.type === 'system' && m.subtype === 'init') avisar({ tipo: 'sesion', id: m.session_id })
        else if (m.type === 'assistant' && !m.error)
          for (const b of m.message?.content ?? []) {
            if (b.type === 'text' && b.text.trim() && !m.parent_tool_use_id) avisar({ tipo: 'texto', texto: b.text })
            else if (b.type === 'tool_use') avisar({ tipo: 'paso', texto: pasoDeClaude(b.name, b.input) })
          }
        else if (m.type === 'control_request' && m.request?.subtype === 'can_use_tool') {
          const { tool_name: nombre, input } = m.request
          pendientes.set(m.request_id, input)
          avisar({ tipo: 'permiso', id: m.request_id, titulo: pasoDeClaude(nombre, input), detalle: detalleDe(nombre, input) })
        } else if (m.type === 'control_request')
          enviar({ type: 'control_response', response: { subtype: 'error', request_id: m.request_id, error: 'No disponible en Órbita' } })
        else if (m.type === 'control_cancel_request' && pendientes.delete(m.request_id))
          avisar({ tipo: 'permiso-fuera', id: m.request_id })
        else if (m.type === 'result') {
          terminado = true
          if (m.is_error) tarea.fallar(corto(m.result || m.errors?.join(' ') || 'Claude no ha podido terminar.', 600))
          tarea.hijo.stdin.end()
          setTimeout(tarea.parar, 8000).unref()
        }
      },
      final: () => (terminado ? null : 'Claude se cerró antes de terminar.'),
    })
    enviar({ type: 'user', message: { role: 'user', content: texto } })
    return {
      responder(id, permitir) {
        if (!pendientes.has(id)) return
        const input = pendientes.get(id)
        pendientes.delete(id)
        contestar(id, permitir ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: 'La persona ha dicho que no.' })
      },
      parar() {
        enviar({ type: 'control_request', request_id: randomUUID(), request: { subtype: 'interrupt' } })
        setTimeout(tarea.parar, 2500).unref()
      },
      matar: tarea.parar,
    }
  },
}

/** De los ajustes de Codex solo se toman el modelo y el límite de Windows. Sus conectores funcionan fuera de ese límite y no se cargan. */
function gustosDeCodex() {
  const args = []
  let toml = ''
  try {
    toml = readFileSync(join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml'), 'utf8')
  } catch {}
  const [raiz] = toml.split(/^\s*\[/m)
  for (const k of ['model', 'model_reasoning_effort']) {
    const v = raiz.match(new RegExp('^' + k + '\\s*=\\s*"([\\w.:/-]+)"', 'm'))?.[1]
    if (v) args.push('-c', `${k}="${v}"`)
  }
  if (windows) {
    const v = toml.match(/^\[windows\][^[]*?^sandbox\s*=\s*"(elevated|unelevated)"/m)?.[1] ?? 'unelevated'
    args.push('-c', `windows.sandbox="${v}"`)
  }
  return args
}
const codex = {
  id: 'codex',
  nombre: 'Codex',
  programa: 'codex',
  recuerda: true,
  instalar: 'Instala Codex, ábrelo una vez en una terminal e inicia sesión.',
  iniciar({ programa, texto, sesion, carpeta, permiso, presentacion }, avisar) {
    const limite = permiso === 'editar' ? 'workspace-write' : 'read-only'
    const args = ['exec', ...(sesion ? ['resume'] : []), '--json', '--skip-git-repo-check', '--ignore-user-config']
    args.push('-c', `sandbox_mode="${limite}"`, '-c', 'approval_policy="never"', ...gustosDeCodex())
    if (sesion) args.push(sesion)
    args.push('-')
    let terminado = false
    const tarea = lanzar(programa, args, carpeta, avisar, {
      linea(m) {
        const it = m.item
        if (m.type === 'thread.started') avisar({ tipo: 'sesion', id: m.thread_id })
        else if (m.type === 'turn.completed') terminado = true
        else if (m.type === 'turn.failed') tarea.fallar(corto(m.error?.message || 'Codex no ha podido terminar.', 600))
        else if (m.type === 'item.started' && it?.type === 'command_execution') avisar({ tipo: 'paso', texto: 'Ejecutar: ' + corto(it.command) })
        else if (m.type === 'item.completed') {
          if (it?.type === 'agent_message' && it.text?.trim()) avisar({ tipo: 'texto', texto: it.text })
          else if (it?.type === 'file_change')
            avisar({ tipo: 'paso', texto: 'Cambiar ' + corto((it.changes ?? []).map((c) => basename(c.path)).join(', ')) })
          else if (it?.type === 'web_search') avisar({ tipo: 'paso', texto: 'Buscar en internet: ' + corto(it.query) })
        }
      },
      final: () => (terminado ? null : 'Codex se cerró antes de terminar.'),
    })
    tarea.hijo.stdin.end(sesion ? texto : presentacion + '\n\n' + texto)
    return { responder() {}, parar: tarea.parar, matar: tarea.parar }
  },
}

/** Cualquier otra IA: su comando recibe la tarea donde ponga {tarea} o, si no lo pone, por la entrada. */
const propia = ({ id, nombre, comando }) => ({
  id,
  nombre,
  comando,
  propia: true,
  programa: partes(comando)[0],
  instalar: 'No encuentro ese programa. Comprueba que se abre desde una terminal.',
  iniciar({ programa, texto, historial, carpeta, presentacion }, avisar) {
    const [, ...argumentos] = partes(comando)
    // Estos comandos no recuerdan nada: se les cuenta lo último que se habló.
    const antes = historial
      .map((m) => (m.de === 'tu' ? 'Persona: ' : 'Tú: ') + m.texto)
      .join('\n\n')
      .slice(-8000)
    const peticion = presentacion + (antes ? '\n\nConversación anterior:\n' + antes : '') + '\n\nTarea:\n' + texto
    const enComando = argumentos.some((a) => a.includes('{tarea}'))
    let salida = ''
    const tarea = lanzar(programa, argumentos.map((a) => a.replaceAll('{tarea}', () => peticion)), carpeta, avisar, {
      texto: (t) => (salida = (salida + t).slice(-200000)),
      final() {
        const respuesta = limpio(salida).trim()
        if (respuesta) avisar({ tipo: 'texto', texto: respuesta })
        return tarea.hijo.exitCode || respuesta ? undefined : 'Terminó sin responder nada.'
      },
    })
    tarea.hijo.stdin.end(enComando ? '' : peticion)
    return { responder() {}, parar: tarea.parar, matar: tarea.parar }
  },
})

export const incluidas = [claude, codex]
export function validarPropia({ id, nombre, comando } = {}) {
  if (typeof nombre !== 'string' || !nombre.trim() || nombre.length > 24) throw new Error('Pon un nombre de hasta 24 letras.')
  if (typeof comando !== 'string' || !comando.trim() || comando.length > 500) throw new Error('Escribe el comando que abre esa IA.')
  if (/[\r\n\0]/.test(comando) || !partes(comando)[0]) throw new Error('El comando debe ir en una sola línea.')
  const limpioId = /^propia-[\w-]{1,40}$/.test(id ?? '') ? id : 'propia-' + randomUUID().slice(0, 8)
  return { id: limpioId, nombre: nombre.trim(), comando: comando.trim() }
}
export const todas = (propias) => [...incluidas, ...propias.map(propia)]
export const describir = (ia) => ({
  id: ia.id,
  nombre: ia.nombre,
  lista: !!buscar(ia.programa),
  propia: !!ia.propia,
  comando: ia.comando,
  instalar: ia.instalar,
})
