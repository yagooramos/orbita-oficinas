/**
 * NewSessionDialog — a new Claude for a task, or one of the conversations
 * from before. A web page cannot be given folders of the disk, so the folder
 * is typed or picked from the ones used before.
 */

import React, { useEffect, useRef, useState } from 'react'
import '../styles/new-session.css'
import { useT } from '../i18n'
import {
  folderName, getOfficeSessions, getRecentSessions, modeLabel, officeErrorText, SESSION_MODES,
  type ModelChoice, type NewSession, type OfficeError, type RecentSession, type SessionMode,
} from '../officeSessions'
import { createLauncher, IDLE_LAUNCH, type LaunchState, type Launched } from '../launcher'

export interface SessionFormState { cwd: string; prompt: string; mode: SessionMode; model: string }

export interface SessionFormProps {
  form: SessionFormState
  onChange: (form: SessionFormState) => void
  onSubmit: () => void
  busy: boolean
  recentFolders: string[]
  models: ModelChoice[]
}

export const SessionForm: React.FC<SessionFormProps> = ({ form, onChange, onSubmit, busy, recentFolders, models }) => {
  const tr = useT()
  const set = (change: Partial<SessionFormState>) => onChange({ ...form, ...change })
  return (
    <form className="ns-form" onSubmit={e => { e.preventDefault(); onSubmit() }}>
      <label>
        {tr('ui.newSession.folder')}
        <input type="text" value={form.cwd} required spellCheck={false} placeholder={tr('ui.newSession.folderPlaceholder')} onChange={e => set({ cwd: e.target.value })} />
      </label>
      {recentFolders.length > 0 && (
        <div className="ns-folders" role="group" aria-label={tr('ui.newSession.recentFolders')}>
          {recentFolders.map(folder => (
            <button key={folder} type="button" title={folder} aria-pressed={form.cwd === folder} onClick={() => set({ cwd: folder })}>{folderName(folder)}</button>
          ))}
        </div>
      )}
      <label>
        {tr('ui.newSession.task')}
        <textarea
          value={form.prompt} rows={5} required placeholder={tr('ui.newSession.taskPlaceholder')}
          onChange={e => set({ prompt: e.target.value })}
          onKeyDown={e => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
            e.preventDefault()
            e.currentTarget.form?.requestSubmit()
          }}
        />
      </label>
      <div className="ns-row">
        <label>
          {tr('ui.newSession.mode')}
          <select value={form.mode} onChange={e => set({ mode: e.target.value as SessionMode })}>
            {SESSION_MODES.map(mode => <option key={mode} value={mode}>{modeLabel(mode)}</option>)}
          </select>
        </label>
        <label>
          {tr('ui.newSession.model')}
          <select value={form.model} onChange={e => set({ model: e.target.value })}>
            <option value="">{tr('ui.newSession.defaultModel')}</option>
            {models.filter(m => m.value !== 'default').map(m => <option key={m.value} value={m.value}>{m.displayName}</option>)}
          </select>
        </label>
        <button type="submit" className="ns-go" disabled={busy}>{busy ? tr('ui.newSession.starting') : tr('ui.newSession.start')}</button>
      </div>
    </form>
  )
}

export const RecentList: React.FC<{ sessions: RecentSession[]; busy: boolean; onResume: (session: RecentSession) => void }> = ({ sessions, busy, onResume }) => {
  const tr = useT()
  if (sessions.length === 0) return <p className="ns-empty">{tr('ui.newSession.noRecent')}</p>
  return (
    <ul className="ns-recent">
      {sessions.map(session => (
        <li key={session.sessionId}>
          <button type="button" disabled={busy || !session.folderExists} onClick={() => onResume(session)}>
            <strong>{session.title}</strong>
            {session.wasOpen && <em>{tr('ui.newSession.wasOpen')}</em>}
            <small title={session.cwd}>{folderName(session.cwd ?? '')} · {new Date(session.lastModified).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</small>
            {!session.folderExists && <small className="ns-gone">{tr('ui.newSession.folderGone', { folder: session.cwd ?? '' })}</small>}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** What stands between a click and a session: a folder to trust, or a problem. */
export const LaunchNotice: React.FC<{ state: LaunchState; onTrust: () => void; onRefuse: () => void }> = ({ state, onTrust, onRefuse }) => {
  const tr = useT()
  if (state.error) return <div className="ns-error" role="alert">{officeErrorText(state.error)}</div>
  if (!state.trust) return null
  return (
    <div className="ns-trust" role="alertdialog" aria-label={tr('ui.newSession.trustTitle')}>
      <strong>{tr('ui.newSession.trustTitle')}</strong>
      <code>{state.trust}</code>
      <p>{tr('ui.newSession.trustText')}</p>
      <div>
        <button type="button" autoFocus onClick={onRefuse}>{tr('ui.newSession.trustNo')}</button>
        <button type="button" className="ns-go" onClick={onTrust}>{tr('ui.newSession.trustYes')}</button>
      </div>
    </div>
  )
}

/** A launcher and its state, for a component. */
export function useLauncher(onLaunched: (launched: Launched) => void) {
  const [state, setState] = useState(IDLE_LAUNCH)
  const done = useRef(onLaunched)
  done.current = onLaunched
  const [launcher] = useState(() => createLauncher({ onState: setState, onLaunched: launched => done.current(launched) }))
  return { state, launcher }
}

/** What the form starts from after a launch: a mode that asks less is chosen each time, never carried over. */
export const nextForm = (launched: SessionFormState): SessionFormState => ({ ...launched, prompt: '', mode: 'ask' })

/** The task written and not launched yet: closing the dialog does not lose it. */
let unsent: SessionFormState = { cwd: '', prompt: '', mode: 'ask', model: '' }

const NewSessionDialog: React.FC<{ onClose: () => void; onLaunched: (launched: Launched) => void }> = ({ onClose, onLaunched }) => {
  const tr = useT()
  const [tab, setTab] = useState<'new' | 'recent'>('new')
  const [form, setForm] = useState(unsent)
  const [folders, setFolders] = useState<string[]>([])
  const [models, setModels] = useState<ModelChoice[]>([])
  const [recent, setRecent] = useState<RecentSession[] | null>(null)
  const [problem, setProblem] = useState<OfficeError | null>(null)
  const { state, launcher } = useLauncher(launched => { unsent = nextForm(unsent); onLaunched(launched) })
  const change = (next: SessionFormState) => { unsent = next; setForm(next) }
  const launch = (options: NewSession) => { setProblem(null); void launcher.launch(options) }

  useEffect(() => {
    void getOfficeSessions().then(({ data, error }) => {
      setProblem(error)
      if (!data) return
      setFolders(data.recentFolders)
      setModels(data.models)
      setForm(now => (now.cwd || !data.recentFolders[0] ? now : { ...now, cwd: data.recentFolders[0] }))
    })
    void getRecentSessions().then(({ data }) => setRecent(data?.sessions ?? []))
  }, [])

  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal() }, [])

  return (
    <dialog ref={box} className="ns-dialog" aria-label={tr('ui.newSession.title')} onClose={onClose} onMouseDown={e => { if (e.target === box.current) onClose() }}>
      <div className="ns-body">
        <header>
          <div role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'new'} onClick={() => setTab('new')}>{tr('ui.newSession.title')}</button>
            <button type="button" role="tab" aria-selected={tab === 'recent'} onClick={() => setTab('recent')}>{tr('ui.newSession.recent')}</button>
          </div>
          <button type="button" className="ns-close" aria-label={tr('ui.newSession.close')} title={tr('ui.newSession.close')} onClick={onClose}>✕</button>
        </header>
        {tab === 'new'
          ? <SessionForm form={form} onChange={change} busy={state.busy} recentFolders={folders} models={models}
              onSubmit={() => launch({ cwd: form.cwd, prompt: form.prompt, mode: form.mode, model: form.model || undefined })} />
          : recent === null ? <p className="ns-empty">{tr('ui.newSession.loading')}</p>
          : <RecentList sessions={recent} busy={state.busy} onResume={s => launch({ resume: s.sessionId, mode: s.mode, model: s.model })} />}
        <LaunchNotice state={problem ? { ...state, error: state.error ?? problem } : state} onTrust={() => void launcher.trust()} onRefuse={launcher.refuse} />
      </div>
    </dialog>
  )
}

export default NewSessionDialog
