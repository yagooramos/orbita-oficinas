// Codex, con su propio inicio de sesión. No puede parar a preguntar: se elige antes si solo lee o si también escribe.
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ejecutar, porTurnos } from './por-turnos.mjs'
import { buscar, corto } from './programas.mjs'

/** De los ajustes de Codex solo se toman el modelo y el límite de Windows. Sus conectores funcionan fuera de ese límite y no se cargan. */
function gustos() {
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
  if (process.platform === 'win32') {
    const v = toml.match(/^\[windows\][^[]*?^sandbox\s*=\s*"(elevated|unelevated)"/m)?.[1] ?? 'unelevated'
    args.push('-c', `windows.sandbox="${v}"`)
  }
  return args
}

async function turno({ texto, cwd, env, modo, hilo, senal, decir, usar, resultado }) {
  const programa = buscar('codex')
  if (!programa) throw new Error('Codex no está instalado en este ordenador.')
  const limite = modo === 'acceptEdits' ? 'workspace-write' : 'read-only'
  const args = ['exec', ...(hilo ? ['resume'] : []), '--json', '--skip-git-repo-check', '--ignore-user-config']
  args.push('-c', `sandbox_mode="${limite}"`, '-c', 'approval_policy="never"', ...gustos())
  if (hilo) args.push(hilo)
  args.push('-')
  const usos = new Map()
  let nuevo = hilo,
    terminado = false,
    fallo = ''
  const { codigo, errores } = await ejecutar(programa, args, {
    cwd,
    env,
    senal,
    entrada: texto,
    linea(m) {
      const it = m.item
      if (m.type === 'thread.started') nuevo = m.thread_id
      else if (m.type === 'turn.completed') terminado = true
      else if (m.type === 'turn.failed') fallo = m.error?.message || 'Codex no ha podido terminar.'
      else if (it?.type === 'command_execution') {
        if (!usos.has(it.id)) usos.set(it.id, usar('Bash', { command: it.command }))
        if (m.type === 'item.completed') resultado(usos.get(it.id), String(it.aggregated_output ?? ''), !!it.exit_code || it.status === 'failed')
      } else if (m.type !== 'item.completed') return
      else if (it?.type === 'agent_message' && it.text?.trim()) decir(it.text)
      else if (it?.type === 'file_change')
        for (const c of it.changes ?? []) resultado(usar('Edit', { file_path: c.path }), { add: 'Creado', delete: 'Borrado' }[c.kind] ?? 'Cambiado', it.status === 'failed')
      else if (it?.type === 'web_search') resultado(usar('WebSearch', { query: it.query }), '')
    },
  })
  if (senal.aborted) return nuevo
  if (fallo || !terminado) {
    const motivo = fallo || errores || `Codex se cerró antes de terminar (código ${codigo}).`
    if (hilo && /no rollout found|thread not found|session not found/i.test(motivo))
      throw Object.assign(new Error('Codex ya no guarda esta conversación. Repite el mensaje y empezará de nuevo.'), { olvidar: true })
    throw new Error(corto(motivo, 600))
  }
  return nuevo
}

export const crearCodex = (historia) => porTurnos({ historia, turno })
