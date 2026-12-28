// Cómo se encuentran, se abren y se cierran los programas de cada IA.
import { spawn } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { delimiter, dirname, extname, isAbsolute, join } from 'node:path'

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

/** Lo que heredan los programas: nada que haga creer a un agente que forma parte de otra sesión. */
export function entornoLimpio(base = process.env) {
  const env = { ...base, NO_COLOR: '1' }
  for (const k of ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SSE_PORT', 'CLAUDE_CODE_SESSION_ID', 'FORCE_COLOR'])
    delete env[k]
  return env
}

export function abrir({ archivo, previos }, argumentos, carpeta, env = entornoLimpio()) {
  return spawn(archivo, [...previos, ...argumentos], {
    cwd: carpeta,
    env,
    windowsHide: true,
    detached: !windows,
    stdio: 'pipe',
  })
}
/** Cierra el programa y todo lo que él haya abierto. */
export function cerrar(hijo) {
  if (!hijo.pid || hijo.exitCode !== null || hijo.signalCode) return
  if (windows) spawn('taskkill', ['/pid', String(hijo.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => hijo.kill())
  else
    try {
      process.kill(-hijo.pid, 'SIGKILL')
    } catch {
      hijo.kill('SIGKILL')
    }
}

export const limpio = (t) =>
  t.replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\))/g, '').replace(/\r(?!\n)/g, '\n')
export const corto = (t, n = 160) => {
  const s = String(t ?? '').replace(/\s+/g, ' ').trim()
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}
