import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ClipboardList, Hand, MessageCircleQuestion, Minus } from 'lucide-react'
import { ask, folderName, useLive, type Live, type Question, type Request } from './live'
import { Problem, Text, useOrder } from './office-ui'
import { IconButton } from './ui'

type Pick = { picked: string[]; other: string }
type Draft = { choices: Record<string, Pick>; message: string }
// Lo marcado y lo escrito se guarda por petición: no se pierde al plegarla ni si falla el envío.
const drafts = new Map<string, Draft>()
const nothing: Pick = { picked: [], other: '' }

const titles = {
  permission: (r: Request) =>
    ({
      Bash: 'Quiere ejecutar un comando', PowerShell: 'Quiere ejecutar un comando', Write: 'Quiere escribir un archivo',
      Edit: 'Quiere cambiar un archivo', MultiEdit: 'Quiere cambiar un archivo', NotebookEdit: 'Quiere cambiar un cuaderno',
      Read: 'Quiere leer un archivo', WebFetch: 'Quiere abrir una página', WebSearch: 'Quiere buscar en internet',
    })[r.toolName] ?? 'Quiere usar ' + r.toolName,
  question: () => 'Tiene una pregunta',
  plan: () => 'Tiene un plan',
}
const icons = { permission: Hand, question: MessageCircleQuestion, plan: ClipboardList }
const who = (w: Live, r: Request) => folderName(w.sesiones.find((s) => s.id === r.sessionId)?.carpeta ?? '')

/** Qué cambia si se permite siempre, según lo que propone la propia IA. */
function remembers(list: Request['suggestions']) {
  const names: Record<string, string> = { acceptEdits: 'aceptar ediciones', default: 'preguntar', plan: 'planificar', auto: 'automático' }
  return list
    .map((s) => {
      const where = s.destination === 'session' ? ' en esta sesión' : s.destination ? ' también en próximas sesiones' : ''
      if (s.type === 'setMode') return `pasar al modo «${names[String(s.mode)] ?? s.mode}»${where}`
      if (s.type === 'addDirectories') return `dejarle entrar en ${(s.directories as string[]).join(', ')}${where}`
      const rules = ((s.rules as { toolName: string; ruleContent?: string }[]) ?? []).map((r) => (r.ruleContent ? `${r.toolName}(${r.ruleContent})` : r.toolName))
      return `no volver a preguntar por ${rules.join(', ') || 'esto'}${where}`
    })
    .join('; ')
}

function Choice({ question: q, name, value, change }: { question: Question; name: string; value: Pick; change: (p: Pick) => void }) {
  const toggle = (label: string, on: boolean) =>
    q.multiSelect
      ? change({ ...value, picked: on ? [...value.picked, label] : value.picked.filter((x) => x !== label) })
      : change({ picked: [label], other: '' })
  const preview = q.options.find((o) => o.preview && value.picked.includes(o.label))?.preview
  return (
    <fieldset>
      <legend>{q.question}</legend>
      {q.options.map((o) => (
        <label key={o.label}>
          <input
            type={q.multiSelect ? 'checkbox' : 'radio'}
            name={name}
            checked={value.picked.includes(o.label)}
            onChange={(e) => toggle(o.label, e.target.checked)}
          />
          <span>
            {o.label}
            {o.description && <small>{o.description}</small>}
          </span>
        </label>
      ))}
      {preview && <pre tabIndex={0}>{preview}</pre>}
      <input
        type="text"
        placeholder="Otra respuesta"
        aria-label={'Otra respuesta: ' + q.question}
        value={value.other}
        onChange={(e) => change({ picked: q.multiSelect ? value.picked : [], other: e.target.value })}
      />
    </fieldset>
  )
}

/** El tiempo que queda antes de que la terminal deje de esperar a la oficina. */
function TimeLeft({ from, until }: { from: number; until: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  const left = Math.max(0, until - now)
  return (
    <span className="timeleft" title={`Quedan ${Math.ceil(left / 1000)} segundos. Después se contesta en la terminal.`}>
      <i style={{ width: Math.min(100, (left / (until - from)) * 100) + '%' }} />
    </span>
  )
}

export function RequestCard({ request: r, fold }: { request: Request; fold?: () => void }) {
  const live = useLive()!
  const { error, busy, order } = useOrder()
  const [draft, setDraft] = useState<Draft>(drafts.get(r.id) ?? { choices: {}, message: '' })
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (fold) box.current?.focus()
  }, [])
  const change = (next: Partial<Draft>) => {
    const whole = { ...draft, ...next }
    drafts.set(r.id, whole)
    setDraft(whole)
  }
  const send = async (answer: object) => {
    if (await order(() => ask('POST', 'solicitudes/' + r.id, answer))) drafts.delete(r.id)
  }
  const answers = Object.fromEntries(
    (r.questions ?? []).map((q) => {
      const { picked, other } = draft.choices[q.question] ?? nothing
      return [q.question, [...q.options.map((o) => o.label).filter((l) => picked.includes(l)), other.trim()].filter(Boolean).join(', ')]
    }),
  )
  const message = draft.message.trim() || undefined
  const canRemember = r.kind === 'permission' && r.suggestions.length > 0 && !r.suppressRemember
  const Icon = icons[r.kind]
  const title = titles[r.kind](r)
  let buttons: ReactNode
  if (r.kind === 'question')
    buttons = (
      <>
        <button className="secondary" disabled={busy} onClick={() => send({ decision: 'deny' })}>
          Saltar
        </button>
        <button className="primary" disabled={busy || Object.values(answers).some((a) => !a)} onClick={() => send({ decision: 'answer', answers })}>
          <Check />
          Responder
        </button>
      </>
    )
  else
    buttons = (
      <>
        <button className="secondary" disabled={busy} onClick={() => send({ decision: 'deny', message })}>
          {r.kind === 'plan' ? 'Seguir planificando' : 'Denegar'}
        </button>
        {canRemember && (
          <button className="secondary" disabled={busy} title={'Permitir y ' + remembers(r.suggestions)} onClick={() => send({ decision: 'allow-remember' })}>
            Permitir siempre
          </button>
        )}
        <button className="primary" disabled={busy} onClick={() => send({ decision: 'allow' })}>
          <Check />
          {r.kind === 'plan' ? 'Aprobar' : 'Permitir'}
        </button>
      </>
    )
  return (
    <div className={'permission ' + r.kind} role="group" aria-label={who(live, r) + ': ' + title} tabIndex={-1} ref={box}>
      <strong>
        <Icon size={18} />
        <span>
          {title}
          {fold && <small>{who(live, r)}</small>}
        </span>
        {fold && (
          <IconButton label="Plegar" aria-expanded="true" onClick={fold}>
            <Minus />
          </IconButton>
        )}
      </strong>
      {r.kind === 'plan' ? (
        <div className="plan" tabIndex={0}>
          <Text>{r.plan ?? ''}</Text>
        </div>
      ) : r.questions ? (
        <div className="questions" tabIndex={0}>
          {r.questions.map((q, i) => (
            <Choice
              key={q.question}
              question={q}
              name={r.id + i}
              value={draft.choices[q.question] ?? nothing}
              change={(p) => change({ choices: { ...draft.choices, [q.question]: p } })}
            />
          ))}
        </div>
      ) : (
        <pre tabIndex={0}>{r.detail || r.summary}</pre>
      )}
      {r.detailTruncated && <p>Esto no es todo: el resto no cabe aquí.</p>}
      {canRemember && <p className="remember">«Permitir siempre» es {remembers(r.suggestions)}.</p>}
      {r.deadline && <TimeLeft from={r.createdAt} until={r.deadline} />}
      {r.kind !== 'question' && (
        <input
          type="text"
          maxLength={2000}
          aria-label={r.kind === 'plan' ? 'Qué cambiar del plan' : 'Motivo, si lo deniegas'}
          placeholder={r.kind === 'plan' ? 'Qué cambiar del plan (opcional)' : 'Motivo, si lo deniegas (opcional)'}
          value={draft.message}
          onChange={(e) => change({ message: e.target.value })}
        />
      )}
      <Problem text={error} />
      <div className="modal-actions">{buttons}</div>
    </div>
  )
}

/** Lo que te esperan, en una línea cada cosa. Al pulsar se despliega. */
export function Requests({ elsewhere, open, pick }: { elsewhere: string; open: string; pick: (id: string) => void }) {
  const live = useLive()!
  const all = live.solicitudes
  useEffect(() => {
    document.title = (all.length ? `(${all.length}) ` : '') + document.title.replace(/^\(\d+\) /, '')
  }, [all.length])
  const here = all.filter((r) => r.sessionId !== elsewhere)
  if (!here.length) return null
  return (
    <section className="requests" aria-label="Te están esperando">
      {here.map((r) => {
        if (r.id === open) return <RequestCard key={r.id} request={r} fold={() => pick('')} />
        const Icon = icons[r.kind]
        return (
          <button key={r.id} className="needs" aria-expanded="false" onClick={() => pick(r.id)}>
            <Icon size={17} />
            <span>
              <strong>{who(live, r)}</strong> {titles[r.kind](r).toLowerCase()}
            </span>
            {r.deadline && <TimeLeft from={r.createdAt} until={r.deadline} />}
          </button>
        )
      })}
    </section>
  )
}
