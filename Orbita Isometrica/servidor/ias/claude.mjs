// Una sesión de Claude Code, hablada por su entrada y su salida. Usa el inicio de sesión que ya tengas.
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import { abrir, buscar, cerrar, limpio } from './programas.mjs'

/** Los modelos que se ofrecen hasta que Claude Code dice cuáles tiene la cuenta. */
export const modelosDeClaude = [
  { value: 'default', displayName: 'El habitual' },
  { value: 'opus', displayName: 'Opus' },
  { value: 'sonnet', displayName: 'Sonnet' },
  { value: 'haiku', displayName: 'Haiku' },
]

export function query({ prompt, options }) {
  const { cwd, resume, forkSession, sessionId, permissionMode, model, env, canUseTool, hooks = {}, stderr = () => {} } = options
  const programa = buscar('claude')
  if (!programa) throw new Error('Claude Code no está instalado en este ordenador.')
  const args = ['--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages']
  args.push('--permission-prompt-tool', 'stdio', '--permission-mode', permissionMode)
  if (model && model !== 'default') args.push('--model', model)
  if (resume) args.push('--resume', resume)
  if (forkSession) args.push('--fork-session')
  if (sessionId) args.push('--session-id', sessionId)
  const hijo = abrir(programa, args, cwd, env)

  const di = (m) => hijo.stdin.writable && hijo.stdin.write(JSON.stringify(m) + '\n')
  const pedidos = new Map()
  /** Una orden a Claude Code, con su respuesta. */
  const pedir = (request) =>
    new Promise((bien, mal) => {
      const request_id = randomUUID()
      pedidos.set(request_id, { bien, mal })
      di({ type: 'control_request', request_id, request })
    })
  const avisos = new Map()
  const inicio = pedir({
    subtype: 'initialize',
    hooks: Object.fromEntries(
      Object.entries(hooks).map(([nombre, grupos]) => {
        const id = 'aviso-' + nombre
        avisos.set(id, grupos.flatMap((g) => g.hooks))
        return [nombre, [{ matcher: null, hookCallbackIds: [id] }]]
      }),
    ),
  })
  inicio.catch(() => {})

  const enCurso = new Map()
  async function contestar({ request_id, request: r }) {
    const bien = (response) => di({ type: 'control_response', response: { subtype: 'success', request_id, response } })
    if (r.subtype === 'hook_callback') {
      for (const aviso of avisos.get(r.callback_id) ?? []) await aviso(r.input)
      return bien({})
    }
    if (r.subtype !== 'can_use_tool')
      return di({ type: 'control_response', response: { subtype: 'error', request_id, error: 'No disponible en Órbita' } })
    const corte = new AbortController()
    enCurso.set(request_id, corte)
    let decision
    try {
      decision = await canUseTool(r.tool_name, r.input, {
        signal: corte.signal,
        suggestions: r.permission_suggestions,
        toolUseID: r.tool_use_id,
        agentID: r.agent_id,
        defaultToNo: r.default_to_no,
        suppressAlwaysAllowRule: r.suppress_always_allow_rule,
      })
    } catch {
      decision = { behavior: 'deny', message: 'La oficina no ha podido enseñar la petición.' }
    }
    if (!enCurso.delete(request_id)) return
    bien({ ...(decision.behavior === 'allow' ? { updatedInput: r.input } : {}), ...decision, toolUseID: r.tool_use_id })
  }

  // Lo que dice Claude Code, por orden.
  const cola = []
  let despertar = () => {},
    fin = null,
    errores = ''
  const poner = (m) => {
    cola.push(m)
    despertar()
  }
  hijo.stdin.on('error', () => {})
  hijo.stderr.setEncoding('utf8').on('data', (t) => {
    errores = (errores + limpio(t)).slice(-2000)
    stderr(limpio(t))
  })
  hijo.stdout.setEncoding('utf8')
  createInterface({ input: hijo.stdout }).on('line', (linea) => {
    let m
    try {
      m = JSON.parse(linea)
    } catch {
      return
    }
    if (m.type === 'control_request') contestar(m)
    else if (m.type === 'control_cancel_request') {
      enCurso.get(m.request_id)?.abort()
      enCurso.delete(m.request_id)
    } else if (m.type === 'control_response') {
      const { request_id, subtype, response, error } = m.response
      const p = pedidos.get(request_id)
      pedidos.delete(request_id)
      if (subtype === 'success') p?.bien(response)
      else p?.mal(new Error(error))
    } else poner(m)
  })
  const acabar = (error) => {
    if (fin) return
    fin = { error }
    for (const p of pedidos.values()) p.mal(new Error('La sesión ha terminado.'))
    for (const c of enCurso.values()) c.abort()
    pedidos.clear()
    enCurso.clear()
    despertar()
  }
  hijo.on('error', (e) => acabar(e))
  // Lo que haya dicho por la salida de errores ya lo cuenta quien abrió la sesión.
  hijo.on('close', (codigo) => acabar(codigo && !errores.trim() ? new Error('Claude Code se cerró con el código ' + codigo + '.') : undefined))
  ;(async () => {
    for await (const m of prompt) di({ session_id: '', ...m })
    hijo.stdin.end()
  })()

  async function* mensajes() {
    for (;;) {
      if (cola.length) yield cola.shift()
      else if (fin) {
        if (fin.error) throw fin.error
        return
      } else await new Promise((r) => (despertar = r))
    }
  }
  return Object.assign(mensajes(), {
    interrupt: () => pedir({ subtype: 'interrupt' }),
    setPermissionMode: (mode) => pedir({ subtype: 'set_permission_mode', mode }),
    supportedModels: async () => (await inicio).models ?? [],
    close: () => cerrar(hijo),
  })
}
