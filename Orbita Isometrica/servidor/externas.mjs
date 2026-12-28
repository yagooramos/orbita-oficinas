// Las sesiones de Claude Code abiertas en una terminal, según lo que cuenta su aviso (gancho.mjs).
// La oficina las ve y contesta sus peticiones, pero no las dirige.
import { DIALOG_KINDS } from './solicitudes.mjs'
import { baseName, callKey, doingOf, oneLine, requestCard, requestDecision, requestSummary } from './tarjetas.mjs'

/** Una terminal que se cierra de golpe no se despide: sin noticias en este tiempo, se da por ida. */
const OLVIDO_MS = 3 * 60 * 60_000

export function crearExternas({ solicitudes, esPropia, cambio, anotar, ahora = Date.now, olvido = OLVIDO_MS }) {
  const vivas = new Map()
  /** Cómo devolver cada respuesta: la petición de permiso tal como llegó. */
  const pedidas = new Map()

  function repasar() {
    for (const [id, s] of vivas) if (ahora() - s.visto > olvido) irse(id)
  }
  function irse(id) {
    solicitudes.resolveSession(id, 'end')
    if (vivas.delete(id)) cambio()
  }
  function de(d) {
    let s = vivas.get(d.session_id)
    if (!s) {
      s = { id: d.session_id, ia: 'claude', externa: true, carpeta: d.cwd, estado: 'idle', haciendo: '', ayudantes: [], desde: ahora() }
      vivas.set(s.id, s)
      anotar(s, 'Entra desde la terminal', 'idle')
    }
    s.visto = ahora()
    if (typeof d.cwd === 'string' && !d.agent_id) s.carpeta = d.cwd
    return s
  }

  return {
    lista: () => (repasar(), [...vivas.values()]),
    tiene: (id) => vivas.has(id),
    /** Un aviso de la terminal. Devuelve el id de la petición si Claude espera una respuesta. */
    llega(d) {
      if (typeof d.session_id !== 'string' || !/^[\w-]{1,80}$/.test(d.session_id) || typeof d.cwd !== 'string' || esPropia(d.session_id)) return null
      const que = d.hook_event_name
      if (que === 'SessionEnd') {
        const s = vivas.get(d.session_id)
        if (s) anotar(s, 'Se va', 'idle')
        irse(d.session_id)
        return null
      }
      const s = de(d)
      let peticion = null
      if (que === 'SessionStart') {
        if (d.session_title) s.titulo = oneLine(d.session_title, 80)
      } else if (que === 'UserPromptSubmit') {
        const texto = String(d.prompt ?? '').trim()
        solicitudes.resolveSession(s.id, 'prompt')
        s.estado = 'working'
        s.haciendo = ''
        if (texto && !texto.startsWith('<')) {
          s.titulo ??= oneLine(texto.split('\n')[0], 80)
          anotar(s, 'Empieza: ' + oneLine(texto, 90), 'working')
        }
      } else if (que === 'PreToolUse') {
        s.estado = 'working'
        if (!d.agent_id) s.haciendo = doingOf(d.tool_name, d.tool_input)
      } else if (que === 'PostToolUse' || que === 'PostToolUseFailure') {
        const clave = callKey(d.tool_name, d.tool_input)
        solicitudes.resolveSession(s.id, 'done', (p) => p.callKey === clave)
      } else if (que === 'PermissionRequest') {
        const nombre = String(d.tool_name || 'tool')
        const { permission } = solicitudes.create({
          origin: 'external',
          sessionId: s.id,
          cwd: s.carpeta,
          project: baseName(s.carpeta),
          sessionTitle: s.titulo,
          toolName: nombre,
          summary: requestSummary(nombre, d.tool_input),
          ...requestCard(nombre, d.tool_input),
          suggestions: d.permission_suggestions,
          permissionMode: d.permission_mode,
          callKey: callKey(nombre, d.tool_input),
          agentId: d.agent_id,
          onSettled: (_p, respuesta) => {
            const decision = respuesta && requestDecision(nombre, d.tool_input, d.permission_suggestions, respuesta)
            pedidas.set(permission.id, decision ? JSON.stringify({ hookSpecificOutput: { hookEventName: que, decision } }) : null)
            setTimeout(() => pedidas.delete(permission.id), 60_000).unref()
          },
        })
        peticion = permission.id
      } else if (que === 'Notification') {
        // Solo se avisa a alguien que está delante: su permiso puede esperar más.
        if (d.notification_type === 'permission_prompt') solicitudes.markInteractive(s.id)
      } else if (que === 'Stop' || que === 'StopFailure') {
        solicitudes.resolveSession(s.id, 'stop')
        s.estado = 'idle'
        s.haciendo = ''
        s.ayudantes = []
        anotar(s, que === 'Stop' ? 'Termina su turno' : 'No ha podido terminar', 'idle')
      } else if (que === 'SubagentStart' && d.agent_id && d.agent_type) s.ayudantes = [...s.ayudantes, { id: d.agent_id, tipo: oneLine(d.agent_type, 40) }]
      else if (que === 'SubagentStop') s.ayudantes = s.ayudantes.filter((a) => a.id !== d.agent_id)
      cambio()
      return peticion
    },
    /** Espera un poco a que se conteste. `salida` es lo que Claude Code tiene que leer, o nada. */
    async espera(id, ms) {
      const p = await solicitudes.waitFor(id, ms).promise
      if (!p || !DIALOG_KINDS.has(p.kind)) return { estado: 'fuera' }
      return p.status === 'pending' ? { estado: 'pendiente' } : { estado: 'resuelta', salida: pedidas.get(id) ?? '' }
    },
    /** La terminal ya no espera esa respuesta. */
    abandona: (id) => solicitudes.resolve(id, 'resolved_elsewhere', 'terminal'),
  }
}
