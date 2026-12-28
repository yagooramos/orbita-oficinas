/**
 * StatusStrip — the office's health along its bottom: connection (online /
 * reconnecting / offline), how many sessions there are and how many need you,
 * and the server's version. The answer to "nothing appears".
 *
 * The health lives in the office reducer (OfficeState.health: `connection`
 * actions from useAgentSocket, `health` events from server/health.js). The
 * strip samples it once a second — the cadence its "12 s ago" label needs
 * anyway — so nothing else re-renders on its account. The session counts
 * come from the sessions list App.tsx already holds (useAgentSocket), the
 * records the title-bar pills draw, not from the throttled health report.
 * Under ?sim / ?video there is no server: only a SIM badge.
 *
 * When the server showed the page the office read-only (no office token, or
 * a stale one: src/officeToken.ts) an amber item says so and how to get the
 * link that fixes it.
 *
 * The "today" button at the right end opens the day's numbers (TodayPanel,
 * GET /recap): counts only, so it is there on a read-only page too.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { initialHealth, type HealthState, type OfficeState, type ConnectionPhase } from '../officeReducer'
import { needsYouLabel, stripCounts, type StripCounts } from '../mainState'
import type { SessionInfo } from '../types'
import { pillLabel } from './SessionStrip'
import { officeHttpBase } from '../serverUrl'
import TodayPanel from './TodayPanel'
import { currentLanguage, t, useT } from '../i18n'
import '../styles/strip.css'

const params = new URLSearchParams(window.location.search)
const MODE: 'live' | 'sim' | 'video' = params.has('video') ? 'video' : params.has('sim') ? 'sim' : 'live'

const SERVER_URL  = officeHttpBase()
const START_CMD   = 'Oficina-NVIDIA.cmd'
const START_ALT   = 'npm run oficina'
const OPEN_CMD    = 'Oficina-NVIDIA.cmd'
const readOnlyHint = () => t('ui.strip.readOnlyHint')

function connectionLabel(phase: ConnectionPhase): string {
  switch (phase) {
    case 'connecting':   return t('ui.strip.connection.connecting')
    case 'online':       return t('ui.strip.connection.online')
    case 'reconnecting': return t('ui.strip.connection.reconnecting')
    case 'offline':      return t('ui.strip.connection.offline')
  }
}

interface StatusStripProps {
  /** The office state as App.tsx holds it (officeRef); sampled, not subscribed */
  office: { readonly current: OfficeState | null }
  /** The sessions App.tsx holds (useAgentSocket): counted, not-hooked and needs-you */
  sessions?: SessionInfo[]
  /** The server sent the office read-only (useAgentSocket's `trusted` is false) */
  readOnly?: boolean
}

/** "just now", "12 s ago", "3 min ago", "2 h ago" */
export function formatAgo(ms: number): string {
  const s = Math.floor(ms / 1000)
  if (s < 2) return t('ui.time.justNow')
  if (s < 60) return t('ui.time.secondsAgo', { count: s })
  const m = Math.floor(s / 60)
  if (m < 60) return t('ui.time.minutesAgo', { count: m })
  const h = Math.floor(m / 60)
  if (h < 48) return t('ui.time.hoursAgo', { count: h })
  return t('ui.time.daysAgo', { count: Math.floor(h / 24) })
}

/** "45 s", "3 min", "2 h 05 min" */
export function formatSpan(ms: number): string {
  const s = Math.floor(ms / 1000)
  if (s < 60) return t('ui.time.seconds', { count: s })
  const m = Math.floor(s / 60)
  if (m < 60) return t('ui.time.minutes', { count: m })
  const h = Math.floor(m / 60)
  return t('ui.time.hoursMinutes', { hours: h, minutes: String(m % 60).padStart(2, '0') })
}

function clock(t: number): string {
  return new Date(t).toLocaleTimeString(currentLanguage(), { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/** The tooltip: what is going on and what to type */
function describe(h: HealthState, now: number, c: StripCounts): string {
  const s = h.server
  const lines: Array<string | null> = []
  switch (h.connection) {
    case 'online':       lines.push(t('ui.strip.tip.online', { url: SERVER_URL, time: clock(h.connectionSince) })); break
    case 'connecting':   lines.push(t('ui.strip.tip.connecting', { url: SERVER_URL })); break
    case 'reconnecting': lines.push(t('ui.strip.tip.reconnecting', { url: SERVER_URL, ago: formatAgo(now - h.connectionSince) })); break
    case 'offline':      lines.push(t('ui.strip.tip.offline', { url: SERVER_URL })); break
  }
  if (h.connection === 'offline' || h.connection === 'reconnecting') {
    lines.push(t('ui.strip.tip.start', { command: START_CMD, alt: START_ALT }))
  }
  if (s) {
    lines.push(t('ui.strip.tip.counts', { sessions: s.sessions, agents: s.agents, clients: s.clients }))
    if (c.needYou.length > 0) {
      lines.push(t('ui.strip.tip.waitingOnYou'))
      for (const session of c.needYou) {
        if (session.main?.needsYou) lines.push(`  ${pillLabel(session)} — ${needsYouLabel(session.main.needsYou)}`)
      }
    }
    lines.push(t('ui.strip.tip.server', { version: s.version, span: formatSpan(s.uptimeMs + Math.max(0, now - (h.reportedAt ?? now))), ui: s.uiAvailable ? t('ui.strip.tip.uiBuilt') : t('ui.strip.tip.uiDev') }))
  }
  return lines.filter(Boolean).join('\n')
}

const StatusStrip: React.FC<StatusStripProps> = ({ office, sessions = [], readOnly = false }) => {
  const tr = useT()
  // Sample the reducer's health once a second (also ticks the "ago" labels)
  const [view, setView] = useState(() => ({ health: office.current?.health ?? null, now: Date.now() }))
  const [todayOpen, setTodayOpen] = useState(false)
  const todayRef = useRef<HTMLButtonElement>(null)
  const closeToday = useCallback(() => setTodayOpen(false), [])
  useEffect(() => {
    if (MODE !== 'live') return
    const sample = () => setView({ health: office.current?.health ?? null, now: Date.now() })
    const timer = setInterval(sample, 1000)
    return () => clearInterval(timer)
  }, [office])

  if (MODE !== 'live') {
    return (
      <div className="status-badge sim" title={t('ui.strip.simTitle', { mode: MODE })} data-mode={MODE}>
        SIM
      </div>
    )
  }

  const h = view.health ?? initialHealth(view.now)
  const s = h.server
  const down = h.connection === 'offline' || h.connection === 'reconnecting'
  const c = stripCounts(sessions)

  return (
    <>
    <div
      className="status-strip"
      role="status"
      aria-label={tr('ui.strip.ariaLabel')}
      title={describe(h, view.now, c)}
      data-connection={h.connection}
    >
      <span className="strip-item strip-conn">
        <span className="strip-dot" />
        {connectionLabel(h.connection)}
      </span>
      {readOnly && (
        <>
          <span className="strip-sep" />
          <span className="strip-item strip-readonly" title={readOnlyHint()} data-testid="strip-read-only">
            {tr('ui.strip.readOnly')} <code>{OPEN_CMD}</code>
          </span>
        </>
      )}
      {s && (
        <>
          <span className="strip-sep" />
          <span className="strip-item strip-sessions">
            {c.sessionsText}
            {c.needYouText && <><span className="strip-mid">·</span><span className="strip-needs-you">{c.needYouText}</span></>}
          </span>
        </>
      )}
      <span className="strip-spacer" />
      {down && <span className="strip-item strip-hint">{tr('ui.strip.startIt')} <code>{START_CMD}</code></span>}
      <button
        ref={todayRef}
        type="button"
        className={`strip-item strip-today${todayOpen ? ' open' : ''}`}
        onClick={() => setTodayOpen(o => !o)}
        aria-expanded={todayOpen}
        title={tr('ui.strip.todayTitle')}
        data-testid="strip-today"
      >
        {tr('ui.strip.today')}
      </button>
      {s && <span className="strip-item strip-version">v{s.version}</span>}
    </div>
    {todayOpen && <TodayPanel onClose={closeToday} anchor={todayRef} />}
    </>
  )
}

export default StatusStrip
