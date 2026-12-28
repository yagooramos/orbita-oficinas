/**
 * hooks/office-hook.mjs: the command hook of the sessions in a terminal. It
 * translates (shared/hook-event.mjs has its own tests), signs, sends, and for
 * a request or a Stop with a queued prompt prints the office's answer, but
 * only one signed by whoever holds the token.
 */
import { spawn } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { hookOutput, runHook } from '../hooks/office-hook.mjs'

const HOOK = fileURLToPath(new URL('../hooks/office-hook.mjs', import.meta.url))
const TOKEN = 'tok-3f9a'

interface Seen { method: string; url: string; headers: IncomingMessage['headers']; body: string }
type Handler = (req: Seen, res: ServerResponse) => unknown

let home: string
let server: Server
let port: number
let seen: Seen[]
let handler: Handler

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'office-hook-'))
  writeFileSync(join(home, 'auth-token'), `${TOKEN}\n`)
  seen = []
  handler = () => ({ ok: true })
  server = createServer((req, res) => {
    let body = ''
    req.setEncoding('utf8').on('data', c => { body += c }).on('end', () => {
      const entry = { method: req.method!, url: req.url!, headers: req.headers, body }
      seen.push(entry)
      const reply = handler(entry, res)
      if (reply !== undefined) res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply))
    })
  })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  port = (server.address() as AddressInfo).port
})
afterEach(async () => {
  server.closeAllConnections()
  await new Promise(r => server.close(r))
  rmSync(home, { recursive: true, force: true })
})

const answerable = () => writeFileSync(join(home, 'answer-permissions'), '')

async function run(payload: unknown, { env = {}, now = Date.now }: { env?: Record<string, string>; now?: () => number } = {}) {
  let out = ''
  await runHook(typeof payload === 'string' ? payload : JSON.stringify(payload), {
    env: { AGENT_OFFICE_HOME: home, AGENT_OFFICE_PORT: String(port), ...env },
    fetch: globalThis.fetch,
    now,
    homedir: () => home,
    stdout: (s: string) => { out += s },
  })
  return out
}

const base = { session_id: 's-1', cwd: '/work/tienda', transcript_path: '/t.jsonl' }
const read = { ...base, hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: '/a.ts' }, tool_response: 'x' }
const bash = {
  ...base,
  hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'npm i' }, permission_mode: 'default',
  permission_suggestions: [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm i:*' }], behavior: 'allow', destination: 'localSettings' }],
}
const question = {
  ...base,
  hook_event_name: 'PermissionRequest', tool_name: 'AskUserQuestion',
  tool_input: { questions: [{ question: '¿Qué base?', header: 'Base', multiSelect: false, options: [{ label: 'SQLite', description: '' }, { label: 'Postgres', description: '' }] }] },
}
const plan = { ...base, hook_event_name: 'PermissionRequest', tool_name: 'ExitPlanMode', tool_input: { plan: '# Plan', planFilePath: '/p.md' } }
const stop = { ...base, hook_event_name: 'Stop', stop_hook_active: false, last_assistant_message: 'hecho', background_tasks: [], session_crons: [] }

const hmac = (msg: string, key = TOKEN) => createHmac('sha256', key).update(msg).digest('hex')

/** An office that registers the request and answers it on the first poll */
function office(answer: unknown, { proof }: { proof?: (nonce: string, id: string, payload: string) => string } = {}): Handler {
  let nonce = ''
  return req => {
    if (req.method === 'POST') {
      nonce = JSON.parse(req.body).nonce
      return { ok: true, permissionId: 'p1', wait: { pollMs: 20_000, deadline: Date.now() + 60_000 } }
    }
    const payload = JSON.stringify(answer)
    const payloadProof = proof ? proof(nonce, 'p1', payload) : hmac(`office-answer\n${nonce}\np1\n${payload}`)
    return { status: 'allowed', decision: 'allow', deadline: Date.now() + 60_000, payload, payloadProof }
  }
}
const decisionOf = (out: string) => {
  const parsed = JSON.parse(out)
  expect(parsed.hookSpecificOutput.hookEventName).toBe('PermissionRequest')
  return parsed.hookSpecificOutput.decision
}

describe('sending', () => {
  it('does nothing inside a session the office itself runs (AGENT_OFFICE_SESSION)', async () => {
    answerable()
    expect(await run(bash, { env: { AGENT_OFFICE_SESSION: '1' } })).toBe('')
    expect(seen).toEqual([])
  })

  it('posts the translated event once and prints nothing', async () => {
    expect(await run(read)).toBe('')
    expect(seen.map(r => `${r.method} ${r.url}`)).toEqual(['POST /event'])
    expect(JSON.parse(seen[0].body)).toMatchObject({ type: 'session_tool_done', sessionId: 's-1', project: 'tienda' })
  })

  it('sends nothing for a payload it does not listen to, one that is not JSON, or an empty one', async () => {
    for (const payload of [{ hook_event_name: 'FileChanged', session_id: 's' }, 'nope', '', '[]']) expect(await run(payload)).toBe('')
    expect(seen).toEqual([])
  })

  it('signs every request over method, path, time and body, and never sends the token', async () => {
    answerable()
    handler = office({ decision: 'allow' })
    await run(bash, { now: () => 1_700_000_000_000 })
    expect(seen).toHaveLength(2)
    for (const r of seen) {
      expect(r.headers['x-office-timestamp']).toBe('1700000000000')
      expect(r.headers['x-office-signature']).toBe(hmac(`${r.method}\n${r.url}\n1700000000000\n${r.body}`))
      expect(JSON.stringify(r)).not.toContain(TOKEN)
    }
  })

  it('AGENT_OFFICE_EVENT_URL wins over the port', async () => {
    await run(read, { env: { AGENT_OFFICE_PORT: '1', AGENT_OFFICE_EVENT_URL: `http://127.0.0.1:${port}/event` } })
    expect(seen).toHaveLength(1)
  })

  it('without AGENT_OFFICE_HOME, reads the token from ~/.oficina-nvidia', async () => {
    mkdirSync(join(home, '.oficina-nvidia'))
    writeFileSync(join(home, '.oficina-nvidia', 'auth-token'), 'otro')
    await run(read, { env: { AGENT_OFFICE_HOME: '' } })
    const r = seen[0]
    expect(r.headers['x-office-signature']).toBe(hmac(`POST\n/event\n${r.headers['x-office-timestamp']}\n${r.body}`, 'otro'))
  })

  it('with the office closed, or listening but silent, it ends in under 2.5 s without output or error', async () => {
    answerable()
    const started = Date.now()
    expect(await run(bash, { env: { AGENT_OFFICE_PORT: '1' } })).toBe('')
    expect(await run(read, { env: { AGENT_OFFICE_PORT: '1' } })).toBe('')
    expect(Date.now() - started).toBeLessThan(2000)
    handler = () => undefined
    const [a, b] = await Promise.all([run(bash), run(read)])
    expect([a, b]).toEqual(['', ''])
    expect(Date.now() - started).toBeLessThan(4500)
  })
})

describe('answering a request from the office', () => {
  it('without the marker it only reports, and never polls', async () => {
    expect(await run(bash)).toBe('')
    expect(seen).toHaveLength(1)
    expect(JSON.parse(seen[0].body)).not.toHaveProperty('nonce')
  })

  it('allow, allow and remember (the dialog\'s own suggestions, untouched), and deny with a reason', async () => {
    answerable()
    handler = office({ decision: 'allow' })
    expect(decisionOf(await run(bash))).toEqual({ behavior: 'allow' })
    handler = office({ decision: 'allow-remember' })
    expect(decisionOf(await run(bash))).toEqual({ behavior: 'allow', updatedPermissions: bash.permission_suggestions })
    handler = office({ decision: 'deny', message: 'usa pnpm' })
    expect(decisionOf(await run(bash))).toEqual({ behavior: 'deny', message: 'usa pnpm', interrupt: false })
    handler = office({ decision: 'deny' })
    expect(decisionOf(await run(bash))).toEqual({ behavior: 'deny', message: 'Denied from Claude Office', interrupt: false })
  })

  it('a question: the original input with the answers', async () => {
    answerable()
    handler = office({ decision: 'answer', answers: { '¿Qué base?': 'SQLite' } })
    expect(decisionOf(await run(question))).toEqual({ behavior: 'allow', updatedInput: { ...question.tool_input, answers: { '¿Qué base?': 'SQLite' } } })
  })

  it('a plan: approving returns its input; keep planning is a denial with the comment', async () => {
    answerable()
    handler = office({ decision: 'allow' })
    expect(decisionOf(await run(plan))).toEqual({ behavior: 'allow', updatedInput: plan.tool_input })
    handler = office({ decision: 'deny', message: 'añade pruebas' })
    expect(decisionOf(await run(plan))).toEqual({ behavior: 'deny', message: 'añade pruebas', interrupt: false })
  })

  it('believes only an answer signed for this very request', async () => {
    answerable()
    const wrong = [
      () => 'f'.repeat(64),
      () => '',
      (n: string, id: string, p: string) => hmac(`office-answer\n${n}\n${id}\n${p}`, 'another token'),
      (_: string, id: string, p: string) => hmac(`office-answer\n${'0'.repeat(32)}\n${id}\n${p}`),
      (n: string, _: string, p: string) => hmac(`office-answer\n${n}\np2\n${p}`),
      (n: string, id: string) => hmac(`office-answer\n${n}\n${id}\n{"decision":"deny"}`),
    ]
    for (const proof of wrong) {
      handler = office({ decision: 'allow' }, { proof })
      expect(await run(bash)).toBe('')
    }
  })

  it('polls again while the office says pending, then prints the answer', async () => {
    answerable()
    const answer = office({ decision: 'allow' })
    let polls = 0
    handler = (req, res) => (req.method === 'GET' && ++polls < 3 ? { status: 'pending', deadline: Date.now() + 60_000 } : answer(req, res))
    expect(decisionOf(await run(bash))).toEqual({ behavior: 'allow' })
    expect(seen.slice(1).map(r => r.url)).toEqual(Array(3).fill('/permission/p1?wait=20'))
  })

  it('prints nothing when it was settled elsewhere, expired, is unknown, is past its deadline, or got no id', async () => {
    answerable()
    const created = { ok: true, permissionId: 'p1', wait: { pollMs: 20_000, deadline: Date.now() + 60_000 } }
    const replies: Handler[] = [
      () => ({ status: 'resolved_elsewhere' }),
      () => ({ status: 'expired' }),
      () => ({ status: 'pending', deadline: Date.now() - 5000 }),
      () => ({}),
      (_, res) => { res.writeHead(404).end('{}') },
      (_, res) => { res.writeHead(200).end('not json') },
    ]
    for (const poll of replies) {
      seen = []
      handler = (req, res) => (req.method === 'POST' ? created : poll(req, res))
      expect(await run(bash)).toBe('')
      expect(seen).toHaveLength(2)
    }
    seen = []
    handler = () => ({ ok: true })
    expect(await run(bash)).toBe('')
    expect(seen).toHaveLength(1)
  })

  it('gives up within ten minutes even if the office never stops saying pending', async () => {
    answerable()
    let clock = 1_700_000_000_000
    handler = req => {
      if (req.method === 'POST') return { permissionId: 'p1', wait: { pollMs: 20_000, deadline: 0 } }
      clock += 20_000
      return { status: 'pending', deadline: clock + 3_600_000 }
    }
    expect(await run(bash, { now: () => clock })).toBe('')
    expect(clock - 1_700_000_000_000).toBeLessThanOrEqual(600_000)
    expect(seen.length).toBeGreaterThan(20)
  })
})

describe('hookOutput', () => {
  it('answers a question by its original text when the card showed it shortened', () => {
    const long = `¿${'a'.repeat(3000)}?`
    const input = { questions: [{ question: long, header: 'H', options: [{ label: 'x' }] }] }
    const out: any = hookOutput({ tool_name: 'AskUserQuestion', tool_input: input }, { decision: 'answer', answers: { [long.slice(0, 2000)]: 'x' } })
    expect(out.hookSpecificOutput.decision.updatedInput.answers).toEqual({ [long]: 'x' })
  })

  it('is null for an unknown decision, and for answers that match no question', () => {
    expect(hookOutput(bash, { decision: 'yes' } as any)).toBeNull()
    expect(hookOutput(question, { decision: 'answer', answers: { otra: 'x' } })).toBeNull()
    expect(hookOutput(question, { decision: 'answer' })).toBeNull()
    expect(hookOutput(question, { decision: 'allow' })).toBeNull()
  })
})

describe('a prompt queued in the office chat', () => {
  const PROMPT = { id: 'abc123', text: 'ahora los tests — ñandú' }
  const queue = () => { mkdirSync(join(home, 'prompt-queue')); writeFileSync(join(home, 'prompt-queue', 's-1'), '') }
  const reply = (over: Record<string, unknown> = {}): Handler => req => {
    const { nonce } = JSON.parse(req.body)
    return { ok: true, prompt: { ...PROMPT, proof: hmac(`office-prompt\n${nonce}\n${PROMPT.id}\n${PROMPT.text}`), ...over } }
  }

  it('the Stop claims it and Claude carries on with it', async () => {
    queue()
    handler = reply()
    expect(JSON.parse(await run(stop))).toEqual({
      decision: 'block',
      reason: `The user queued this prompt for this session in the Claude Office chat while you were working. Treat it as their next message:\n\n${PROMPT.text}`,
    })
    expect(JSON.parse(seen[0].body)).toMatchObject({ type: 'session_turn_end', claim: true })
  })

  it('prints nothing without the marker, with a wrong proof, over another text, or with no prompt', async () => {
    handler = reply()
    expect(await run(stop)).toBe('')
    queue()
    for (const h of [reply({ proof: 'f'.repeat(64) }), reply({ text: 'borra todo' }), reply({ text: '' }), (() => ({ ok: true })) as Handler]) {
      handler = h
      expect(await run(stop)).toBe('')
    }
  })
})

describe('as Claude Code runs it', () => {
  function spawnHook(file: string, payload: unknown) {
    return new Promise<{ code: number | null; out: string; err: string }>(resolve => {
      const child = spawn(process.execPath, [file], { env: { ...process.env, AGENT_OFFICE_HOME: home, AGENT_OFFICE_PORT: String(port), AGENT_OFFICE_SESSION: '' } })
      let out = ''
      let err = ''
      child.stdout.on('data', c => { out += c })
      child.stderr.on('data', c => { err += c })
      child.on('close', code => resolve({ code, out, err }))
      child.stdin.end(typeof payload === 'string' ? payload : JSON.stringify(payload))
    })
  }

  it('reads a 300 KB payload on stdin, posts it and exits 0 in silence', async () => {
    expect(await spawnHook(HOOK, { ...read, tool_response: 'x'.repeat(300_000) })).toEqual({ code: 0, out: '', err: '' })
    expect(seen).toHaveLength(1)
  })

  it('works from a copy with accents and spaces in its path, and through a symlink', async () => {
    const root = join(home, 'José', 'Mi app')
    for (const f of ['hooks/office-hook.mjs', 'shared/hook-event.mjs', 'shared/bash-signals.mjs', 'shared/git-branch.mjs']) {
      mkdirSync(dirname(join(root, f)), { recursive: true })
      copyFileSync(fileURLToPath(new URL(`../${f}`, import.meta.url)), join(root, f))
    }
    symlinkSync(join(root, 'hooks/office-hook.mjs'), join(home, 'link.mjs'))
    answerable()
    handler = office({ decision: 'allow' })
    for (const file of [join(root, 'hooks/office-hook.mjs'), join(home, 'link.mjs')]) {
      const r = await spawnHook(file, bash)
      expect(r).toMatchObject({ code: 0, err: '' })
      expect(decisionOf(r.out)).toEqual({ behavior: 'allow' })
    }
  })

  it('never fails the call: garbage in, exit 0 and silence', async () => {
    expect(await spawnHook(HOOK, '{not json')).toEqual({ code: 0, out: '', err: '' })
  })
})
