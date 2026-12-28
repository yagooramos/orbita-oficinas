#!/usr/bin/env node
/**
 * office-hook.mjs - the command hook of the Claude Code sessions in a
 * terminal: tells the office what happens in them, and brings back the
 * answer given there. Needs only the Node that runs it.
 *
 * It never gets in the way: whatever fails (no office, a bad payload, an
 * answer it cannot trust) it prints nothing and exits 0, and the terminal's
 * own dialog stays in charge. Three ways of sending:
 *
 *   post   one POST, bounded at 1 s
 *   wait   a permission, a question or a plan the office may answer: POST,
 *          then poll until it is decided, for at most ten minutes
 *   claim  a Stop with a prompt queued in the office chat: one POST, whose
 *          reply carries the prompt Claude goes on with
 *
 * Trust. The token of $AGENT_OFFICE_HOME/auth-token never travels: it signs
 * each request, and the office signs its answers over a nonce this hook
 * made. Another program listening on the port cannot do that, so nothing it
 * says is printed. The output itself is always built here.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gitBranch } from '../shared/git-branch.mjs'
import { requestDecision, toOfficeEvent } from '../shared/hook-event.mjs'

const POST_TIMEOUT_MS = 1000
/** Longer when the reply matters: Claude is stopped anyway. */
const ANSWER_TIMEOUT_MS = 2000
const POLL_MARGIN_MS = 5000
const POLL_MAX_S = 30
/** Just under the 600 s Claude Code gives a hook. */
const WAIT_MAX_MS = 590_000
/** How far past its deadline a request may still read as pending. */
const LATE_MS = 2000
const PROMPT_MAX = 2000
const PROMPT_INTRO = 'The user queued this prompt for this session in the Claude Office chat while you were working. Treat it as their next message:\n\n'

const parse = json => { try { return JSON.parse(json) } catch { return null } }

/**
 * @typedef {{ decision: string, message?: string, answers?: Record<string, string> }} Answer
 * @param {any} payload the PermissionRequest as Claude Code sent it
 * @param {Answer} answer the office's
 * @returns {object | null} what to print, or null for nothing
 */
export function hookOutput(payload, answer) {
  const decision = requestDecision(payload.tool_name, payload.tool_input, payload.permission_suggestions, answer)
  if (!decision) return null
  return { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: decision.behavior === 'deny' ? { ...decision, interrupt: false } : decision } }
}

/** Talks to the office at `eventUrl`, signing with `token`. */
function officeClient({ eventUrl, token, fetch, now }) {
  const hmac = message => createHmac('sha256', token).update(message).digest('hex')

  return {
    /** @returns {Promise<any>} the JSON of the reply, or null for any failure */
    async request(method, url, body, timeoutMs) {
      const { pathname, search } = new URL(url)
      const timestamp = String(now())
      const headers = { 'Content-Type': 'application/json' }
      if (token) {
        headers['X-Office-Timestamp'] = timestamp
        headers['X-Office-Signature'] = hmac(`${method}\n${pathname}${search}\n${timestamp}\n${body}`)
      }
      try {
        const res = await fetch(url, { method, headers, redirect: 'error', signal: AbortSignal.timeout(timeoutMs), ...(body ? { body } : {}) })
        return res.ok ? parse(await res.text()) : null
      } catch {
        return null
      }
    },
    post(event, timeoutMs) {
      return this.request('POST', eventUrl, JSON.stringify(event), timeoutMs)
    },
    /** Did whoever holds the token sign `message`? */
    signed(message, proof) {
      if (!token || typeof proof !== 'string') return false
      const [expected, given] = [Buffer.from(hmac(message)), Buffer.from(proof)]
      return expected.length === given.length && timingSafeEqual(expected, given)
    },
  }
}

/** The office's answer to a request, or null when it was not given here. */
async function waitForAnswer(office, eventUrl, event, now) {
  const until = now() + WAIT_MAX_MS
  const created = await office.post(event, ANSWER_TIMEOUT_MS)
  const id = created?.permissionId
  if (typeof id !== 'string' || !id) return null
  const pollS = Math.min(POLL_MAX_S, Math.max(1, Math.trunc((created.wait?.pollMs || 20_000) / 1000)))
  const base = eventUrl.replace(/\/event$/, '')

  while (now() < until) {
    const waitS = Math.max(1, Math.min(pollS, Math.trunc((until - now()) / 1000)))
    const reply = await office.request('GET', `${base}/permission/${encodeURIComponent(id)}?wait=${waitS}`, '', waitS * 1000 + POLL_MARGIN_MS)
    if (reply?.status === 'allowed' || reply?.status === 'denied') {
      const { payload, payloadProof } = reply
      return office.signed(`office-answer\n${event.nonce}\n${id}\n${payload}`, payloadProof) ? parse(payload) : null
    }
    if (reply?.status !== 'pending' || (reply.deadline && now() > reply.deadline + LATE_MS)) return null
  }
  return null
}

/** The prompt the office hands a Stop, as the output that makes Claude go on. */
async function claimPrompt(office, event) {
  const prompt = (await office.post(event, ANSWER_TIMEOUT_MS))?.prompt
  const text = typeof prompt?.text === 'string' ? prompt.text.slice(0, PROMPT_MAX) : ''
  if (!text.trim() || !office.signed(`office-prompt\n${event.nonce}\n${prompt.id}\n${text}`, prompt.proof)) return null
  return { decision: 'block', reason: PROMPT_INTRO + text }
}

/**
 * One run of the hook.
 * @param {string} stdin the payload
 * @param {{ env: Record<string, string | undefined>, fetch: typeof globalThis.fetch, now: () => number, homedir: () => string, stdout: (s: string) => void }} deps
 */
export async function runHook(stdin, { env, fetch, now, homedir, stdout }) {
  // The office follows its own sessions from inside: this would tell it twice
  if (env.AGENT_OFFICE_SESSION) return
  const payload = parse(stdin)
  const officeHome = env.AGENT_OFFICE_HOME || join(homedir(), '.oficina-nvidia')
  const translated = toOfficeEvent(payload, {
    answerable: existsSync(join(officeHome, 'answer-permissions')),
    hasQueuedPrompt: id => existsSync(join(officeHome, 'prompt-queue', id)),
    randomHex: () => randomBytes(16).toString('hex'),
    gitBranch,
  })
  if (!translated) return

  let token = ''
  try { token = readFileSync(join(officeHome, 'auth-token'), 'utf8').trim() } catch { /* unsigned: the office refuses it */ }
  // 127.0.0.1 and not localhost, which may resolve to ::1 and to someone else's server
  const eventUrl = env.AGENT_OFFICE_EVENT_URL || `http://127.0.0.1:${env.AGENT_OFFICE_PORT || 3344}/event`
  const office = officeClient({ eventUrl, token, fetch, now })
  const { event, mode } = translated

  let output = null
  if (mode === 'wait') {
    const answer = await waitForAnswer(office, eventUrl, event, now)
    output = answer && hookOutput(payload, answer)
  } else if (mode === 'claim') {
    output = await claimPrompt(office, event)
  } else {
    await office.post(event, POST_TIMEOUT_MS)
  }
  if (output) stdout(JSON.stringify(output))
}

function isMainModule() {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isMainModule()) {
  let output = ''
  try {
    let stdin = ''
    for await (const chunk of process.stdin.setEncoding('utf8')) stdin += chunk
    await runHook(stdin, { env: process.env, fetch: globalThis.fetch, now: Date.now, homedir, stdout: s => { output += s } })
  } catch { /* never a reason to stop Claude */ }
  // exit(), once the output is out: an idle keep-alive socket must not hold Claude up
  process.stdout.write(output, () => process.exit(0))
}
