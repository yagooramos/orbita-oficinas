/**
 * officeSessions.ts — the sessions the office runs itself, as the
 * page asks for them: the routes of server/office-sessions/routes.js, the
 * shapes they answer with, and their errors in words.
 */

import { getUiToken } from './permissions'
import { officeHttpBase } from './serverUrl'
import { t } from './i18n'

/** How much a robot does without asking. Skipping every permission is not among them. */
export const SESSION_MODES = ['ask', 'edits', 'plan'] as const
export type SessionMode = typeof SESSION_MODES[number]

export interface OfficeSession {
  sessionId: string
  cwd: string
  title?: string
  model?: string
  mode: SessionMode
  state: 'starting' | 'running' | 'idle' | 'closed' | 'failed'
  error?: string
  /** The session this one goes on from (/clear gives it another id) */
  replaces?: string
}

export type NoticeCode = 'login' | 'limit' | 'billing' | 'overloaded' | 'crashed' | 'interrupted' | 'compacted' | 'queue' | 'network' | 'model' | 'silent' | 'stuck' | 'error'

export type ConversationItem =
  | { kind: 'user'; id: string; text: string; at: number; queued?: boolean }
  | { kind: 'assistant'; id: string; text: string; at: number; done: boolean }
  | { kind: 'tool'; id: string; name: string; summary: string; detail?: string; detailTruncated?: boolean; status: 'running' | 'ok' | 'failed' | 'denied'; output?: string; outputTruncated?: boolean; at: number }
  | { kind: 'notice'; id: string; level: 'info' | 'error'; code: NoticeCode; text?: string; at: number }

/** Why the office did not do it: a code of its own, or 'offline' when it never answered. */
export type OfficeError = string
/** What came of asking the office for something: null when it did it. */
export type Outcome = Promise<OfficeError | null>

/** `cwd`: the folder, in full, that an 'untrusted-folder' is about. */
type Answer<T> = { data: T; error: null; cwd?: undefined } | { data: null; error: OfficeError; cwd?: string }

const TIMEOUT_MS = 15_000
/** The office tries the key with NVIDIA before it answers. */
const KEY_TIMEOUT_MS = 60_000

async function ask<T = null>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, timeout = TIMEOUT_MS): Promise<Answer<T>> {
  const uiToken = getUiToken()
  if (!uiToken) return { data: null, error: 'offline' }
  try {
    const res = await fetch(`${officeHttpBase()}/office${path}`, {
      method,
      headers: { Authorization: `Bearer ${uiToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    })
    const data = res.status === 204 ? null : await res.json()
    return res.ok ? { data, error: null } : { data: null, error: typeof data?.error === 'string' ? data.error : 'error', cwd: data?.cwd }
  } catch {
    return { data: null, error: 'offline' }
  }
}

const one = (sessionId: string) => `/sessions/${encodeURIComponent(sessionId)}`

export const getConversation = (id: string) => ask<{ items: ConversationItem[] }>('GET', `${one(id)}/conversation`)
export const sendMessage = async (id: string, text: string) => (await ask('POST', `${one(id)}/messages`, { text })).error
export const interruptSession = async (id: string) => (await ask('POST', `${one(id)}/interrupt`)).error
export const setSessionMode = async (id: string, mode: SessionMode) => (await ask('POST', `${one(id)}/mode`, { mode })).error
export const dismissSession = async (id: string) => (await ask('DELETE', one(id))).error

export interface NewSession { cwd?: string; prompt?: string; model?: string; mode?: SessionMode; resume?: string; fork?: boolean; trust?: boolean }
export const startSession = (options: NewSession) => ask<{ sessionId: string; sharedFolder: boolean }>('POST', '/sessions', options)

export interface ModelChoice { value: string; displayName: string; about: ModelAbout; context: number; /** It did not answer the last time */ quiet?: boolean }
export type ModelAbout = 'coding' | 'reasoning' | 'fast' | 'general'
export const getOfficeSessions = () => ask<{ sessions: OfficeSession[]; recentFolders: string[]; models: ModelChoice[] }>('GET', '/sessions')

/** Whether the office has the user's key, and what can be hired with it. The key itself only ever goes in. */
export interface NvidiaState { hasKey: boolean; models: ModelChoice[]; firstModel: string }
export const getNvidia = () => ask<NvidiaState>('GET', '/nvidia')
export const saveKey = (key: string) => ask<NvidiaState>('POST', '/nvidia/key', { key }, KEY_TIMEOUT_MS)
export const forgetKey = () => ask<NvidiaState>('DELETE', '/nvidia/key')

export interface RecentSession {
  sessionId: string
  title: string
  cwd?: string
  lastModified: number
  folderExists: boolean
  /** Open in the office when it last stopped, and how */
  wasOpen?: boolean
  mode?: SessionMode
  model?: string
}
export const getRecentSessions = () => ask<{ sessions: RecentSession[] }>('GET', '/recent')

/** What to tell the user when the office did not do it. */
export function officeErrorText(error: OfficeError): string {
  switch (error) {
    case 'folder-missing':   return t('ui.talk.error.folderMissing')
    case 'empty-prompt':     return t('ui.talk.error.emptyPrompt')
    case 'too-long':         return t('ui.talk.error.tooLong')
    case 'unknown-session':  return t('ui.talk.error.unknownSession')
    case 'untrusted-folder': return t('ui.talk.error.untrustedFolder')
    case 'session-open':     return t('ui.talk.error.sessionOpen')
    case 'session-ended':    return t('ui.talk.error.sessionEnded')
    case 'no-key':           return t('ui.talk.error.noKey')
    case 'bad-key':          return t('ui.talk.error.badKey')
    case 'key-refused':      return t('ui.talk.error.keyRefused')
    case 'no-network':       return t('ui.talk.error.noNetwork')
    case 'not-saved':        return t('ui.talk.error.notSaved')
    case 'offline':          return t('ui.talk.error.offline')
    default:                 return t('ui.talk.error.other')
  }
}

export function modeLabel(mode: SessionMode): string {
  switch (mode) {
    case 'ask':   return t('ui.talk.mode.ask')
    case 'edits': return t('ui.talk.mode.edits')
    case 'plan':  return t('ui.talk.mode.plan')
  }
}

/** The last part of a folder's path, whichever way its slashes lean. */
export function folderName(cwd: string): string {
  return cwd.split(/[\\/]/).filter(Boolean).pop() ?? cwd
}
