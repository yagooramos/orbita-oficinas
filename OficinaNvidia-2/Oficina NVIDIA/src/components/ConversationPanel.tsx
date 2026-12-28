/**
 * ConversationPanel — the conversation with one of the office's robots,
 * in the column of the general chat, or over the whole room when expanded.
 */

import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import '../styles/conversation.css'
import { t, useT } from '../i18n'
import {
  dismissSession, folderName, getConversation, interruptSession, modeLabel, officeErrorText, sendMessage, setSessionMode, startSession,
  SESSION_MODES, type ConversationItem, type OfficeError, type OfficeSession, type Outcome, type SessionMode,
} from '../officeSessions'
import Prose from './Prose'
import { dispatchConversation, openConversation, useTalk } from '../conversation'

/** A long conversation opens by its end; the rest is a click away. */
const PAGE = 150
/** This close to the end still counts as reading the end. */
const NEAR_END_PX = 40
const RETRY_MS = 2000

function noticeText(item: ConversationItem & { kind: 'notice' }): string {
  switch (item.code) {
    case 'login':       return t('ui.talk.notice.login')
    case 'limit':       return t('ui.talk.notice.limit')
    case 'billing':     return t('ui.talk.notice.billing')
    case 'overloaded':  return t('ui.talk.notice.overloaded')
    case 'crashed':     return t('ui.talk.notice.crashed')
    case 'interrupted': return t('ui.talk.notice.interrupted')
    case 'compacted':   return t('ui.talk.notice.compacted')
    case 'queue':       return t('ui.talk.notice.queue')
    case 'network':     return t('ui.talk.notice.network')
    case 'model':       return t('ui.talk.notice.model')
    case 'silent':      return t('ui.talk.notice.silent')
    case 'stuck':       return t('ui.talk.notice.stuck')
    case 'error':       return t('ui.talk.notice.error')
  }
}

function toolStatus(status: (ConversationItem & { kind: 'tool' })['status']): { mark: string; text: string } {
  switch (status) {
    case 'running': return { mark: '…', text: t('ui.talk.tool.running') }
    case 'ok':      return { mark: '✓', text: t('ui.talk.tool.ok') }
    case 'failed':  return { mark: '✕', text: t('ui.talk.tool.failed') }
    case 'denied':  return { mark: '⊘', text: t('ui.talk.tool.denied') }
  }
}

const Item: React.FC<{ item: ConversationItem }> = memo(({ item }) => {
  const tr = useT()
  switch (item.kind) {
    case 'user':
      return (
        <div className={`talk-user${item.queued ? ' queued' : ''}`}>
          {item.text}
          {item.queued && <div className="talk-queued">{tr('ui.talk.queued')}</div>}
        </div>
      )
    case 'assistant':
      return <Prose text={item.text} />
    case 'tool': {
      const { mark, text } = toolStatus(item.status)
      return (
        <details className={`talk-tool ${item.status}`}>
          <summary>
            <span className="talk-tool-mark" title={text}>{mark}</span>
            <span className="talk-tool-name">{item.name}</span>
            {item.summary !== item.name && <span className="talk-tool-summary">{item.summary}</span>}
            {item.status === 'denied' && <span className="talk-tool-status">{text}</span>}
          </summary>
          {item.detail && <pre>{item.detail}</pre>}
          {item.detailTruncated && <div className="talk-tool-cut">{tr('ui.talk.tool.truncated')}</div>}
          {item.output && <pre className="talk-tool-output">{item.output}</pre>}
          {item.outputTruncated && <div className="talk-tool-cut">{tr('ui.talk.tool.truncated')}</div>}
        </details>
      )
    }
    case 'notice':
      return (
        <div className={`talk-notice ${item.level}`}>
          {noticeText(item)}
          {item.text && <pre>{item.text}</pre>}
        </div>
      )
  }
})
Item.displayName = 'Item'

/** What was typed and not sent, by session: looking at another Claude does not lose it. */
const drafts = new Map<string, string>()

export interface ConversationPanelProps {
  session: OfficeSession
  items: ConversationItem[]
  /** Another session was already working in its folder */
  shared?: boolean
  onSharedSeen?: () => void
  /** The questions and permissions this session waits on */
  requests?: React.ReactNode
  expanded: boolean
  onExpand: (expanded: boolean) => void
  /** Close the panel; the session goes on */
  onClose: () => void
  onSend: (text: string) => Outcome
  onInterrupt: () => Outcome
  onMode: (mode: SessionMode) => Outcome
  /** End the session */
  onDismiss: () => Outcome
  /** Take up a session that broke */
  onResume: () => Outcome
  readOnly?: boolean
}

export const ConversationPanel: React.FC<ConversationPanelProps> = ({
  session, items, shared, onSharedSeen, requests, expanded, onExpand, onClose, onSend, onInterrupt, onMode, onDismiss, onResume, readOnly = false,
}) => {
  const tr = useT()
  const id = session.sessionId
  const [draft, setDraft] = useState(() => drafts.get(id) ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<OfficeError | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [pages, setPages] = useState(1)
  const working = session.state === 'running' || session.state === 'starting'
  const failed = session.state === 'failed'

  const write = (text: string) => { drafts.set(id, text); setDraft(text) }
  const act = async (action: () => Outcome) => {
    setBusy(true)
    const problem = await action()
    setBusy(false)
    setError(problem)
    return problem === null
  }
  const send = async () => {
    const text = draft
    if (!text.trim() || busy) return
    atEnd.current = true
    // What was typed while it was being sent stays
    if (await act(() => onSend(text)) && drafts.get(id) === text) write('')
  }

  // Follow the reply only for whoever is already reading the end of it
  const list = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  useLayoutEffect(() => {
    if (list.current && atEnd.current) list.current.scrollTop = list.current.scrollHeight
  })

  const shown = items.slice(-PAGE * pages)
  const earlier = items.length - shown.length
  const folder = folderName(session.cwd)
  return (
    <section className="talk-panel" aria-label={tr('ui.talk.ariaLabel', { name: folder })} data-session-id={id}>
      <header className="talk-head">
        <div className="talk-who" title={session.cwd}>
          <strong>{folder}</strong>
          {session.title && <span title={session.title}>{session.title}</span>}
        </div>
        <button type="button" onClick={() => onExpand(!expanded)} title={expanded ? tr('ui.talk.shrink') : tr('ui.talk.expand')} aria-label={expanded ? tr('ui.talk.shrink') : tr('ui.talk.expand')}>{expanded ? '⤡' : '⤢'}</button>
        <button type="button" onClick={onClose} title={tr('ui.talk.close')} aria-label={tr('ui.talk.close')}>✕</button>
      </header>

      {shared && (
        <div className="talk-shared" role="status">
          <span>{tr('ui.talk.shared')}</span>
          <button type="button" onClick={onSharedSeen}>{tr('ui.talk.sharedSeen')}</button>
        </div>
      )}

      <div className="talk-list" ref={list} role="log" onScroll={e => {
        const el = e.currentTarget
        atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END_PX
      }}>
        {earlier > 0 && <button type="button" className="talk-earlier" onClick={() => { atEnd.current = false; setPages(p => p + 1) }}>{tr('ui.talk.earlier')}</button>}
        {shown.length === 0 && !working && <div className="talk-empty">{tr('ui.talk.empty')}</div>}
        {shown.map(item => <Item key={item.id} item={item} />)}
        {working && !requests && <div className="talk-working">{session.state === 'starting' ? tr('ui.talk.starting') : tr('ui.talk.working')}</div>}
      </div>

      {requests && <div className="talk-requests">{requests}</div>}
      {error && <div className="talk-error" role="alert">{officeErrorText(error)}</div>}

      {readOnly ? null : failed ? (
        <footer className="talk-failed">
          <div>{tr('ui.talk.failed')}</div>
          {session.error && <pre>{session.error}</pre>}
          <div className="talk-actions">
            <button type="button" className="talk-dismiss" disabled={busy} onClick={() => act(onDismiss)}>{tr('ui.talk.dismiss')}</button>
            <button type="button" className="talk-resume" disabled={busy} onClick={() => act(onResume)}>{tr('ui.talk.resume')}</button>
          </div>
        </footer>
      ) : (
        <footer className="talk-composer">
          <textarea
            value={draft}
            rows={expanded ? 4 : 3}
            autoFocus
            placeholder={working ? tr('ui.talk.placeholderWorking') : tr('ui.talk.placeholder')}
            aria-label={tr('ui.talk.placeholder')}
            onChange={e => write(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              void send()
            }}
          />
          {confirming ? (
            <div className="talk-actions">
              <span>{tr('ui.talk.dismissConfirm')}</span>
              <button type="button" onClick={() => setConfirming(false)}>{tr('ui.talk.cancel')}</button>
              <button type="button" className="talk-dismiss" disabled={busy} onClick={() => act(onDismiss)}>{tr('ui.talk.dismiss')}</button>
            </div>
          ) : (
            <div className="talk-actions">
              <select value={session.mode} title={tr('ui.talk.mode.title')} aria-label={tr('ui.talk.mode.title')} onChange={e => act(() => onMode(e.target.value as SessionMode))}>
                {SESSION_MODES.map(mode => <option key={mode} value={mode}>{modeLabel(mode)}</option>)}
              </select>
              <button type="button" className="talk-dismiss" disabled={busy} title={tr('ui.talk.dismissTitle')} onClick={() => (working ? setConfirming(true) : void act(onDismiss))}>{tr('ui.talk.dismiss')}</button>
              {working && <button type="button" className="talk-stop" onClick={() => act(onInterrupt)}>{tr('ui.talk.stop')}</button>}
              <button type="button" className="talk-send" disabled={busy || !draft.trim()} onClick={() => void send()}>{tr('ui.talk.send')}</button>
            </div>
          )}
        </footer>
      )}
    </section>
  )
}

/** The panel of an open session, with its conversation asked for and its buttons wired. */
const Conversation: React.FC<Pick<ConversationPanelProps, 'session' | 'shared' | 'onSharedSeen' | 'requests' | 'expanded' | 'onExpand' | 'readOnly'>> = ({ session, ...rest }) => {
  const id = session.sessionId
  const talk = useTalk(id)
  const { stale, epoch } = talk ?? {}

  useEffect(() => {
    if (!stale || epoch === undefined) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let gone = false
    const load = async () => {
      const { data } = await getConversation(id)
      if (gone) return
      if (data) dispatchConversation({ type: 'loaded', sessionId: id, epoch, items: data.items })
      else timer = setTimeout(load, RETRY_MS)
    }
    void load()
    return () => { gone = true; clearTimeout(timer) }
  }, [id, stale, epoch])

  return (
    <ConversationPanel
      {...rest}
      key={id}
      session={session}
      items={talk?.items ?? []}
      onClose={() => openConversation(null)}
      onSend={text => sendMessage(id, text)}
      onInterrupt={() => interruptSession(id)}
      onMode={mode => setSessionMode(id, mode)}
      onDismiss={() => dismissSession(id)}
      onResume={async () => (await startSession({ resume: id, mode: session.mode, model: session.model })).error}
    />
  )
}

export default Conversation
