/**
 * launcher.ts — starting a session, whoever asks: the new session dialog, a
 * recent conversation or an external session's card. A folder the office has
 * not worked in yet stops it until the user says they trust it, because its
 * settings may run commands without asking.
 */

import { startSession, type NewSession, type OfficeError } from './officeSessions'

export interface LaunchState {
  busy: boolean
  error: OfficeError | null
  /** The folder the user is asked to trust */
  trust: string | null
}

export const IDLE_LAUNCH: LaunchState = { busy: false, error: null, trust: null }

export interface Launched { sessionId: string; sharedFolder: boolean }

export function createLauncher({ start = startSession, onState, onLaunched }: {
  start?: typeof startSession
  onState: (state: LaunchState) => void
  onLaunched: (launched: Launched) => void
}) {
  /** What waits for the user to trust its folder */
  let waiting: NewSession | null = null
  let busy = false

  async function launch(options: NewSession): Promise<void> {
    if (busy) return
    busy = true
    waiting = null
    onState({ ...IDLE_LAUNCH, busy: true })
    const { data, error, cwd } = await start(options)
    busy = false
    if (error === 'untrusted-folder' && cwd) {
      waiting = options
      onState({ ...IDLE_LAUNCH, trust: cwd })
      return
    }
    onState({ ...IDLE_LAUNCH, error })
    if (data) onLaunched(data)
  }

  return {
    launch,
    trust: async () => { if (waiting) await launch({ ...waiting, trust: true }) },
    refuse() {
      waiting = null
      onState(IDLE_LAUNCH)
    },
  }
}
