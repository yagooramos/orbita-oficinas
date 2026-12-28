/**
 * serverSettings.ts - the office server's settings as the page shows them,
 * shared by the chat header's pills (SlackChat) and the Settings panel so
 * a change in one shows in the other.
 *
 *   logPrompts         GET /settings · POST /settings (UI token)
 *   notifyPermissions  GET /settings · POST /settings (UI token): an OS
 *                      notification when a permission wait starts
 *   language           GET /settings · POST /settings (UI token): the office's
 *                      language (src/i18n.ts shows the page in it); also
 *                      kept current by the WebSocket (noteServerLanguage)
 *
 * Every request carries officeAuthHeaders() (src/officeAuth.ts): through a
 * proxy (Tailscale, phone mode) the server wants the token in a header.
 * The UI token comes from the WebSocket snapshot of a page that holds the
 * office token (src/permissions.ts), so a read-only page cannot change the
 * first two — the server would refuse — and the panel disables them. Every
 * change is optimistic and put back if the server says no.
 */

import { useSyncExternalStore } from 'react'
import { postSetting } from './permissions'
import { officeHttpBase } from './serverUrl'
import { officeAuthHeaders } from './officeAuth'
import { applyLanguage } from './i18n'

export type LogPromptsLevel = 'off' | 'summary' | 'full'
export const LOG_PROMPTS_LEVELS: readonly LogPromptsLevel[] = ['off', 'summary', 'full']

export interface ServerSettings {
  /** null until GET /settings answered (or when the server has no such route) */
  logPrompts: string | null
  notifyPermissions: boolean | null
  /** The office's language: undefined until known, null while not chosen */
  language: string | null | undefined
}

let state: ServerSettings = { logPrompts: null, notifyPermissions: null, language: undefined }
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(patch: Partial<ServerSettings>) {
  state = { ...state, ...patch }
  listeners.forEach(l => l())
}

/**
 * Fetch the settings once per page (later calls share the first fetch).
 * Silent when the server is down or older than a route: the value stays null
 * and its control stays hidden or disabled.
 */
export function loadServerSettings(): Promise<void> {
  if (loading) return loading
  const base = officeHttpBase()
  // Why 2 s: the header must not hang on a server that is starting up
  const settings = fetch(`${base}/settings`, { signal: AbortSignal.timeout(2000), headers: officeAuthHeaders() })
    .then(r => (r.ok ? r.json() : null))
    .then(d => {
      if (d && typeof d.logPrompts === 'string') set({ logPrompts: d.logPrompts })
      if (d && typeof d.notifyPermissions === 'boolean') set({ notifyPermissions: d.notifyPermissions })
      if (d && (typeof d.language === 'string' || d.language === null)) set({ language: d.language })
    })
    .catch(() => {})
  loading = settings
  return loading
}

/** The language the server says the office is in (snapshot / settings message). */
export function noteServerLanguage(language: string | null): void {
  if (state.language !== language) set({ language })
}

/**
 * Put the whole office in this language (POST /settings, UI token). The page
 * switches at once and back again if the server says no.
 */
export async function setLanguage(code: string): Promise<boolean> {
  const before = state.language
  set({ language: code })
  applyLanguage(code)
  const ok = await postSetting({ language: code })
  if (!ok) {
    set({ language: before })
    applyLanguage(before ?? null)
  }
  return ok
}

/** An OS notification when a permission wait starts (POST /settings, UI token). */
export async function setNotifyPermissions(on: boolean): Promise<boolean> {
  const before = state.notifyPermissions
  set({ notifyPermissions: on })
  const ok = await postSetting({ notifyPermissions: on })
  if (!ok) set({ notifyPermissions: before })
  return ok
}

/** How much of each prompt and reply the server keeps (POST /settings, UI token). */
export async function setLogPrompts(level: LogPromptsLevel): Promise<boolean> {
  const before = state.logPrompts
  set({ logPrompts: level })
  const ok = await postSetting({ logPrompts: level })
  if (!ok) set({ logPrompts: before })
  return ok
}

/** The settings, re-rendering on every change. Starts the one-time load. */
export function useServerSettings(): ServerSettings {
  void loadServerSettings()
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb) },
    () => state,
    () => state,
  )
}
