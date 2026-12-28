/**
 * git-branch.mjs - the branch checked out in a directory, read from .git/HEAD
 * of the nearest repository (a worktree's .git file points at its own HEAD).
 * A few stats and one small read, no git process; null when it is not known.
 */
import fs from 'node:fs'
import path from 'node:path'

const HEADS = 'ref: refs/heads/'

/** @param {unknown} start an absolute directory */
export function gitBranch(start) {
  if (typeof start !== 'string' || !path.isAbsolute(start)) return null
  for (let here = path.resolve(start); ;) {
    let dotgit = path.join(here, '.git')
    try {
      const stat = fs.statSync(dotgit, { throwIfNoEntry: false })
      if (!stat) {
        const parent = path.dirname(here)
        if (parent === here) return null
        here = parent
        continue
      }
      if (stat.isFile()) {
        const line = fs.readFileSync(dotgit, 'utf8').slice(0, 512).trim()
        if (!line.startsWith('gitdir:')) return null
        dotgit = path.resolve(here, line.slice('gitdir:'.length).trim())
      }
      const ref = fs.readFileSync(path.join(dotgit, 'HEAD'), 'utf8').slice(0, 256).trim()
      return ref.startsWith(HEADS) ? ref.slice(HEADS.length) : null
    } catch {
      return null
    }
  }
}
