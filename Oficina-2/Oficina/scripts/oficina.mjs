#!/usr/bin/env node
/**
 * oficina.mjs — opens the office from a folder with its code and nothing else:
 * what a double click on Oficina.cmd runs (`npm run oficina` does the same).
 *
 * It installs and builds when something changed since the last time, connects
 * Claude Code the first time (the hooks, so the sessions of a terminal show up
 * too), and leaves the rest to `agent-office start`. Until it has installed,
 * node_modules/ may not exist: this file imports nothing from it.
 *
 *   --no-open   print the link, open no browser
 */

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const INSTALLED_FROM = ['package-lock.json']
const HOOKS_FROM = ['hooks', 'shared']
const BUILT_FROM = [...INSTALLED_FROM, 'index.html', 'vite.config.ts', 'src', 'shared', 'locales', 'public', 'office.config.json']

/**
 * What these files and folders hold, as one line of text. Why not dates: a
 * .zip of a newer version may carry older ones than the last build.
 */
function stampOf(root, names) {
  const hash = createHash('sha256')
  const add = name => {
    const path = join(root, name)
    if (!existsSync(path)) return
    if (statSync(path).isDirectory()) return readdirSync(path).sort().forEach(child => add(`${name}/${child}`))
    hash.update(`${name}\0`).update(readFileSync(path)).update('\0')
  }
  names.forEach(add)
  return hash.digest('hex')
}

const read = file => { try { return readFileSync(file, 'utf8') } catch { return null } }

/** npm and Vite, their output on the screen; true when they went well. */
function runTool(what, root, env) {
  const options = { cwd: root, stdio: 'inherit', env: { ...env, ELECTRON_SKIP_BINARY_DOWNLOAD: '1' } }
  // Why a shell for npm: on Windows it is npm.cmd, which only cmd.exe runs. The line is fixed, nothing is put into it
  const { status } = what === 'install'
    // Why no scripts: better-sqlite3 comes compiled, but npm would compile it again, which takes a compiler few people have
    ? spawnSync('npm ci --ignore-scripts --no-audit --no-fund --loglevel=error', { ...options, shell: true })
    : spawnSync(process.execPath, [join('node_modules', 'vite', 'bin', 'vite.js'), 'build', '--logLevel', 'warn'], options)
  return status === 0
}

/** Prepare what is missing and open the office. Returns the exit code. */
export async function main(argv, {
  root = ROOT, env = process.env, out = process.stdout,
  run = what => runTool(what, root, env), loadCli = () => import('../cli/agent-office.mjs'),
} = {}) {
  const say = line => out.write(`${line}\n`)
  if (Number(process.versions.node.split('.')[0]) < 22) {
    say(`La oficina necesita Node.js 22 o posterior y este es ${process.versions.node}. Descárgalo en https://nodejs.org`)
    return 1
  }

  const steps = [
    ['install', 'Instalando lo necesario (la primera vez tarda un par de minutos)...', INSTALLED_FROM, join(root, 'node_modules', '.oficina')],
    ['build', 'Preparando la oficina...', BUILT_FROM, join(root, 'dist', '.oficina')],
  ]
  for (const [what, text, names, note] of steps) {
    const stamp = stampOf(root, names)
    if (read(note) === stamp) continue
    say(text)
    if (!run(what)) {
      say('No se ha podido: el motivo está justo encima. Para reintentarlo, vuelve a abrir la oficina.')
      return 1
    }
    writeFileSync(note, stamp)
  }

  const cli = await loadCli()
  // Why a note: whoever takes the hooks out (npm run uninstall-hooks) must not
  // get them back at the next start; a new download, new hooks (a copy of them
  // may be what runs), another folder or another Node needs them again
  const hooksNote = join(root, '.oficina')
  const hooksFor = `${root}\n${process.execPath}\n${stampOf(root, HOOKS_FROM)}\n`
  if (read(hooksNote) !== hooksFor) {
    say('Conectando la oficina con Claude Code...')
    if (await cli.main(['install-hooks', '--no-status-line']) === 0) {
      writeFileSync(hooksNote, hooksFor)
    } else {
      say('Sin esa conexión la oficina funciona, pero no verá las sesiones que abras en una terminal.')
    }
  }

  say('Abriendo la oficina. Para cerrarla, cierra esta ventana.')
  const code = await cli.main(['start', ...argv])
  // Ctrl+C is the normal way out
  return code === 130 ? 0 : code
}

function isMainModule() {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isMainModule()) process.exit(await main(process.argv.slice(2)))
