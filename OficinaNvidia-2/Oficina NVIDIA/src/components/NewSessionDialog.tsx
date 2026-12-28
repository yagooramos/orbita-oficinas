/**
 * NewSessionDialog — a new robot for a task, or one of the conversations
 * from before; and, before anything else, the user's NVIDIA key. A web page cannot be given folders of the disk, so the folder
 * is typed or picked from the ones used before.
 */

import React, { useEffect, useRef, useState } from 'react'
import '../styles/new-session.css'
import { t, useT } from '../i18n'
import {
  folderName, forgetKey, getNvidia, getOfficeSessions, getRecentSessions, modeLabel, officeErrorText, saveKey, SESSION_MODES,
  type ModelAbout, type ModelChoice, type NewSession, type NvidiaState, type OfficeError, type RecentSession, type SessionMode,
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

/** What a model is good at, in a word or two. */
function aboutLabel(about: ModelAbout): string {
  switch (about) {
    case 'coding':    return t('ui.newSession.about.coding')
    case 'reasoning': return t('ui.newSession.about.reasoning')
    case 'fast':      return t('ui.newSession.about.fast')
    case 'general':   return t('ui.newSession.about.general')
  }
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
            {models.map(m => <option key={m.value} value={m.value}>{m.displayName} · {m.quiet ? t('ui.newSession.about.quiet') : aboutLabel(m.about)}</option>)}
          </select>
        </label>
        <button type="submit" className="ns-go" disabled={busy}>{busy ? tr('ui.newSession.starting') : tr('ui.newSession.start')}</button>
      </div>
    </form>
  )
}

export interface KeyFormProps {
  /** A key is saved already: this one takes its place */
  hasKey: boolean
  busy: boolean
  error: OfficeError | null
  onSave: (key: string) => void
  onForget: () => void
  onBack: () => void
}

/** The user's NVIDIA key goes in here and never comes back out. */
export const KeyForm: React.FC<KeyFormProps> = ({ hasKey, busy, error, onSave, onForget, onBack }) => {
  const tr = useT()
  const [key, setKey] = useState('')
  return (
    <form className="ns-form ns-key" onSubmit={e => { e.preventDefault(); onSave(key) }}>
      <h2>{tr('ui.newSession.key.title')}</h2>
      <p>{tr('ui.newSession.key.text')}</p>
      <a href="https://build.nvidia.com/settings/api-keys" target="_blank" rel="noopener noreferrer">{tr('ui.newSession.key.get')} ↗</a>
      <label>
        {tr('ui.newSession.key.label')}
        <input type="password" value={key} required autoFocus autoComplete="off" spellCheck={false} placeholder="nvapi-…" onChange={e => setKey(e.target.value)} />
      </label>
      {error && <div className="ns-error" role="alert">{officeErrorText(error)}</div>}
      <p className="ns-small">{tr('ui.newSession.key.trial')}</p>
      <div className="ns-row ns-end">
        {hasKey && <button type="button" onClick={onForget} disabled={busy}>{tr('ui.newSession.key.forget')}</button>}
        {hasKey && <button type="button" onClick={onBack} disabled={busy}>{tr('ui.newSession.key.back')}</button>}
        <button type="submit" className="ns-go" disabled={busy || !key.trim()}>{busy ? tr('ui.newSession.key.checking') : tr('ui.newSession.key.save')}</button>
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
  const [nvidia, setNvidia] = useState<NvidiaState | null>(null)
  const [changingKey, setChangingKey] = useState(false)
  const [keyState, setKeyState] = useState<{ busy: boolean; error: OfficeError | null }>({ busy: false, error: null })
  const [recent, setRecent] = useState<RecentSession[] | null>(null)
  const [problem, setProblem] = useState<OfficeError | null>(null)
  const { state, launcher } = useLauncher(launched => { unsent = nextForm(unsent); onLaunched(launched) })
  const change = (next: SessionFormState) => { unsent = next; setForm(next) }
  const launch = (options: NewSession) => { setProblem(null); void launcher.launch(options) }

  /** What the office says of the key and the models; a model that is no longer there gives way to the first. */
  const learned = (next: NvidiaState) => {
    setNvidia(next)
    setForm(now => (next.models.some(m => m.value === now.model) ? now : { ...now, model: next.firstModel }))
  }
  const withKey = async (asked: ReturnType<typeof saveKey>) => {
    setKeyState({ busy: true, error: null })
    const { data, error } = await asked
    setKeyState({ busy: false, error })
    if (!data) return
    learned(data)
    setProblem(null)
    setChangingKey(false)
  }

  useEffect(() => {
    void getOfficeSessions().then(({ data, error }) => {
      setProblem(error)
      if (!data) return
      setFolders(data.recentFolders)
      setForm(now => (now.cwd || !data.recentFolders[0] ? now : { ...now, cwd: data.recentFolders[0] }))
    })
    void getNvidia().then(({ data }) => { if (data) learned(data) })
    void getRecentSessions().then(({ data }) => setRecent(data?.sessions ?? []))
  }, [])

  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal() }, [])

  const needsKey = nvidia !== null && (!nvidia.hasKey || changingKey)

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
        {needsKey
          ? <KeyForm hasKey={nvidia.hasKey} {...keyState} onSave={key => void withKey(saveKey(key))} onForget={() => void withKey(forgetKey())}
              onBack={() => { setKeyState({ busy: false, error: null }); setChangingKey(false) }} />
          : tab === 'new'
          ? <SessionForm form={form} onChange={change} busy={state.busy} recentFolders={folders} models={nvidia?.models ?? []}
              onSubmit={() => launch({ cwd: form.cwd, prompt: form.prompt, mode: form.mode, model: form.model || undefined })} />
          : recent === null ? <p className="ns-empty">{tr('ui.newSession.loading')}</p>
          : <RecentList sessions={recent} busy={state.busy} onResume={s => launch({ resume: s.sessionId, mode: s.mode, model: s.model })} />}
        {!needsKey && nvidia && <button type="button" className="ns-change-key" onClick={() => setChangingKey(true)}>{tr('ui.newSession.key.change')}</button>}
        {!needsKey && <LaunchNotice state={problem ? { ...state, error: state.error ?? problem } : state} onTrust={() => void launcher.trust()} onRefuse={launcher.refuse} />}
      </div>
    </dialog>
  )
}

export default NewSessionDialog
