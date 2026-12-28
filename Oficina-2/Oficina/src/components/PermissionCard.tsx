/**
 * PermissionCard — the stack of requests waiting on the office (RequestCard.tsx
 * draws each one; src/permissions.ts has the state and server/permissions.js
 * the contract). Beside the chat column, independent of where any character
 * stands. In the office they come folded, one line each, so they do not
 * cover the room; a click on the line or on its Claude's bubble opens one
 * (`openId`, `onOpen`). The phone passes neither and shows them whole.
 *
 * It looks after all of them, also those drawn in their own conversation
 * (`shownElsewhere`): a chime once per new request, the fade of an answered
 * one, and the keys: with exactly one permission up, `y` allows and `n`
 * denies (not while typing, with a dialog open, nor while it is folded).
 *
 * On a read-only page (no office token: the server sent no UI token and
 * left out the command line) the card still says which tool is waiting,
 * but offers no buttons and no keys — the server would refuse the answer —
 * and points at the terminal instead.
 */

import React, { useEffect, useRef } from 'react'
import { keyAnswer, keysAreForCards, FADE_MS, type PermissionAction, type PermissionCardState } from '../permissions'
import { playNeedsYou } from '../sounds'
import { useT } from '../i18n'
import RequestCard, { FoldedRequest, sendAnswer } from './RequestCard'

interface PermissionCardsProps {
  cards: PermissionCardState[]
  dispatch: (action: PermissionAction) => void
  /** The page has no office token: show the cards, offer no answers */
  readOnly?: boolean
  /** Print what "Allow & remember" would add as text (the phone: no tooltips on touch) */
  explainRemember?: boolean
  /** The session whose requests are drawn in its open conversation */
  shownElsewhere?: string
  /** The request that is open, by id; the others are folded. Only with `onOpen` */
  openId?: string | null
  /** Opens one, or folds it again (null). Without it nothing folds */
  onOpen?: (id: string | null) => void
}

const PermissionCards: React.FC<PermissionCardsProps> = ({ cards, dispatch, readOnly = false, explainRemember = false, shownElsewhere, openId = null, onOpen }) => {
  const tr = useT()
  // One chime per card id, however many times the list re-renders or a deadline moves.
  // Why the needs-you chime, not the bell: a card is Claude waiting on you; the
  // reducer's needs-you for the same wait lands inside the chime's cooldown, so
  // the two make one sound (src/sounds.ts CUE_COOLDOWN_MS)
  const rungRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    for (const card of cards) {
      if (card.resolved || rungRef.current.has(card.id)) continue
      rungRef.current.add(card.id)
      playNeedsYou()
    }
  }, [cards])

  // A resolved card fades for FADE_MS, then leaves the list
  useEffect(() => {
    const timers = cards
      .filter(c => c.resolved)
      .map(c => setTimeout(() => dispatch({ type: 'permission_dismiss', permissionId: c.id }), Math.max(0, c.resolved!.at + FADE_MS - Date.now())))
    return () => timers.forEach(clearTimeout)
  }, [cards, dispatch])

  useEffect(() => {
    if (readOnly) return
    const onKey = (e: KeyboardEvent) => {
      if (!keysAreForCards(e)) return
      const pressed = keyAnswer(cards, e.key, c => !onOpen || c.id === openId || c.sessionId === shownElsewhere)
      if (!pressed) return
      e.preventDefault()
      void sendAnswer(pressed.card, pressed.answer, dispatch)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cards, dispatch, readOnly, openId, onOpen, shownElsewhere])

  const here = cards.filter(c => c.sessionId !== shownElsewhere)
  if (here.length === 0) return null
  return (
    <div className="perm-stack" role="region" aria-label={tr('ui.permission.ariaLabel')}>
      {here.map(card => onOpen && card.id !== openId ? (
        <FoldedRequest key={card.id} card={card} onOpen={() => onOpen(card.id)} />
      ) : (
        <RequestCard key={card.id} card={card} readOnly={readOnly} explainRemember={explainRemember} onFold={onOpen && (() => onOpen(null))} onAnswer={answer => void sendAnswer(card, answer, dispatch)} />
      ))}
    </div>
  )
}

export default React.memo(PermissionCards)
