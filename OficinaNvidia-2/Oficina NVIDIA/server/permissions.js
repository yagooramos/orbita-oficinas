/**
 * permissions.js — answer a Claude Code dialog from the office: a permission,
 * a question (AskUserQuestion) or a plan (ExitPlanMode). One store for all of
 * them, whoever asks, and each is settled exactly once.
 *
 * Two origins. `office`: a session the office itself runs with the Agent SDK
 * (server/office-sessions). Nobody else can answer it, so it has no deadline
 * and later activity of the session never releases it: it ends with an answer
 * here or when the manager withdraws it (settle), and onSettled hands the
 * answer over. `external` (the rest of this comment): a session in a
 * terminal, which can always be answered there as well.
 *
 * When Claude Code stops at "Do you want to create probe.txt?" its
 * PermissionRequest hook fires, and whatever that hook prints decides the
 * dialog: `{"behavior":"allow"}` is option 1, the same with the dialog's own
 * `permission_suggestions` echoed back as `updatedPermissions` is option 2
 * (allow and remember), `{"behavior":"deny"}` is option 3, and printing
 * nothing leaves the terminal dialog in charge. The hook is never cancelled
 * when the user answers in the terminal; its late output is simply ignored.
 *
 * The hook builds that output itself from the office's answer: { decision:
 * allow | allow-remember | deny | answer, message?, answers? }. It never prints
 * server-supplied JSON, and it checks a signature over the whole answer
 * (payload / payloadProof, see answerFor), so a port squatter cannot slip in an `updatedInput` or a rule the dialog never
 * offered. It trusts the word only when the office proves it holds the token:
 * the hook sends a random nonce on the POST, and the poll reply carries the
 * decision plus a proof = HMAC(token, nonce + permissionId + decision) the
 * hook verifies before printing anything. A squatter has never seen the token
 * and cannot forge the proof, so its answers print nothing.
 *
 * So the office works like this. The tracker POSTs the PermissionRequest as a
 * `session_needs_you {kind: permission, answerable: true}` and, for that one
 * event, waits for the answer: the /event response carries a permissionId and
 * the hook long-polls GET /permission/:id until the server says it is over.
 * A click in the office POSTs /permission/:id and the hook builds and prints
 * the matching output from the decision word (never server-supplied JSON, and
 * only after verifying the token-proof). What the session does afterwards may
 * mean the dialog was answered elsewhere, and then the pending record is
 * released as `resolved_elsewhere` so the hook exits without printing and a
 * late click here gets a 409: the asking call's own PostToolUse (matched by
 * tool name and the hook's callKey, never another call of the same tool), the
 * end of the asking thread's batch, that thread's next tool call, the asking
 * worker finishing, Stop, UserPromptSubmit, a new PermissionRequest,
 * SessionEnd — and Claude Code's session registry leaving "waiting" (the
 * dialog closed, an Esc included, which fires no hook). server/index.js
 * decides which (releasePermissions). The terminal always wins.
 *
 * Expiry. A headless `claude -p` session auto-denies the call the moment all
 * PermissionRequest hooks finish and never fires a Notification, so a long
 * office wait would stall it: a pending permission expires after
 * PERMISSION_WAIT_MS (15 s) unless the session is known to be interactive, in
 * which case it may wait PERMISSION_WAIT_MAX_MS (10 min — the hook's default
 * timeout is 600 s). A session is "known to be interactive" once a
 * Notification-derived needs-you has been seen for its session_id, for this
 * request or earlier; Notification{permission_prompt} fires ~6 s after
 * PermissionRequest when the user is not looking at the terminal, which is
 * exactly when the office matters, so the deadline is extended then.
 *
 *   store.create(fields)                  -> { permission, wait: { pollMs, deadline } }
 *   GET  /permission/:id?wait=<s>         (token) long-poll: { status, deadline, decision?, proof? }
 *   POST /permission/:id { decision, message?, answers? }   (UI token or token)
 *   GET  /permissions                     (open) the pending ones; the command line and
 *                                         the suggestions only with a token (redactPermission)
 *
 * Broadcasts: permission_request on creation, permission_extended when a
 * deadline moves, permission_resolved {permissionId, status, decidedBy} on
 * every terminal state. decidedBy is 'office' (a click here), 'terminal'
 * (resolved elsewhere) or 'timeout'. The long-poll reply names the decision
 * word and a proof the office holds the token; the hook builds the output
 * from the word, never from server JSON, and it never carries updatedInput.
 */

import { randomBytes } from 'crypto'
import { cardSuggestions } from '../shared/hook-event.mjs'

function envMs(name, fallback) {
  const n = Number(process.env[name])
  return Number.isFinite(n) && n > 0 ? n : fallback
}

/** How long a pending permission waits for the office before a headless session gets its auto-deny back. */
export const PERMISSION_WAIT_MS = envMs('AGENT_OFFICE_PERMISSION_WAIT_MS', 15_000)
/** The wait once the session is known to be interactive (Notification seen); under the hook's 600 s default timeout. */
export const PERMISSION_WAIT_MAX_MS = envMs('AGENT_OFFICE_PERMISSION_WAIT_MAX_MS', 10 * 60_000)
/** What the hook is told to use per long-poll; each of its curls is bounded to this plus a margin. */
export const PERMISSION_POLL_MS = 20_000
/** The longest GET /permission/:id?wait= the server honours, in seconds. */
export const MAX_LONG_POLL_S = 30
/** A terminal record stays readable this long, so a poll that raced the decision still gets the answer. */
export const RESOLVED_KEEP_MS = 60_000

export const PERMISSION_STATUSES = new Set(['pending', 'allowed', 'denied', 'resolved_elsewhere', 'expired'])
/** The needs-you kinds that are a dialog of Claude Code's, answered by one request here. */
export const DIALOG_KINDS = new Set(['permission', 'question', 'plan'])
export const DECISIONS = new Set(['allow', 'allow-remember', 'deny', 'answer'])
/** The longest reason or comment that goes with a denial. */
export const MESSAGE_MAX = 2000
/** The longest answer to one question. */
export const ANSWER_MAX = 10_000
export const DENY_MESSAGE = 'Denied from Claude Office'

/** What the hook forwards of the dialog's suggestions, checked again: it came over HTTP. */
export const sanitiseSuggestions = cardSuggestions

/**
 * An answer as the kind of request takes it, or { error }. A question wants
 * an answer to each of its questions (and keeps only those); a plan is allowed
 * or sent back; only a permission can be remembered.
 * @returns {{ answer: { decision: string, message?: string, answers?: Record<string, string> } } | { error: string }}
 */
function checkAnswer(rec, raw) {
  const { decision, message, answers } = raw && typeof raw === 'object' ? raw : { decision: raw }
  if (!DECISIONS.has(decision)) return { error: `decision must be one of ${Array.from(DECISIONS).join(', ')}` }
  if (message !== undefined && (typeof message !== 'string' || message.length > MESSAGE_MAX)) return { error: `message must be at most ${MESSAGE_MAX} characters` }
  if (decision === 'deny') return { answer: { decision, ...(message?.trim() ? { message } : {}) } }
  if (rec.kind === 'question') {
    if (decision !== 'answer') return { error: 'A question takes an answer' }
    const given = answers && typeof answers === 'object' ? answers : {}
    const kept = {}
    for (const { question } of rec.questions ?? []) {
      const a = Object.hasOwn(given, question) ? given[question] : undefined
      if (typeof a !== 'string' || !a.trim() || a.length > ANSWER_MAX) return { error: 'Every question needs an answer' }
      kept[question] = a
    }
    return { answer: { decision, answers: kept } }
  }
  if (decision === 'answer') return { error: `A ${rec.kind} is not answered with text` }
  if (decision === 'allow-remember' && (rec.kind !== 'permission' || rec.suppressRemember || rec.suggestions.length === 0)) {
    return { error: 'Nothing to remember: the dialog offered no permission suggestions' }
  }
  return { answer: { decision } }
}

/** Public shape of a record (no timers, no waiters, no answer, and never the nonce). */
function toJSON(rec) {
  const { timer, waiters, forget, nonce, answer, onSettled, ...pub } = rec
  return pub
}

/**
 * A record as a caller without the office token sees it: what the session's
 * hand already shows on GET /sessions (the tool, its one-line summary, the
 * project, the deadline) but not `detail` — the full command, path or tool
 * input — nor what a question or a plan says, nor the suggestions (rules that may quote the command), or the
 * callKey (a hash of the tool input, which would confirm a guessed command).
 * Used for GET /permissions and the WebSocket's
 * read-only connections (server/index.js).
 */
export function redactPermission(rec) {
  if (!rec || typeof rec !== 'object') return rec
  const { detail, suggestions, callKey, questions, plan, sessionTitle, ...rest } = rec
  // The title of one of the office's own sessions is what somebody asked of it
  return rec.origin === 'office' || sessionTitle === undefined ? rest : { ...rest, sessionTitle }
}

/**
 * The pending-permission store. `broadcast` gets every WS event; `now` is
 * injectable for tests. Timers are unref'd so they never keep the process up.
 */
export function createPermissionStore({ broadcast = () => {}, now = Date.now, proof = null, sign = null } = {}) {
  /** @type {Map<string, object>} id -> record */
  const records = new Map()
  /** Sessions a Notification has been seen for: their permissions may wait the full PERMISSION_WAIT_MAX_MS. */
  const interactive = new Set()

  /** How the log names a request; one of the office's own sessions never says what it asks. */
  const label = rec => `${rec.project ?? rec.sessionId}: ${rec.toolName}${rec.origin === 'office' ? '' : ` ${rec.summary}`}`

  function armExpiry(rec) {
    if (rec.timer) clearTimeout(rec.timer)
    if (rec.deadline === null) return
    const delay = Math.max(0, rec.deadline - now())
    rec.timer = setTimeout(() => {
      rec.timer = null
      if (rec.status === 'pending') resolve(rec.id, 'expired', 'timeout')
    }, delay)
    rec.timer.unref?.()
  }

  function wake(rec) {
    const waiters = rec.waiters.splice(0)
    for (const w of waiters) {
      clearTimeout(w.timer)
      w.resolve(toJSON(rec))
    }
  }

  function create(fields) {
    const t = now()
    const sessionId = String(fields.sessionId)
    const own = fields.origin === 'office'
    const isInteractive = own || interactive.has(sessionId)
    const rec = {
      id: randomBytes(8).toString('hex'),
      sessionId,
      origin: own ? 'office' : 'external',
      kind: DIALOG_KINDS.has(fields.kind) ? fields.kind : 'permission',
      ...(fields.project ? { project: String(fields.project) } : {}),
      ...(fields.cwd ? { cwd: String(fields.cwd) } : {}),
      ...(fields.sessionTitle ? { sessionTitle: String(fields.sessionTitle) } : {}),
      toolName: String(fields.toolName || 'tool'),
      summary: String(fields.summary ?? ''),
      detail: String(fields.detail ?? ''),
      ...(fields.detailTruncated ? { detailTruncated: true } : {}),
      ...(fields.questions ? { questions: fields.questions } : {}),
      ...(typeof fields.plan === 'string' ? { plan: fields.plan } : {}),
      suggestions: sanitiseSuggestions(fields.suggestions),
      // What Claude Code says about the dialog itself: No is its default, or it must not be remembered
      ...(fields.defaultToNo ? { defaultToNo: true } : {}),
      ...(fields.suppressRemember ? { suppressRemember: true } : {}),
      permissionMode: String(fields.permissionMode || 'default'),
      ...(fields.promptId ? { promptId: String(fields.promptId) } : {}),
      ...(fields.agentId ? { agentId: String(fields.agentId) } : {}),
      // The nonce the hook signs the server's proof over; never leaves the
      // record (toJSON strips it), only feeds proofFor below.
      ...(fields.nonce ? { nonce: String(fields.nonce) } : {}),
      // Which call asked (the hook's hash of its input): what tells this
      // dialog's own PostToolUse from another call of the same tool
      ...(fields.callKey ? { callKey: String(fields.callKey) } : {}),
      createdAt: t,
      deadline: own ? null : t + (isInteractive ? PERMISSION_WAIT_MAX_MS : PERMISSION_WAIT_MS),
      status: 'pending',
      interactive: isInteractive,
      timer: null,
      waiters: [],
      forget: null,
      onSettled: typeof fields.onSettled === 'function' ? fields.onSettled : null,
    }
    records.set(rec.id, rec)
    armExpiry(rec)
    console.log(`[permission] ${label(rec)} waits for the office (${rec.id}${own ? '' : `, ${Math.round((rec.deadline - t) / 1000)} s`})`)
    broadcast({ type: 'permission_request', permission: toJSON(rec), timestamp: t })
    return { permission: toJSON(rec), wait: own ? null : { pollMs: PERMISSION_POLL_MS, deadline: rec.deadline } }
  }

  /** A terminal state: wakes every poller, broadcasts, keeps the record a while for a late poll. */
  function resolve(id, status, decidedBy, answer) {
    const rec = records.get(id)
    if (!rec || rec.status !== 'pending' || !PERMISSION_STATUSES.has(status) || status === 'pending') return null
    const t = now()
    if (rec.timer) { clearTimeout(rec.timer); rec.timer = null }
    rec.status = status
    rec.decidedBy = decidedBy
    rec.decidedAt = t
    if (answer) {
      rec.answer = answer
      rec.decision = answer.decision
    }
    console.log(`[permission] ${label(rec)} -> ${status} (${decidedBy}${answer ? `: ${answer.decision}` : ''})`)
    wake(rec)
    broadcast({ type: 'permission_resolved', permissionId: rec.id, sessionId: rec.sessionId, status, decidedBy, timestamp: t })
    try { rec.onSettled?.(toJSON(rec), answer ?? null) } catch (err) { console.error(`[permission] ${rec.id}: the answer was not delivered (${err?.message ?? err})`) }
    rec.forget = setTimeout(() => records.delete(rec.id), RESOLVED_KEEP_MS)
    rec.forget.unref?.()
    return toJSON(rec)
  }

  /**
   * The office answered: a decision word or a whole answer (checkAnswer).
   * Returns { error, code } for the route to answer with.
   */
  function decide(id, raw) {
    const rec = records.get(id)
    if (!rec) return { error: 'Unknown permission', code: 404 }
    if (rec.status !== 'pending') return { error: `Permission already ${rec.status}`, code: 409, status: rec.status }
    const { answer, error } = checkAnswer(rec, raw)
    if (error) return { error, code: 400 }
    return { permission: resolve(id, answer.decision === 'deny' ? 'denied' : 'allowed', 'office', answer) }
  }

  /**
   * Later activity of the session (or its end): every pending permission of
   * it that `filter` accepts was answered in the terminal. Never one of the
   * office's own sessions: those have no terminal.
   */
  function resolveSession(sessionId, reason, filter = () => true) {
    let n = 0
    for (const rec of Array.from(records.values())) {
      if (rec.sessionId !== sessionId || rec.origin === 'office' || rec.status !== 'pending' || !filter(toJSON(rec))) continue
      if (reason) console.log(`[permission] ${rec.project ?? rec.sessionId}: ${reason}`)
      resolve(rec.id, 'resolved_elsewhere', 'terminal')
      n++
    }
    return n
  }

  /**
   * A Notification arrived for the session: it is interactive, so its
   * pending permissions may wait the full PERMISSION_WAIT_MAX_MS from creation.
   */
  function markInteractive(sessionId) {
    interactive.add(sessionId)
    const extended = []
    for (const rec of records.values()) {
      if (rec.sessionId !== sessionId || rec.status !== 'pending' || rec.interactive) continue
      rec.interactive = true
      rec.deadline = rec.createdAt + PERMISSION_WAIT_MAX_MS
      armExpiry(rec)
      console.log(`[permission] ${rec.project ?? rec.sessionId}: session is interactive, ${rec.toolName} ${rec.summary} may wait ${PERMISSION_WAIT_MAX_MS / 60_000} min`)
      broadcast({ type: 'permission_extended', permissionId: rec.id, sessionId: rec.sessionId, deadline: rec.deadline, timestamp: now() })
      extended.push(toJSON(rec))
    }
    return extended
  }

  /**
   * Long-poll: resolves with the record as soon as it leaves `pending`, or
   * with its current state after `ms`. `cancel` drops the waiter (the hook
   * hung up). null for an unknown id.
   */
  function waitFor(id, ms) {
    const rec = records.get(id)
    if (!rec) return { promise: Promise.resolve(null), cancel() {} }
    if (rec.status !== 'pending' || ms <= 0) return { promise: Promise.resolve(toJSON(rec)), cancel() {} }
    let waiter
    const promise = new Promise(res => {
      waiter = { resolve: res, timer: setTimeout(() => { drop(); res(toJSON(rec)) }, ms) }
      waiter.timer.unref?.()
      rec.waiters.push(waiter)
    })
    const drop = () => { const i = rec.waiters.indexOf(waiter); if (i >= 0) rec.waiters.splice(i, 1) }
    return { promise, cancel() { drop(); clearTimeout(waiter.timer) } }
  }

  return {
    create,
    decide,
    resolve,
    resolveSession,
    /** Withdraw a request of the office's own session: Claude no longer waits for it. */
    settle: (id, status = 'resolved_elsewhere') => { resolve(id, status, 'session') },
    markInteractive,
    waitFor,
    get: id => { const rec = records.get(id); return rec ? toJSON(rec) : null },
    /**
     * The proof that the office holds the token, for a decided record:
     * HMAC(token, nonce + id + decision). null when the record is unknown,
     * not decided, carried no nonce (an older hook), or no proof fn was wired.
     * The hook verifies this before it builds and prints the decision.
     */
    proofFor: id => {
      const rec = records.get(id)
      if (!rec || !rec.decision || !rec.nonce || typeof proof !== 'function') return null
      return proof(rec.nonce, rec.id, rec.decision)
    },
    /**
     * The answer for the hook, signed whole: `payload` is its JSON and
     * payloadProof = HMAC(token, 'office-answer\n' + nonce + '\n' + id + '\n' +
     * payload). null when undecided or when there is nothing to sign with.
     */
    answerFor: id => {
      const rec = records.get(id)
      if (!rec?.answer || !rec.nonce || typeof sign !== 'function') return null
      const payload = JSON.stringify(rec.answer)
      return { payload, payloadProof: sign(`office-answer\n${rec.nonce}\n${rec.id}\n${payload}`) }
    },
    pending: () => Array.from(records.values()).filter(r => r.status === 'pending').map(toJSON),
    isInteractive: sessionId => interactive.has(sessionId),
    get size() { return records.size },
  }
}

/**
 * Mount the routes on the Express app. `requireToken` guards the hook's
 * long-poll (only the hook, which read the 0600 token file, may learn a
 * decision), `requireUi` guards the decision itself (the office page's UI
 * token, which only a WebSocket that presented the file token receives, or
 * the token). `canSeeDetail(req)` says whether GET /permissions may show a
 * caller the full records; everyone else gets redactPermission's view.
 * `onDecided` is called with the record after a click here, so
 * server/index.js can lower the session's needs-you hand.
 */
export function mountPermissions(app, { requireToken, requireUi, broadcast, onDecided = () => {}, canSeeDetail = () => true, store, proof = null, sign = null } = {}) {
  if (typeof requireToken !== 'function') throw new TypeError('mountPermissions needs the requireToken middleware')
  if (typeof requireUi !== 'function') throw new TypeError('mountPermissions needs the requireUi middleware')
  const permissions = store ?? createPermissionStore({ broadcast, proof, sign })
  app.locals.permissions = permissions

  app.get('/permissions', (req, res) => {
    const pending = permissions.pending()
    res.json({ permissions: canSeeDetail(req) ? pending : pending.map(redactPermission) })
  })

  app.get('/permission/:id', requireToken, async (req, res) => {
    const id = String(req.params.id)
    if (!permissions.get(id)) return res.status(404).json({ error: 'Unknown permission' })
    const waitS = Math.min(MAX_LONG_POLL_S, Math.max(0, Number(req.query.wait) || 0))
    const { promise, cancel } = permissions.waitFor(id, waitS * 1000)
    // The hook hung up (its curl --max-time ran out, or it was killed): no answer owed
    res.on('close', cancel)
    const rec = await promise
    if (res.writableEnded || res.destroyed) return
    if (!rec) return res.status(404).json({ error: 'Unknown permission' })
    // The decision word and a proof the office holds the token; the hook
    // builds the output from the word, never from server-supplied JSON.
    const proofHex = rec.decision ? permissions.proofFor(id) : null
    res.json({ status: rec.status, deadline: rec.deadline, ...(rec.decision && proofHex ? { decision: rec.decision, proof: proofHex, ...permissions.answerFor(id) } : {}) })
  })

  app.post('/permission/:id', requireUi, (req, res) => {
    const id = String(req.params.id)
    const { decision, message, answers } = req.body ?? {}
    const result = permissions.decide(id, { decision, message, answers })
    if (result.error) return res.status(result.code).json({ error: result.error, ...(result.status ? { status: result.status } : {}) })
    onDecided(result.permission)
    res.json({ ok: true, permissionId: id, status: result.permission.status })
  })

  return permissions
}
