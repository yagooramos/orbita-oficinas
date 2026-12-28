/** Where a path really leads, and whether it may hold passwords. */
import { lstatSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

/** What somebody wrote, in full. */
export const fullPath = (cwd, path) => resolve(cwd, String(path).replace(/^~(?=$|[\\/])/, () => homedir()))

/**
 * The real place of a path, links followed; for one that does not exist yet,
 * that of the folder it would be in. null for a link that leads nowhere: what
 * is written through it lands somewhere else.
 */
export function realPlace(path) {
  try { return realpathSync.native(path) } catch { /* not there yet, or a broken link */ }
  try { lstatSync(path); return null } catch { /* not there yet */ }
  const parent = dirname(path)
  if (parent === path) return path
  const real = realPlace(parent)
  return real && join(real, basename(path))
}

export function isInside(folder, path) {
  const way = relative(folder, path)
  return way === '' || (way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way))
}

/**
 * Windows has more than one name for a file (`a::$DATA`, `a.`), and only
 * looking at a network path (`\\host\share`) sends the user's credentials there.
 */
export const isOddWindowsPath = path => /^[\\/]{2}/.test(path) || /[. ]$/.test(path) || path.replace(/^[a-z]:/i, '').includes(':')

const SECRET_FILE = /^(\.env(\..+)?|.*\.(pem|key|p12|pfx|jks|keystore|kdbx)|id_(rsa|dsa|ecdsa|ed25519).*|\.npmrc|\.pypirc|\.netrc|_netrc|\.git-credentials|\.htpasswd|credentials(\..+)?|secrets?\.(json|ya?ml|toml|env|txt)|service-?account.*\.json)$/i
const SECRET_FOLDER = /^\.(ssh|aws|gnupg|kube|azure|docker|oficina-nvidia|agent-office|orbita|claude)$/i
const NOT_SECRET = /^\.env\.(example|sample|template|dist)$/i

/** Does this file usually hold passwords or keys? */
export function isSecret(path) {
  const parts = path.split(/[\\/]/)
  const name = parts.pop()
  return (SECRET_FILE.test(name) && !NOT_SECRET.test(name)) || parts.some(p => SECRET_FOLDER.test(p))
}
