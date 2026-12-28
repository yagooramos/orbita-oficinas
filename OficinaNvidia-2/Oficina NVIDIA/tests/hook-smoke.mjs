/**
 * hook-smoke - runs the real hooks/office-hook.mjs end to end against a stub
 * office, the way Claude Code runs it (Node with the hook as its argument, no
 * shell, payload on stdin). Built for the Windows and macOS CI jobs, where the
 * vitest suite cannot run whole, but it works on any OS:
 *
 *   node tests/hook-smoke.mjs
 *
 * It catches, on the platform it runs on:
 * - a hang, or a hook that exits non-zero (exit 2 blocks the tool call)
 * - a hook that never reaches the office
 * - a permission or a queued prompt whose answer is not printed (the paths
 *   where the hook reads the office's reply and checks its signature)
 * - an install that does not run from a folder with spaces and accents
 *
 * Not named *.test.* so vitest does not pick it up; exits 1 on failure.
 */

import { spawn } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installHooks } from '../scripts/claude-hooks.mjs'

// Why: a healthy run takes well under a second; 20 s leaves room for a cold Windows runner without letting a hang pass.
const HANG_MS = 20_000

// Why: a tool_response this big is what real Read/Bash calls send, and it is
// over the 32 KB Windows command-line limit (#72), so it proves the payload
// travels on stdin and never through an argument.
const BIG_RESPONSE = 'x'.repeat(200_000)

const failures = []
const fail = msg => { failures.push(msg); console.error(`FAIL ${msg}`) }

// ---------------------------------------------------------------------------
// 1. The hook, copied to an awkward folder and registered by the installer
// ---------------------------------------------------------------------------
// An empty office home: no auth-token, no answer-permissions marker, so the
// hook posts once and never waits for an answer
const home = mkdtempSync(join(tmpdir(), 'agent-office-smoke-'))
const app = join(home, 'José', 'Mi app')
for (const dir of ['hooks', 'shared']) cpSync(fileURLToPath(new URL(`../${dir}`, import.meta.url)), join(app, dir), { recursive: true })
const settingsFile = join(home, '.claude', 'settings.json')
installHooks(settingsFile, join(app, 'hooks', 'office-hook.mjs'), process.execPath)
const HOOK = JSON.parse(readFileSync(settingsFile, 'utf8')).hooks.PostToolUse[0].hooks[0]

// ---------------------------------------------------------------------------
// 2. The hook against a stub office
// ---------------------------------------------------------------------------
const posts = []
// Each POST's X-Office-Signature ('' when unsigned): tells a failing claim's cause apart
const signed = []
// The token the runs of 3. and 4. sign with and the stub proves it holds
const TOKEN = 'smoke-token'
const PROMPT = { id: 'abcd1234abcd1234', text: 'run the smoke test — twice' }
// The nonce of the last answerable request, which its answer is signed over
let nonce = ''
const server = createServer((req, res) => {
  let body = ''
  req.setEncoding('utf8').on('data', c => { body += c }).on('end', () => {
    if (req.method === 'POST' && req.url === '/event') {
      posts.push(body)
      signed.push(typeof req.headers['x-office-signature'] === 'string' ? req.headers['x-office-signature'] : '')
    }
    let reply = { ok: true }
    const sign = message => createHmac('sha256', TOKEN).update(message).digest('hex')
    if (req.method === 'GET') {
      const payload = '{"decision":"deny","message":"usa pnpm"}'
      reply = { status: 'denied', payload, payloadProof: sign(`office-answer\n${nonce}\np1\n${payload}`) }
    }
    try {
      const event = JSON.parse(body)
      // Answer a Stop's claim as server/index.js does (promptProof)
      if (event.claim && event.nonce) {
        reply = { ok: true, prompt: { ...PROMPT, proof: sign(`office-prompt\n${event.nonce}\n${PROMPT.id}\n${PROMPT.text}`) } }
      } else if (event.nonce) {
        nonce = event.nonce
        reply = { ok: true, permissionId: 'p1', wait: { pollMs: 1000, deadline: Date.now() + 60_000 } }
      }
    } catch {}
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply))
  })
})
await new Promise(res => server.listen(0, '127.0.0.1', res))
const port = server.address().port

const payload = {
  session_id: 'smoke-session',
  transcript_path: join(home, 'transcript.jsonl'),
  cwd: home,
  hook_event_name: 'PostToolUse',
  tool_name: 'Bash',
  tool_input: { command: 'echo hi' },
  tool_response: { stdout: BIG_RESPONSE, stderr: '', interrupted: false },
}

const env = { ...process.env, AGENT_OFFICE_HOME: home, AGENT_OFFICE_PORT: String(port) }
delete env.AGENT_OFFICE_EVENT_URL
delete env.AGENT_OFFICE_SESSION

/** The hook on one payload: its exit status ('hung' past HANG_MS), stdout and stderr. */
function runHook(hookPayload) {
  return new Promise(resolve => {
    const child = spawn(HOOK.command, HOOK.args, { env, stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', c => { stdout += c })
    child.stderr.setEncoding('utf8').on('data', c => { stderr += c })
    const timer = setTimeout(() => { child.kill(); resolve({ status: 'hung', stdout, stderr }) }, HANG_MS)
    child.on('error', err => { clearTimeout(timer); resolve({ status: `spawn error: ${err.message}`, stdout, stderr }) })
    child.on('close', status => { clearTimeout(timer); resolve({ status, stdout, stderr }) })
    child.stdin.on('error', () => {}) // a hook that dies early closes stdin under us
    child.stdin.end(JSON.stringify(hookPayload))
  })
}

const started = Date.now()
const result = await runHook(payload)
const ms = Date.now() - started

if (result.status === 'hung') fail(`the hook was still running after ${HANG_MS / 1000} s`)
else if (result.status !== 0) fail(`the hook exited ${result.status}`)
if (result.stderr.trim()) fail(`the hook wrote to stderr:\n${result.stderr.trim()}`)
if (posts.length !== 1) fail(`expected 1 POST /event, got ${posts.length}`)
else {
  try {
    const event = JSON.parse(posts[0])
    if (event.sessionId !== 'smoke-session' && event.session_id !== 'smoke-session') fail(`the event is for another session: ${posts[0].slice(0, 200)}`)
  } catch {
    fail(`the POST body is not JSON: ${posts[0].slice(0, 200)}`)
  }
}

// ---------------------------------------------------------------------------
// 3. A Stop claims a prompt queued in the office chat
// ---------------------------------------------------------------------------
// The session's marker and a token file: the hook signs, POSTs in the
// foreground, checks the stub's proof and prints the block decision
writeFileSync(join(home, 'auth-token'), `${TOKEN}\n`)
mkdirSync(join(home, 'prompt-queue'))
writeFileSync(join(home, 'prompt-queue', 'smoke-session'), '')
const claim = await runHook({
  session_id: 'smoke-session', transcript_path: join(home, 'transcript.jsonl'), cwd: home,
  hook_event_name: 'Stop', stop_hook_active: false, last_assistant_message: 'done', background_tasks: [], session_crons: [],
})
if (claim.status === 'hung') fail(`the Stop claim was still running after ${HANG_MS / 1000} s`)
else if (claim.status !== 0) fail(`the Stop claim exited ${claim.status}`)
if (claim.stderr.trim()) fail(`the Stop claim wrote to stderr:\n${claim.stderr.trim()}`)
try {
  const out = JSON.parse(claim.stdout)
  if (out.decision !== 'block' || !String(out.reason).endsWith(`\n\n${PROMPT.text}`)) fail(`the Stop claim printed the wrong decision: ${claim.stdout.slice(0, 300)}`)
} catch {
  // Say which step broke: no POST at all, a POST without claim (the marker
  // was not seen), an unsigned one (no token read), or a reply not acted on
  let seen = 'no POST reached the stub'
  if (posts.length >= 2) {
    let claimed = false
    try { claimed = JSON.parse(posts[posts.length - 1]).claim === true } catch {}
    seen = `the POST had claim=${claimed}, signature=${JSON.stringify(signed[signed.length - 1])}`
  }
  fail(`the Stop claim printed no block decision: ${JSON.stringify(claim.stdout.slice(0, 300))} (${seen})`)
}

// ---------------------------------------------------------------------------
// 4. A permission is answered from the office
// ---------------------------------------------------------------------------
writeFileSync(join(home, 'answer-permissions'), '')
const asked = await runHook({ session_id: 'smoke-session', cwd: home, hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'npm i' } })
const wanted = JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'deny', message: 'usa pnpm', interrupt: false } } })
if (asked.status !== 0 || asked.stdout !== wanted) fail(`the permission printed ${JSON.stringify(asked.stdout.slice(0, 300))} (exit ${asked.status}) ${asked.stderr.trim()}`)

server.close()
rmSync(home, { recursive: true, force: true })

if (failures.length) process.exit(1)
console.log(`ok: the hook ran in ${ms} ms, posted ${posts[0].length} bytes to the stub office, claimed a queued prompt and brought back an answer`)
