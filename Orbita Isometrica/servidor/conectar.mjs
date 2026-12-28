// Conecta o desconecta las terminales: añade o quita el aviso en los ajustes de Claude Code. Solo cuando lo pide la
// persona, con copia de seguridad y sin tocar nada más del archivo.
// Procede de Claude Office, de W17ant (MIT). La licencia está en LICENSE-Claude-Office.
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { Aviso } from './aviso.mjs'

const AVISOS = ['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest', 'Notification', 'Stop', 'StopFailure', 'SubagentStart', 'SubagentStop']
const NUESTRO = /[\\/]gancho\.mjs$/
const esObjeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const esNuestro = (h) => esObjeto(h) && Array.isArray(h.args) && h.args.some((a) => typeof a === 'string' && NUESTRO.test(a))

export function crearConexion({ raiz, ajustes = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'settings.json') }) {
  const gancho = join(raiz, 'gancho.mjs')
  function leer() {
    const texto = existsSync(ajustes) ? readFileSync(ajustes, 'utf8').replace(/^\uFEFF/, '') : ''
    if (!texto.trim()) return {}
    let valor
    try {
      valor = JSON.parse(texto)
    } catch {}
    if (!esObjeto(valor) || ('hooks' in valor && !esObjeto(valor.hooks)))
      throw new Aviso('El archivo de ajustes de Claude Code está dañado y no se ha tocado: ' + ajustes)
    return valor
  }
  function guardar(valor) {
    let destino = ajustes
    if (existsSync(ajustes)) {
      copyFileSync(ajustes, `${ajustes}.copia-orbita-${Date.now()}`)
      destino = realpathSync(ajustes)
    } else mkdirSync(dirname(ajustes), { recursive: true })
    writeFileSync(destino + '.tmp', JSON.stringify(valor, null, 2) + '\n', { mode: 0o600 })
    renameSync(destino + '.tmp', destino)
  }
  /** Los ajustes sin nuestros avisos, y si había alguno. */
  function sin(valor) {
    let habia = false
    for (const [evento, grupos] of Object.entries(valor.hooks ?? {})) {
      if (!Array.isArray(grupos)) continue
      const quedan = grupos.flatMap((g) => {
        if (!Array.isArray(g?.hooks) || !g.hooks.some(esNuestro)) return [g]
        habia = true
        const hooks = g.hooks.filter((h) => !esNuestro(h))
        return hooks.length ? [{ ...g, hooks }] : []
      })
      if (quedan.length) valor.hooks[evento] = quedan
      else if (grupos.length) delete valor.hooks[evento]
    }
    if (habia && !Object.keys(valor.hooks).length) delete valor.hooks
    return habia
  }
  const ponerGancho = () => copyFileSync(join(import.meta.dirname, 'gancho.mjs'), gancho)
  return {
    conectadas() {
      try {
        return Object.values(leer().hooks ?? {}).some((g) => Array.isArray(g) && g.some((x) => x?.hooks?.some?.(esNuestro)))
      } catch {
        return false
      }
    },
    /** Al abrir la oficina: el aviso que ejecutan las terminales es el de esta versión. */
    alDia() {
      if (this.conectadas()) ponerGancho()
    },
    conectar() {
      const valor = leer()
      sin(valor)
      ponerGancho()
      valor.hooks ??= {}
      for (const evento of AVISOS) {
        const antes = valor.hooks[evento]
        const grupos = Array.isArray(antes) ? antes : antes ? [antes] : []
        valor.hooks[evento] = [...grupos, { matcher: '', hooks: [{ type: 'command', command: process.execPath, args: [gancho], timeout: 600 }] }]
      }
      guardar(valor)
    },
    desconectar() {
      const valor = leer()
      if (sin(valor)) guardar(valor)
    },
  }
}
