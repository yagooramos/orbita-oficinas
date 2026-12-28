// Lo que alguien espera de ti: un permiso, una pregunta o un plan. Una sola lista, y cada cosa se resuelve una vez.
// Procede de Claude Office, de W17ant (MIT). La licencia está en LICENSE-Claude-Office.
//
// Hay dos orígenes. Las sesiones de la oficina («office») esperan sin límite: solo se contestan aquí. Las de una
// terminal («external») también se pueden contestar allí, así que caducan: a los 15 segundos si nadie sabe que hay
// una persona delante, y a los 10 minutos si la hay.
import { randomBytes } from 'node:crypto'
import { cardSuggestions } from './tarjetas.mjs'

function envMs(name, fallback) {
  const n = Number(process.env[name])
  return Number.isFinite(n) && n > 0 ? n : fallback
}

/** How long a pending permission waits for the office before a headless session gets its auto-deny back. */
export const PERMISSION_WAIT_MS = envMs('ORBITA_PERMISO_WAIT_MS', 15_000)
/** The wait once the session is known to be interactive (Notification seen); under the hook's 600 s default timeout. */
export const PERMISSION_WAIT_MAX_MS = envMs('ORBITA_PERMISO_WAIT_MAX_MS', 10 * 60_000)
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
 * The pending-permission store. `broadcast` gets every WS event; `now` is
 * injectable for tests. Timers are unref'd so they never keep the process up.
 */
export function createPermissionStore({ broadcast = () => {}, now = Date.now, sign = null } = {}) {
  /** @type {Map<string, object>} id -> record */
  const records = new Map()
  /** Sessions a Notification has been seen for: their permissions may wait the full PERMISSION_WAIT_MAX_MS. */
  const interactive = new Set()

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
