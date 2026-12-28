/** Runs one command in the user's shell, and takes everything it started down with it. */
import { spawn } from 'node:child_process'

export const SHELL_TOOL = platform => platform === 'win32' ? 'PowerShell' : 'Bash'
const DEFAULT_MS = 120_000
const MAX_MS = 600_000
const OUTPUT_MAX = 30_000
/** How long to go on listening once the command itself is over: what it left running may hold the line open. */
const LINGER_MS = 150
/** The office's own, and any key: no command sees them. */
const PRIVATE = /^(NVIDIA_API_KEY$|NVAPI|AGENT_OFFICE_|OFICINA_|ORBITA_|CLAUDE_AGENT_SDK_)/i

export const shellEnv = env => Object.fromEntries(Object.entries(env).filter(([name]) => !PRIVATE.test(name)))

function commandLine(command, platform) {
  if (platform !== 'win32') return ['/bin/bash', ['-c', command]]
  // Without the first line, accents arrive broken; without the last, a failed program counts as fine
  const script = `[Console]::OutputEncoding = [Text.Encoding]::UTF8\n${command}\nif ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }`
  return ['powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script]]
}

function killTree(child, platform) {
  if (platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', () => child.kill())
  else try { process.kill(-child.pid, 'SIGKILL') } catch { child.kill('SIGKILL') }
}

/** Keeps the start and the end of what is said, however long it is. */
function recorder() {
  const half = OUTPUT_MAX / 2
  let head = '', tail = '', lost = 0
  return {
    add(text) {
      const room = half - head.length
      head += text.slice(0, room)
      tail += text.slice(Math.max(0, room))
      if (tail.length > half) { lost += tail.length - half; tail = tail.slice(-half) }
    },
    text: () => (lost ? `${head}\n… (${lost} characters left out) …\n${tail}` : head + tail).replace(/\r\n/g, '\n').trimEnd(),
  }
}

/**
 * @param {string} command
 * @param {{ cwd: string, env: NodeJS.ProcessEnv, timeout?: number, signal?: AbortSignal, platform?: NodeJS.Platform }} options
 * @returns {Promise<{ code: number | null, stdout: string, stderr: string, stopped?: 'timeout' | 'user', ms: number }>}
 */
export function runCommand(command, { cwd, env, timeout, signal, platform = process.platform }) {
  const ms = Math.max(1, Math.min(MAX_MS, Number(timeout) || DEFAULT_MS))
  return new Promise((resolve, reject) => {
    const [file, args] = commandLine(command, platform)
    const child = spawn(file, args, { cwd, env: shellEnv(env), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: platform !== 'win32' })
    const out = recorder(), err = recorder()
    let stopped
    const stop = why => { stopped ??= why; killTree(child, platform) }
    const byUser = () => stop('user')
    const timer = setTimeout(() => stop('timeout'), ms)
    const release = () => { clearTimeout(timer); signal?.removeEventListener('abort', byUser) }
    child.stdout.setEncoding('utf8').on('data', text => out.add(text))
    child.stderr.setEncoding('utf8').on('data', text => err.add(text))
    child.once('error', error => { release(); reject(error) })
    child.once('exit', code => {
      const finish = () => {
        clearTimeout(linger)
        release()
        child.stdout.destroy()
        child.stderr.destroy()
        resolve({ code, stdout: out.text(), stderr: err.text(), ...(stopped ? { stopped } : {}), ms })
      }
      const linger = setTimeout(finish, LINGER_MS)
      child.once('close', finish)
    })
    if (signal?.aborted) byUser()
    else signal?.addEventListener('abort', byUser, { once: true })
  })
}
