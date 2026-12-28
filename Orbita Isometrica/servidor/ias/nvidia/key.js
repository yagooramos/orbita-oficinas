/**
 * The user's NVIDIA key, in a file of the office's folder that only they can
 * read. It leaves this module for one place, the header of a request to
 * NVIDIA: never the page, a log, a robot or a command.
 */
import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const KEY = /^[\w.-]{20,300}$/

/** @param {{ file: string }} options */
export function createKeyStore({ file }) {
  /** The key in what somebody pasted, or null. @param {unknown} text */
  function clean(text) {
    if (typeof text !== 'string') return null
    const key = text.trim().replace(/^(NVIDIA_API_KEY\s*=|Bearer\s)\s*/i, '').replace(/^(["'])(.*)\1$/, '$2').trim()
    return KEY.test(key) ? key : null
  }

  let key = null
  try { key = clean(readFileSync(file, 'utf8')) } catch { /* none yet */ }

  return {
    clean,
    get: () => key,
    set(text) {
      const next = clean(text)
      if (!next) throw new Error('not a key')
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
      // Beside it and then in its place: a crash half way leaves the old one
      writeFileSync(`${file}.tmp`, `${next}\n`, { mode: 0o600 })
      chmodSync(`${file}.tmp`, 0o600)
      renameSync(`${file}.tmp`, file)
      key = next
    },
    forget() {
      key = null
      rmSync(file, { force: true })
    },
  }
}
