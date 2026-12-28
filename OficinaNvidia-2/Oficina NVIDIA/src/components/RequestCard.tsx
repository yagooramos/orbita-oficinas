/**
 * RequestCard — one thing Claude waits on: a permission, a question or a plan.
 * The same card in the stack beside the chat (PermissionCard.tsx) and inside
 * the conversation of one of the office's own sessions. FoldedRequest is the
 * one line it takes in the stack until it is opened.
 *
 * What was picked and written is kept by request, not by card, so it is still
 * there after a failed send or when the card moves into its conversation.
 */

import React, { useEffect, useRef, useState } from 'react'
import '../styles/permission.css'
import {
  answerRequest, answersOf, describeSuggestions, fadeLabel, requestTitle,
  type Answer, type PermissionAction, type PermissionCardState, type QuestionChoice,
} from '../permissions'
import type { CardQuestion } from '../types'
import { useT } from '../i18n'
import Prose from './Prose'

interface Draft { choices: Record<string, QuestionChoice>; message: string }
const drafts = new Map<string, Draft>()
const NOTHING: QuestionChoice = { picked: [], other: '' }
/** The server takes no longer comment than this (server/permissions.js MESSAGE_MAX). */
const MESSAGE_MAX = 2000

/** Send an answer; the server's permission_resolved takes the card away, a failure gives the buttons back. */
export async function sendAnswer(card: PermissionCardState, answer: Answer, dispatch: (action: PermissionAction) => void) {
  dispatch({ type: 'permission_sent', permissionId: card.id, decision: answer.decision })
  if (await answerRequest(card.id, answer)) drafts.delete(card.id)
  else dispatch({ type: 'permission_unsent', permissionId: card.id })
}

/** The time left before the terminal takes over; ticks on its own. */
const TimeBar: React.FC<{ from: number; until: number }> = ({ from, until }) => {
  const tr = useT()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.min(1, (until - now) / Math.max(1, until - from)))
  return (
    <div className="perm-timebar" title={tr('ui.permission.timeLeft', { seconds: Math.max(0, Math.ceil((until - now) / 1000)) })}>
      <div className={`perm-timebar-fill${left < 0.25 ? ' low' : ''}`} style={{ width: `${left * 100}%` }} />
    </div>
  )
}

const Question: React.FC<{ name: string; question: CardQuestion; choice: QuestionChoice; disabled: boolean; onChange: (choice: QuestionChoice) => void }> = ({ name, question, choice, disabled, onChange }) => {
  const tr = useT()
  const { multiSelect } = question
  const pick = (label: string, on: boolean) => multiSelect
    ? onChange({ ...choice, picked: on ? [...choice.picked, label] : choice.picked.filter(p => p !== label) })
    : onChange({ picked: [label], other: '' })
  const preview = question.options.find(o => o.preview && choice.picked.includes(o.label))?.preview
  return (
    <fieldset className="perm-question" disabled={disabled}>
      <legend>{question.question}</legend>
      {question.options.map(option => (
        <label key={option.label}>
          <input type={multiSelect ? 'checkbox' : 'radio'} name={name} checked={choice.picked.includes(option.label)} onChange={e => pick(option.label, e.target.checked)} />
          <span>{option.label}{option.description && <small>{option.description}</small>}</span>
        </label>
      ))}
      {preview && <pre className="perm-detail">{preview}</pre>}
      <input type="text" value={choice.other} placeholder={tr('ui.permission.other')} aria-label={tr('ui.permission.other')}
        onChange={e => onChange({ picked: multiSelect ? choice.picked : [], other: e.target.value })} />
    </fieldset>
  )
}

/** Which project it is and what it was asked. */
const whereOf = (card: PermissionCardState) => [card.project ?? card.sessionId.slice(0, 8), card.sessionTitle].filter(Boolean).join(' · ')

/** A request folded into one line, with the sign of its Claude's bubble. */
export const FoldedRequest: React.FC<{ card: PermissionCardState; onOpen: () => void }> = ({ card, onOpen }) => {
  const kind = card.kind ?? 'permission'
  return (
    <button type="button" className={`perm-pill${card.resolved ? ' resolved' : ''}${card.late ? ' late' : ''}`} aria-expanded="false"
      data-testid="permission-pill" data-request-session={card.sessionId} data-request-id={card.id} disabled={!!card.resolved} onClick={onOpen}>
      <span className="perm-sign" aria-hidden="true">{kind === 'permission' ? '!' : '?'}</span>
      <span className="perm-title">{card.resolved ? fadeLabel(card.resolved, kind) : requestTitle(card)}</span>
      <span className="perm-where">{whereOf(card)}</span>
      {typeof card.deadline === 'number' && !card.resolved && !card.late && <TimeBar from={card.createdAt} until={card.deadline} />}
    </button>
  )
}

interface RequestCardProps {
  card: PermissionCardState
  onAnswer: (answer: Answer) => void
  /** The page has no office token: show the card, offer no answers */
  readOnly?: boolean
  /** Print what "Allow & remember" would add as text (the phone: no tooltips on touch) */
  explainRemember?: boolean
  /** Folds it back into one line; it was opened by hand, so it takes the focus */
  onFold?: () => void
}

const RequestCard: React.FC<RequestCardProps> = ({ card, onAnswer, readOnly = false, explainRemember = false, onFold }) => {
  const tr = useT()
  const [draft, setDraft] = useState<Draft>(() => drafts.get(card.id) ?? { choices: {}, message: '' })
  const change = (next: Partial<Draft>) => { const whole = { ...draft, ...next }; drafts.set(card.id, whole); setDraft(whole) }

  const kind = card.kind ?? 'permission'
  const questions = card.questions ?? []
  const answers = kind === 'question' ? answersOf(questions, draft.choices) : null
  const busy = !!card.sent || !!card.resolved
  const remembers = kind === 'permission' && card.suggestions.length > 0 && !card.suppressRemember
  const message = draft.message.trim() || undefined
  const cardRef = useRef<HTMLDivElement>(null)
  const folds = !!onFold
  useEffect(() => { if (folds) cardRef.current?.focus() }, [folds])
  // Why the y / n keys go in as values: PermissionCard listens for them in every language
  const key = (name: string) => (kind === 'permission' ? name : '')

  const buttons = kind === 'question' ? (
    <>
      <button type="button" className="perm-btn allow" disabled={busy || !answers} onClick={() => answers && onAnswer({ decision: 'answer', answers })}>{tr('ui.permission.answer')}</button>
      <button type="button" className="perm-btn deny" disabled={busy} title={tr('ui.permission.skipTitle')} onClick={() => onAnswer({ decision: 'deny' })}>{tr('ui.permission.skip')}</button>
    </>
  ) : (
    <>
      <button type="button" className="perm-btn allow" disabled={busy} onClick={() => onAnswer({ decision: 'allow' })} title={kind === 'plan' || card.defaultToNo ? undefined : tr('ui.permission.allowTitle', { key: key('y') })}>
        {kind === 'plan' ? tr('ui.permission.approve') : tr('ui.permission.allow')}
      </button>
      {remembers && (
        <button type="button" className="perm-btn remember" disabled={busy} onClick={() => onAnswer({ decision: 'allow-remember' })} title={describeSuggestions(card.suggestions)}>
          {tr('ui.permission.allowRemember')}
        </button>
      )}
      <button type="button" className="perm-btn deny" disabled={busy} onClick={() => onAnswer({ decision: 'deny', message })} title={kind === 'plan' ? undefined : tr('ui.permission.denyTitle', { key: key('n') })}>
        {kind === 'plan' ? tr('ui.permission.keepPlanning') : tr('ui.permission.deny')}
      </button>
    </>
  )

  return (
    <div
      ref={cardRef}
      className={`perm-card ${kind}${card.resolved ? ' resolved' : ''}${card.sent ? ' sent' : ''}${card.late ? ' late' : ''}`}
      data-testid="permission-card"
      data-request-session={card.sessionId}
      tabIndex={-1}
    >
      <div className="perm-head">
        <span className="perm-title">{requestTitle(card)}</span>
        <span className="perm-where" title={card.cwd}>{whereOf(card)}</span>
        {onFold && <button type="button" className="perm-fold" aria-expanded="true" aria-label={tr('ui.permission.fold')} title={tr('ui.permission.fold')} onClick={onFold}>–</button>}
      </div>
      {kind === 'plan' && card.plan ? <div className="perm-plan"><Prose text={card.plan} /></div>
        : kind === 'question' && questions.length > 0 ? (
          <div className="perm-questions">
            {questions.map((question, i) => (
              <Question key={question.question} name={`${card.id}-${i}`} question={question} choice={draft.choices[question.question] ?? NOTHING}
                disabled={busy || readOnly || !!card.late}
                onChange={choice => change({ choices: { ...draft.choices, [question.question]: choice } })} />
            ))}
          </div>
        ) : <pre className="perm-detail">{card.detail || card.summary || card.toolName}</pre>}
      {card.detailTruncated && <div className="perm-cut">{tr('ui.permission.truncated')}</div>}
      {typeof card.deadline === 'number' && !card.resolved && !card.late && <TimeBar from={card.createdAt} until={card.deadline} />}
      {card.resolved ? (
        <div className="perm-outcome">{fadeLabel(card.resolved, kind)}</div>
      ) : card.late ? (
        <div className="perm-outcome" data-testid="permission-late">{tr('ui.permission.late')}</div>
      ) : readOnly ? (
        <div className="perm-outcome perm-readonly" data-testid="permission-read-only">
          {tr('ui.permission.readOnly')}
        </div>
      ) : (
        <>
          {kind !== 'question' && (
            <textarea className="perm-message" rows={1} maxLength={MESSAGE_MAX} disabled={busy} value={draft.message}
              placeholder={kind === 'plan' ? tr('ui.permission.planComment') : tr('ui.permission.denyReason')}
              aria-label={kind === 'plan' ? tr('ui.permission.planComment') : tr('ui.permission.denyReason')}
              onChange={e => change({ message: e.target.value })} />
          )}
          <div className="perm-actions">
            {buttons}
            {card.sent && <span className="perm-sending">{card.sent === 'deny' ? tr('ui.permission.sendingDeny') : tr('ui.permission.sendingAllow')}</span>}
          </div>
          {card.unsent && <div className="perm-unsent" role="alert">{tr('ui.permission.unsent')}</div>}
        </>
      )}
      {explainRemember && !readOnly && !card.resolved && !card.late && remembers && (
        <div className="perm-remember-note" data-testid="permission-remember-note">
          {tr('ui.permission.rememberNote', { what: describeSuggestions(card.suggestions) })}
        </div>
      )}
    </div>
  )
}

export default RequestCard
