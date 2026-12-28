/**
 * bash-signals.mjs - what a shell command means to the office.
 *
 * A call that deploys, builds, tests or pushes becomes `signals` the office
 * acts on (a shipping scene, incident mode, chat lines):
 *
 *   kind     PreToolUse      PostToolUse      PostToolUseFailure
 *   deploy   deploy_start    deploy_success   deploy_fail
 *   build    build_start     build_ok         build_failed
 *   test     test_start      test_ok          test_failed
 *   push     push            push_done        push_failed
 *
 * How a command is read: it is split on && || ; | & and newlines (outside
 * quotes, backticks and $(...); a heredoc body is never read), each segment
 * loses its leading env assignments and wrappers (sudo, env, npx, timeout,
 * uv run, ...), `cd DIR` moves the directory the next segments run in, and the
 * segment's program is looked up in RULES. Extending it is one row there.
 * npm-style scripts, make, gradle, mvn and git push have functions of their
 * own. A --dry-run, --version or --help run never counts.
 *
 * Outcome: a segment followed by `|`, `||`, `;` or `&` (or that runs only
 * after a `||`) does not decide the call's exit status, so it is judged by its
 * output and says nothing when the output is silent. When a call fails, the
 * segment whose kind the error text points at is blamed, else the first one
 * that could have ended the call, but only when every gate of the chain is
 * classified: `npm ci && vercel deploy` failing on npm says nothing about the
 * deploy, which never ran.
 */
import os from 'node:os'
import path from 'node:path'

const SIGNAL_NAMES = {
  deploy: ['deploy_start', 'deploy_success', 'deploy_fail'],
  build: ['build_start', 'build_ok', 'build_failed'],
  test: ['test_start', 'test_ok', 'test_failed'],
  push: ['push', 'push_done', 'push_failed'],
}
const MAX_SIGNALS = 8
const NEVER_FLAGS = ['--dry-run', '--version', '--help']
const DEFAULT_BRANCHES = ['main', 'master']

/** At most `limit` UTF-16 units, never ending in half a surrogate pair. */
export function clip(value, limit) {
  const s = String(value ?? '')
  if (s.length <= limit) return s
  const cut = s.slice(0, limit)
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut
}
/** A label: whitespace collapsed, then clipped. */
export const oneLine = (value, limit) => clip(String(value ?? '').split(/\s+/).filter(Boolean).join(' '), limit)
/** The last segment of a POSIX or Windows path ('' for a bare root). */
export const baseName = value => String(value ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? ''

const isAssign = t => /^[\p{L}_][\p{L}\p{N}_]*=/u.test(t)
const isTag = ref => ref.startsWith('refs/tags/') || /^v\d/.test(ref)
const programOf = t => t.split('/').pop()

/** Join and normalise a directory; a Windows cwd keeps Windows rules. */
function joinDir(here, dir) {
  const home = dir === '~' || /^~[\\/]/.test(dir) ? os.homedir() + dir.slice(1) : dir
  const p = /^[A-Za-z]:[\\/]|^\\\\/.test(here || home) ? path.win32 : path.posix
  return p.normalize(p.isAbsolute(home) ? home : p.join(here || '', home))
}

/** The non-flag arguments, skipping the values of the flags that take one. */
function positionals(args, withValue = []) {
  const out = []
  for (let i = 0; i < args.length;) {
    const a = args[i]
    if (a === '--') return out.concat(args.slice(i + 1))
    if (a.startsWith('-') && a.length > 1) {
      i += withValue.includes(a) ? 2 : 1
      continue
    }
    out.push(a)
    i += 1
  }
  return out
}

/** `-x v`, `--name v`, `--name=v` or `-chdir=v`. */
function flagValue(args, names) {
  for (const [i, a] of args.entries()) {
    for (const n of names) {
      if (a === n && i + 1 < args.length) return args[i + 1]
      if (a.startsWith(n + '=')) return a.slice(n.length + 1)
    }
  }
  return null
}

/**
 * A directory, package, release or image as a display name: its last path
 * segment without an image tag ("ghcr.io/me/api:1.2" -> "api"); a config file
 * stands for its directory (packages/api/tsconfig.json -> api).
 */
function nameOf(value) {
  let parts = String(value ?? '').trim().replace(/[\\/]+$/, '').split(/[\\/]/)
  if (/\.(json|yaml|yml|toml)$/.test(parts[parts.length - 1])) parts = parts.length > 1 ? parts.slice(0, -1) : ['']
  const last = parts[parts.length - 1].split('@')[0].split(':')[0]
  return ['', '.', '..', '~', '-', '*'].includes(last) ? null : last
}

/** npm-style script names: build, build:electron, typecheck, test:e2e, ... */
function scriptKind(name) {
  if (/^(build|compile|typecheck|type-check|tsc)([:\-_.]|$)/.test(name)) return 'build'
  if (/^(test|tests|e2e|spec)([:\-_.]|$)/.test(name)) return 'test'
  return null
}

const PM_VALUE_FLAGS = ['--prefix', '-w', '--workspace', '--filter', '-F', '-C', '--dir', '--cwd']

function packageManager(prog, args) {
  let pos = positionals(args, PM_VALUE_FLAGS)
  let target = nameOf(flagValue(args, ['--filter', '-F', '--workspace', '-w', '--prefix', '-C', '--dir', '--cwd']))
  if (pos[0] === 'workspace' && pos.length > 2) [target, pos] = [nameOf(pos[1]), pos.slice(2)]
  if (!pos.length) return null
  if (pos[0] === 'publish' || (pos[0] === 'npm' && pos[1] === 'publish')) return ['deploy', target]
  let script = pos[0]
  if (script === 'run' || script === 'run-script') script = pos[1] ?? ''
  else if (prog === 'npm' && (script === 't' || script === 'tst')) script = 'test'
  const kind = scriptKind(script)
  return kind ? [kind, target] : null
}

function make(args) {
  const goal = positionals(args, ['-C', '--directory', '-f', '--file', '-j', '-l', '-I', '-o', '-W']).find(a => !a.includes('=')) ?? ''
  const target = nameOf(flagValue(args, ['-C', '--directory']))
  if (['clean', 'distclean', 'mrproper', 'help', 'fmt', 'format', 'lint', 'deps', 'install-deps'].includes(goal)) return null
  if (['test', 'tests', 'check'].includes(goal)) return ['test', target]
  return [['deploy', 'release', 'publish'].includes(goal) ? 'deploy' : 'build', target]
}

function gradle(args) {
  const tasks = positionals(args, ['-p', '--project-dir', '-x']).map(t => t.split(':').pop())
  if (tasks.some(t => ['build', 'assemble', 'jar', 'bootJar', 'shadowJar', 'compileJava', 'compileKotlin'].includes(t))) return ['build', null]
  return tasks.some(t => t === 'test' || t === 'check') ? ['test', null] : null
}

function maven(args) {
  const phases = positionals(args, ['-pl', '-f', '-P', '-s'])
  const target = nameOf(flagValue(args, ['-pl']))
  if (phases.includes('deploy')) return ['deploy', target]
  if (phases.some(p => ['package', 'install', 'compile', 'verify'].includes(p))) return ['build', target]
  return phases.includes('test') ? ['test', target] : null
}

const KUBECTL = ['-n', '--namespace', '--context', '--kubeconfig', '-s', '--server', '--cluster', '--user', '-f', '--filename', '-l', '--selector']
const DOCKER = ['-t', '--tag', '-f', '--file', '-H', '--host', '--context', '--platform']
const CARGO = ['-p', '--package', '--manifest-path', '--target', '-j', '--features']
const VERCEL_OTHER = ['env', 'login', 'logout', 'dev', 'link', 'logs', 'ls', 'list', 'pull', 'whoami', 'domains', 'alias',
  'rm', 'remove', 'inspect', 'secrets', 'teams', 'projects', 'certs', 'dns', 'build', 'promote', 'rollback']

/**
 * [programs, the leading positionals that make it count ('*' = any word,
 * [] = always), kind, flags that take a value, where the target is (flag
 * names, or the index of a positional after the matched words, or null),
 * words that veto it]. First row that matches wins.
 */
const RULES = [
  [['vercel'], [['deploy']], 'deploy', ['--scope', '-t', '--token', '-A', '--local-config'], null, []],
  [['netlify'], [['deploy']], 'deploy', ['--site', '-s', '--dir', '-d'], ['--site'], []],
  [['fly', 'flyctl'], [['deploy']], 'deploy', ['-a', '--app', '-c', '--config'], ['-a', '--app'], []],
  [['railway'], [['up']], 'deploy', ['-s', '--service', '-e', '--environment'], ['-s', '--service'], []],
  [['gcloud'], [['run', 'deploy'], ['functions', 'deploy']], 'deploy', ['--project', '--region', '--image', '--source'], 0, []],
  [['gcloud'], [['app', 'deploy']], 'deploy', ['--project'], null, []],
  [['aws'], [['deploy'], ['*', 'deploy']], 'deploy', ['--profile', '--region', '--output'], ['--stack-name'], []],
  [['sam', 'serverless', 'sls', 'cdk', 'firebase'], [['deploy']], 'deploy',
    ['--profile', '-c', '--context', '-a', '--app', '-P', '--project', '--only', '--stage', '-s'], ['--stack-name'], []],
  [['kubectl'], [['apply'], ['rollout', 'restart'], ['rollout', 'undo'], ['rollout', 'resume'], ['rollout', 'status']], 'deploy', KUBECTL, 0, []],
  [['helm'], [['upgrade'], ['install']], 'deploy', ['-n', '--namespace', '--kube-context', '-f', '--values', '--set', '--version', '--timeout'], 0, []],
  [['terraform', 'tofu'], [['apply']], 'deploy', [], ['-chdir'], []],
  [['pulumi'], [['up']], 'deploy', ['-s', '--stack', '-C', '--cwd'], ['-s', '--stack'], []],
  [['wrangler'], [['deploy'], ['publish'], ['pages', 'deploy']], 'deploy', ['-c', '--config', '-e', '--env', '--name', '--project-name'], ['--name', '--project-name'], []],
  [['gh'], [['release', 'create']], 'deploy', ['-R', '--repo'], null, []],
  [['docker', 'podman'], [['push'], ['image', 'push']], 'deploy', DOCKER, 0, []],
  [['docker', 'podman'], [['build'], ['buildx', 'build'], ['compose', 'build'], ['image', 'build'], ['builder', 'build']], 'build', DOCKER, ['-t', '--tag'], []],
  [['docker-compose'], [['build']], 'build', ['-f', '--file', '-p', '--project-name'], null, []],
  [['vite', 'next'], [['build']], 'build', [], null, []],
  [['cargo'], [['build'], ['b']], 'build', CARGO, ['-p', '--package'], []],
  [['cargo'], [['test'], ['t'], ['nextest']], 'test', CARGO, ['-p', '--package'], []],
  [['go', 'dotnet'], [['build'], ['publish']], 'build', [], null, []],
  [['go', 'dotnet', 'deno'], [['test']], 'test', [], null, []],
  [['playwright'], [['test']], 'test', ['-c', '--config', '--project'], null, []],
  [['tsc', 'vue-tsc'], [[]], 'build', [], ['-p', '--project'], ['--init', '-v', '--showConfig', '-w', '--watch']],
  [['webpack'], [[]], 'build', [], null, ['serve', 'init', 'info']],
  [['esbuild'], [[]], 'build', [], null, ['--serve']],
  [['vitest'], [[]], 'test', [], null, ['bench', 'init', 'list']],
  [['jest', 'mocha', 'pytest', 'py.test', 'rspec', 'phpunit'], [[]], 'test', [], null, []],
]

/** One segment's program and arguments -> [kind, target] or null. */
function classifyProgram(prog, args) {
  const words = args.map(a => a.split('=')[0])
  if (words.some(w => NEVER_FLAGS.includes(w))) return null
  if (['npm', 'pnpm', 'yarn', 'bun'].includes(prog)) return packageManager(prog, args)
  if (prog === 'make' || prog === 'gmake') return make(args)
  if (prog === 'gradle' || prog === 'gradlew') return gradle(args)
  if (prog === 'mvn' || prog === 'mvnw') return maven(args)
  if (prog.startsWith('python') && args[0] === '-m' && ['pytest', 'unittest', 'nose2'].includes(args[1])) return ['test', null]
  if (prog === 'heroku' && args.some(a => a === 'push' || a.endsWith(':push'))) return ['deploy', nameOf(flagValue(args, ['-a', '--app']))]
  if (prog === 'vercel' && (args.includes('--prod') || args.includes('--production'))) {
    const pos = positionals(args, ['--scope', '-t', '--token', '-A', '--local-config'])
    if (!pos.length || !VERCEL_OTHER.includes(pos[0])) return ['deploy', null]
  }
  for (const [progs, prefixes, kind, withValue, where, unless] of RULES) {
    if (!progs.includes(prog)) continue
    const pos = positionals(args, withValue)
    for (const prefix of prefixes) {
      if (pos.length < prefix.length || !prefix.every((p, i) => p === '*' || p === pos[i])) continue
      // A veto is a subcommand (webpack serve) or a flag (tsc --watch)
      if ((pos.length && unless.includes(pos[0])) || words.some(w => w.startsWith('-') && unless.includes(w))) return null
      if (typeof where === 'number') return [kind, nameOf(pos[prefix.length + where])]
      return [kind, where ? nameOf(flagValue(args, where)) : null]
    }
  }
  return null
}

/** git push [flags] [remote [refspec...]] -> entries (a tag push is a deploy). */
function gitPush(args) {
  const flags = new Set()
  const pos = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (['-o', '--push-option', '--repo', '--receive-pack', '--exec'].includes(a)) i += 1
    else if (a.startsWith('-') && a.length > 1) flags.add(a.split('=')[0])
    else pos.push(a)
  }
  const has = (...names) => names.some(n => flags.has(n))
  if (has('-n', '--dry-run', '-d', '--delete', '--prune')) return []
  if (pos[0]?.startsWith('heroku')) return [{ kind: 'deploy' }]
  const dests = pos.slice(1).map(ref => ref.replace(/^\++/, '').split(':').pop().replace(/^refs\/heads\//, '')).filter(Boolean)
  const tags = dests.filter(isTag)
  const branches = dests.filter(d => !isTag(d))
  const out = tags.length || has('--tags', '--follow-tags') ? [{ kind: 'deploy' }] : []
  if (!branches.length && (tags.length || has('--tags'))) return out
  const entry = { kind: 'push' }
  const named = branches.filter(b => b !== 'HEAD')
  if (named.length && !has('--all', '--mirror', '--branches')) {
    entry.branch = named[0]
    entry.toDefault = named.some(b => DEFAULT_BRANCHES.includes(b))
  }
  return [...out, entry]
}

/**
 * [[segment, operator after it]]: split on && || ; | & and newlines outside
 * quotes, backticks and $(...). 2>&1, &> and >&2 are redirections, not
 * operators; a heredoc body is never read as commands.
 */
function splitCommand(command) {
  let s = command
  const h = s.indexOf('<<')
  if (h >= 0 && s[h + 2] !== '<') {
    const nl = s.indexOf('\n', h)
    if (nl >= 0) s = s.slice(0, nl)
  }
  const segs = []
  let buf = ''
  let quote = null
  let depth = 0
  for (let i = 0; i < s.length;) {
    const c = s[i]
    const two = s.slice(i, i + 2)
    if (quote) {
      if (c === '\\' && quote === '"') { buf += two; i += 2; continue }
      if (c === quote) quote = null
    } else if (c === '\\') {
      buf += two; i += 2; continue
    } else if (c === '"' || c === "'" || c === '`') {
      quote = c
    } else if (two === '$(') {
      depth += 1; buf += two; i += 2; continue
    } else if (depth) {
      if (c === '(') depth += 1
      else if (c === ')') depth -= 1
    } else if (c === '#' && (!buf || /\s$/.test(buf))) {
      const nl = s.indexOf('\n', i)
      i = nl < 0 ? s.length : nl
      continue
    } else if (two === '&&' || two === '||' || c === ';' || c === '\n' || c === '|' || (c === '&' && s[i + 1] !== '>' && !/[<>]$/.test(buf))) {
      segs.push([buf.trim(), two === '&&' || two === '||' ? two : c === '\n' ? ';' : c])
      buf = ''
      i += two === '&&' || two === '||' || two === '|&' ? 2 : 1
      continue
    }
    buf += c
    i += 1
  }
  segs.push([buf.trim(), null])
  return segs
}

const WRAPPERS = ['sudo', 'env', 'npx', 'pnpx', 'bunx', 'time', 'nohup', 'exec', 'command', 'builtin', 'nice', 'timeout', 'stdbuf']
const WRAPPER_PAIRS = ['uv run', 'poetry run', 'pipenv run', 'bundle exec', 'pnpm exec', 'pnpm dlx', 'yarn dlx', 'yarn exec', 'npm exec', 'hatch run', 'rye run', 'pdm run']
const WRAPPER_VALUES = ['-u', '-g', '-C', '-D', '-p', '-r', '-U', '--unset', '--chdir', '-S', '--package', '-c', '-n', '--adjustment', '-s', '--signal', '-k', '--kill-after']

/** FOO=1 sudo -E npx --yes vitest run -> [vitest, run] */
function stripWrappers(tokens) {
  let i = 0
  while (i < tokens.length) {
    const base = programOf(tokens[i])
    if (isAssign(tokens[i])) {
      i += 1
    } else if (WRAPPERS.includes(base)) {
      i += 1
      while (i < tokens.length && (tokens[i].startsWith('-') || (base === 'env' && isAssign(tokens[i])))) i += WRAPPER_VALUES.includes(tokens[i]) ? 2 : 1
      if (base === 'timeout') i += 1 // its duration
    } else if (WRAPPER_PAIRS.includes(`${base} ${tokens[i + 1]}`)) {
      i += 2
      while (i < tokens.length && tokens[i].startsWith('-')) i += 1
    } else {
      break
    }
  }
  return tokens.slice(i)
}

/** POSIX word splitting; null when a quote or a trailing backslash is left open. */
function shellWords(text) {
  const out = []
  let word = null
  let quote = null
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quote) {
      if (c === quote) quote = null
      else if (c === '\\' && quote === '"' && (text[i + 1] === '"' || text[i + 1] === '\\')) word += text[++i]
      else word += c
    } else if (c === "'" || c === '"') {
      quote = c
      word ??= ''
    } else if (c === '\\') {
      if (i + 1 >= text.length) return null
      word = (word ?? '') + text[++i]
    } else if (/\s/.test(c)) {
      if (word !== null) out.push(word)
      word = null
    } else {
      word = (word ?? '') + c
    }
  }
  if (quote) return null
  if (word !== null) out.push(word)
  return out
}

function tokenize(segment) {
  const tokens = shellWords(segment) ?? segment.split(/\s+/).filter(Boolean)
  // A subshell's parentheses, a group's braces and redirections are not arguments
  if (tokens.length) {
    tokens[0] = tokens[0].replace(/^[({!]+/, '')
    tokens[tokens.length - 1] = tokens[tokens.length - 1].replace(/[)}]+$/, '')
  }
  const out = []
  let skip = false
  for (const t of tokens) {
    if (skip || !t) { skip = false; continue }
    const op = t.replace(/^\d+/, '')
    if (['>', '>>', '<', '&>', '&>>'].includes(op)) skip = true
    else if (!/^(>|<|&>)/.test(op)) out.push(t)
  }
  return out
}

/**
 * Every meaningful segment with what the outcome logic needs, and `gates`:
 * how many segments of the WHOLE chain decide its exit status, classified or
 * not. A `cd` is not counted: it rarely fails, and `cd api && npm test` is the
 * commonest chain there is.
 */
function classifySegments(command, cwd) {
  const out = []
  let here = cwd || null
  let prev = null
  let gates = 0
  for (const [seg, [text, op]] of splitCommand(command).entries()) {
    const masked = ['|', '||', ';', '&'].includes(op) || prev === '||'
    prev = op
    const tokens = text ? stripWrappers(tokenize(text)) : []
    if (!tokens.length) continue
    const prog = programOf(tokens[0]).replace(/\.(exe|cmd)$/i, '')
    const args = tokens.slice(1)
    if ((prog === 'cd' || prog === 'pushd') && args.length && args[0] !== '-') {
      here = joinDir(here, args[0])
      continue
    }
    if (!masked) gates += 1
    if (prog === 'git') {
      if (positionals(args, ['-C', '-c', '--git-dir', '--work-tree', '--namespace'])[0] === 'push') {
        const gdir = flagValue(args, ['-C'])
        const dir = gdir ? joinDir(here, gdir) : here
        for (const entry of gitPush(args.slice(args.indexOf('push') + 1))) out.push({ ...entry, masked, dir, seg })
      }
      continue
    }
    const hit = classifyProgram(prog, args)
    if (hit) out.push({ kind: hit[0], ...(hit[1] ? { target: clip(hit[1], 80) } : {}), masked, dir: here, seg })
  }
  return { segs: out, gates }
}

/**
 * The pure classifier: one entry per meaningful segment, without repeats. A
 * target the command does not name comes from the directory a `cd` moved to.
 * @param {string} command
 * @param {string} [cwd]
 */
export function classifyCommand(command, cwd) {
  const out = []
  for (const e of classifySegments(command, cwd).segs) {
    const target = e.target || (e.dir && e.dir !== cwd ? nameOf(e.dir) : null)
    const entry = { kind: e.kind, ...(target ? { target } : {}), ...('branch' in e ? { branch: e.branch, toDefault: e.toDefault } : {}) }
    if (!out.some(o => JSON.stringify(o) === JSON.stringify(entry))) out.push(entry)
  }
  return out
}

// What a failed or masked run's output says, by kind
const FAIL_PRINTS = {
  test: /\b[1-9]\d*\s+(?:failed|failing|failures?)\b|^\s*FAIL\b|^--- FAIL|FAILURES!|\btests? failed\b/im,
  build: /error TS\d+|\bbuild failed\b|Failed to compile|error\[E\d+\]|could not compile|BUILD FAILURE|FAILURE: Build failed|make(?:\[\d+\])?: \*\*\*|^ERROR in |Found [1-9]\d* errors?/im,
  deploy: /\b(?:deploy(?:ment)?|release|rollout|publish(?:ing)?|upload)\b[^\n]{0,40}\b(?:failed|errored)\b/im,
  push: /\[(?:remote )?rejected\]|failed to push|non-fast-forward|could not read from remote|Authentication failed/im,
}
const PASS_PRINTS = {
  test: /\b[1-9]\d*\s+pass(?:ed|ing)\b|test result: ok\b|^ok\s|\bOK \(\d+ tests?|\b\d+ examples?, 0 failures/im,
  build: /\bbuilt in\b|Compiled successfully|BUILD SUCCESS|\bbuild succeeded\b/im,
}
const ERROR_WORDS = ['error', 'fail', 'fatal', 'denied', 'not found', 'no such', 'cannot', 'could not', 'unable', 'refused', 'rejected', 'exception', 'panic', 'timed out']

const prints = (table, kind, text) => kind in table && table[kind].test(text)
/** Output as text: the last 6000 characters, colour codes removed. */
// eslint-disable-next-line no-control-regex
const plain = text => String(text ?? '').slice(-6000).replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
/** A masked run, judged by its output: 'fail', 'ok' or null (silent). */
const judged = (kind, text) => prints(FAIL_PRINTS, kind, text) ? 'fail' : prints(PASS_PRINTS, kind, text) ? 'ok' : null

function firstMeaningful(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => /[\p{L}\p{N}]/u.test(l))
  return lines.find(l => ERROR_WORDS.some(w => l.toLowerCase().includes(w))) ?? lines[0] ?? ''
}

/** "3 failing" for a test run, "2 errors" for a build, when the output says. */
function failureDetail(kind, text) {
  if (kind === 'test') {
    for (const re of [/Tests?:?\s+([1-9]\d*)\s+failed/i, /\b([1-9]\d*)\s+failing\b/i, /\b([1-9]\d*)\s+failed\b/i, /\b([1-9]\d*)\s+failures?\b/i, /Failures:\s*([1-9]\d*)/i]) {
      const m = re.exec(text)
      if (m) return `${m[1]} failing`
    }
    const go = text.match(/^--- FAIL/gm)?.length
    if (go) return `${go} failing`
    const m = /^\s*(FAIL\b.*)$/m.exec(text)
    return m ? oneLine(m[1], 80) : null
  }
  if (kind === 'build') {
    const m = /Found ([1-9]\d*) errors?/.exec(text)
    const n = m ? Number(m[1]) : text.split('error TS').length - 1
    return n ? `${n} error${n === 1 ? '' : 's'}` : null
  }
  return null
}

// The prefilter: most commands (ls, cat, grep, git status) can never be a
// signal, so one only reaches the classifier when a word of it is a program
// from the table and it either needs no verb or has one the table knows.
const words = s => new Set(s.split(/\s+/).filter(Boolean))
const PROGRAMS = words(`vercel netlify fly flyctl railway heroku gcloud aws sam serverless sls kubectl helm terraform tofu pulumi cdk
  wrangler firebase gh docker podman docker-compose npm pnpm yarn bun vite next cargo go gradle gradlew mvn mvnw dotnet deno
  playwright git python python3`)
const NO_VERB = words('tsc vue-tsc webpack esbuild vitest jest mocha pytest py.test rspec phpunit make gmake')
const VERBS = words(`deploy up push container:push apply rollout upgrade install publish create build buildx test t tst run run-script
  b nextest assemble package compile verify check workspace --prod --production -m`)

/** @param {string} command */
export function mightSignal(command) {
  const found = [...words(command.replace(/[;|&()<>'"`${}]/g, ' '))].map(w => programOf(w).replace(/\.(exe|cmd)$/i, ''))
  if (found.some(w => NO_VERB.has(w))) return true
  if (!found.some(w => PROGRAMS.has(w))) return false
  return found.some(w => VERBS.has(w) || /^(build|test|compile|typecheck|type-check|e2e|spec)/.test(w))
}

/**
 * The signals of one shell call, for the hook phase it is in.
 * @param {Record<string, any>} payload a PreToolUse, PostToolUse or PostToolUseFailure payload
 * @param {{ project?: string, gitBranch(cwd: string): string | null }} opts
 */
export function commandSignals(payload, { project, gitBranch }) {
  const input = payload.tool_input
  const command = input?.command
  if (typeof command !== 'string' || !mightSignal(command)) return []
  const phase = ['PreToolUse', 'PostToolUse', 'PostToolUseFailure'].indexOf(payload.hook_event_name)
  const { segs, gates } = classifySegments(command, typeof payload.cwd === 'string' ? payload.cwd : null)
  // A backgrounded command is still running: no outcome yet
  if (phase < 0 || !segs.length || (phase === 1 && input.run_in_background)) return []

  let outcomes
  let error = null
  let exitCode = null
  let text = ''
  let interrupted = false
  if (phase === 0) {
    outcomes = segs.map(() => 'start')
  } else if (phase === 1) {
    const resp = payload.tool_response
    const isObject = resp && typeof resp === 'object'
    interrupted = isObject && resp.interrupted === true
    text = plain(isObject ? [resp.stdout, resp.stderr].map(v => v || '').join('\n') : resp)
    outcomes = segs.map(s => interrupted ? 'fail' : !s.masked ? 'ok' : judged(s.kind, text))
  } else {
    let err = String(payload.error || '')
    interrupted = payload.is_interrupt === true
    const m = /^Exit code (\d+)[ \t\r]*(?:\n|$)/.exec(err)
    if (m) {
      exitCode = Number(m[1])
      err = err.slice(m[0].length)
    }
    text = plain(err)
    error = firstMeaningful(text) || (exitCode !== null ? `exit code ${exitCode}` : '')
    // A lone segment that decides the exit status is the culprit; only a
    // chain needs the output to say which of its segments failed
    const alone = segs.length === 1 && !segs[0].masked && gates === 1
    const pointed = alone ? [] : segs.flatMap((s, i) => prints(FAIL_PRINTS, s.kind, text) ? [i] : [])
    const open = segs.flatMap((s, i) => s.masked ? [] : [i])
    const allKnown = gates === new Set(open.map(i => segs[i].seg)).size
    const blamed = pointed[0] ?? (allKnown ? open[0] : undefined)
    outcomes = segs.map((s, i) => interrupted || i === blamed || (s.masked && pointed.includes(i)) ? 'fail' : null)
  }

  const out = []
  for (const [i, s] of segs.entries()) {
    const outcome = outcomes[i]
    if (!outcome) continue
    const sig = { kind: SIGNAL_NAMES[s.kind][['start', 'ok', 'fail'].indexOf(outcome)] }
    const target = s.target || nameOf(s.dir) || project
    if (target) sig.target = clip(target, 80)
    if (s.kind === 'push') {
      const branch = 'branch' in s ? s.branch : s.dir ? gitBranch(s.dir) : null
      if (branch) {
        sig.branch = clip(branch, 120)
        sig.toDefault = 'toDefault' in s ? s.toDefault : DEFAULT_BRANCHES.includes(branch)
      }
    }
    sig.command = clip(command, 160)
    if (outcome === 'fail') {
      if (interrupted) sig.interrupted = true
      if (error) sig.error = clip(error, 200)
      if (exitCode !== null) sig.exitCode = exitCode
      const detail = failureDetail(s.kind, text)
      if (detail) sig.detail = clip(detail, 120)
    }
    if (!out.some(o => o.kind === sig.kind && o.target === sig.target && o.branch === sig.branch)) out.push(sig)
  }
  return out.slice(0, MAX_SIGNALS)
}
