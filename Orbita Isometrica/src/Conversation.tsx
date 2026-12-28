import { memo, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUp, Check, CircleAlert, Copy, Expand, Info, LoaderCircle, LogOut, RotateCcw, Shrink, Square, SquareTerminal, X,
} from 'lucide-react'
import { aiName, ask, doing, folderName, modelName, useLive, type Mode, type Session } from './live'
import type { Agent } from './model.ts'
import { modes, Problem, Text, useOrder } from './office-ui'
import { RequestCard } from './Requests'
import { openTalk, reload, useTalk, type Item } from './talk'
import { IconButton, Portrait } from './ui'

const notices: Record<string, string> = {
  login: 'No acepta la sesión o la clave. Inicia sesión en su programa, o cambia la clave de NVIDIA, y vuelve a escribir aquí.',
  limit: 'Has llegado al límite de uso de esta cuenta. Espera un poco o abre otra sesión con otra IA.',
  billing: 'Tu cuenta no tiene acceso o saldo para este modelo.',
  overloaded: 'Los servidores están saturados y no han respondido.',
  crashed: 'Se detuvo de repente.',
  interrupted: 'Lo has parado.',
  compacted: 'Se resumió lo hablado hasta aquí para hacer sitio.',
  'api-key': 'Claude está usando una clave de API de este ordenador: se paga por uso, aparte de tu suscripción.',
  queue: 'NVIDIA deja pasar un número de peticiones por minuto: espera su turno y sigue solo.',
  network: 'No se puede llegar al servicio. Revisa la conexión y vuelve a escribir.',
  model: 'Tu cuenta ya no tiene este modelo. Abre otra sesión con otro.',
  silent: 'Este modelo no contesta ahora. Inténtalo más tarde o abre otra sesión con otro.',
  stuck: 'Daba vueltas a lo mismo y se ha parado. Dile con más detalle qué quieres.',
  error: 'Algo ha ido mal.',
}
// Las herramientas de la propia conversación, con palabras corrientes.
const toolName: Record<string, string> = { Agent: 'Ayudante', Task: 'Ayudante', AskUserQuestion: 'Pregunta', ExitPlanMode: 'Plan' }
const toolState = { running: 'en curso', ok: 'hecho', failed: 'falló', denied: 'denegado' }
const toolIcon = { running: LoaderCircle, ok: Check, failed: X, denied: X }

const Line = memo(function Line({ item: i }: { item: Item }) {
  if (i.kind === 'user')
    return (
      <div className={'bubble tu' + (i.queued ? ' queued' : '')}>
        <Text>{i.text}</Text>
        {i.queued && <small>En cola: lo leerá en cuanto pueda</small>}
      </div>
    )
  if (i.kind === 'assistant')
    return (
      <div className="bubble agente">
        <Text>{i.text}</Text>
      </div>
    )
  if (i.kind === 'notice')
    return (
      <div className={'step ' + i.level}>
        {i.level === 'error' ? <CircleAlert size={16} /> : <Info size={14} />}
        <span>
          {i.code === 'error' && i.level === 'info' ? 'No ha contestado. Lo intenta otra vez.' : (notices[i.code] ?? notices.error)}
          {i.text && <small>{i.text}</small>}
        </span>
      </div>
    )
  const Icon = toolIcon[i.status]
  return (
    <details className={'tool ' + i.status}>
      <summary>
        <Icon size={14} aria-label={toolState[i.status]} />
        <b>{toolName[i.name] ?? i.name}</b>
        <span>{i.summary !== i.name && i.summary}</span>
      </summary>
      {i.detail && <pre tabIndex={0}>{i.detail}</pre>}
      {i.output && <pre tabIndex={0}>{i.output}</pre>}
      {(i.detailTruncated || i.outputTruncated) && <small>No se muestra entero.</small>}
    </details>
  )
})

/** Una conversación larga se abre por el final. */
const PAGE = 120
function Log({ session }: { session: Session }) {
  const talk = useTalk()
  const [pages, setPages] = useState(1)
  const box = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  // Solo se sigue la respuesta si ya se estaba leyendo el final.
  useLayoutEffect(() => {
    if (atEnd.current) box.current!.scrollTop = box.current!.scrollHeight
  })
  const items = talk?.id === session.id ? talk.items : []
  const shown = items.slice(-PAGE * pages)
  return (
    <div
      className="chat"
      role="log"
      aria-label={'Conversación en ' + folderName(session.carpeta)}
      tabIndex={0}
      ref={box}
      onScroll={(e) => {
        const b = e.currentTarget
        atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 40
      }}
    >
      {shown.length < items.length && (
        <button
          className="link"
          onClick={() => {
            atEnd.current = false
            setPages(pages + 1)
          }}
        >
          Ver mensajes anteriores
        </button>
      )}
      {!items.length && session.estado === 'idle' && talk?.loaded && <p className="empty">Aquí aún no se ha dicho nada.</p>}
      {shown.map((i) => (
        <Line key={i.id} item={i} />
      ))}
      {session.estado === 'working' && <div className="step busy">{doing(session)}…</div>}
      {session.ayudantes.map((a) => (
        <div key={a.id} className="step">
          Le ayuda {a.tipo}
          {a.tarea && ': ' + a.tarea}
        </div>
      ))}
    </div>
  )
}

// Lo que se estaba escribiendo en cada sesión no se pierde al mirar otra.
const drafts = new Map<string, string>()
function Composer({ session: s }: { session: Session }) {
  const live = useLive()!
  const [text, setText] = useState(drafts.get(s.id) ?? '')
  const [sure, setSure] = useState(false)
  const { error, busy, order } = useOrder()
  const working = s.estado === 'working' || s.estado === 'waiting'
  const path = 'sesiones/' + s.id
  const write = (t: string) => {
    drafts.set(s.id, t)
    setText(t)
  }
  const send = async () => {
    if (!text.trim() || busy) return
    if ((await order(() => ask('POST', path + '/mensaje', { texto: text }))) && drafts.get(s.id) === text) write('')
  }
  const dismiss = () => order(() => ask('DELETE', path))
  if (s.estado === 'failed')
    return (
      <footer className="composer">
        <p>Se ha detenido. La conversación está a salvo y puedes retomarla.</p>
        <Problem text={error} />
        <div className="line">
          <button className="secondary" disabled={busy} onClick={dismiss}>
            <LogOut />
            Despedir
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => order(() => ask('POST', 'sesiones', { ia: s.ia, retomar: s.id, modo: s.modo, modelo: s.modelo }).then(reload))}
          >
            <RotateCcw />
            Retomar
          </button>
        </div>
      </footer>
    )
  const ai = live.ias.find((a) => a.id === s.ia)
  return (
    <footer className="composer">
      <Problem text={error || (live.unida ? '' : 'La oficina está cerrada. Abre Orbita.cmd para seguir.')} />
      <textarea
        aria-label="Mensaje"
        placeholder={working ? 'Está trabajando: lo que escribas esperará su turno' : 'Escribe un mensaje'}
        rows={3}
        value={text}
        onChange={(e) => write(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
          e.preventDefault()
          send()
        }}
      />
      {sure ? (
        <div className="line">
          <span>Está trabajando. ¿Despedirlo?</span>
          <button className="secondary" onClick={() => setSure(false)}>
            No
          </button>
          <button className="primary" disabled={busy} onClick={dismiss}>
            Despedir
          </button>
        </div>
      ) : (
        <div className="line">
          <select
            aria-label="Cuánto hace sin preguntar"
            title={modes[s.modo!][1]}
            value={s.modo}
            disabled={busy || (ai?.modos.length ?? 0) < 2}
            onChange={(e) => order(() => ask('POST', path + '/modo', { modo: e.target.value as Mode }))}
          >
            {ai?.modos.map((m) => (
              <option key={m} value={m}>
                {modes[m][0]}
              </option>
            ))}
          </select>
          <IconButton label="Despedir" title="Termina la sesión. Podrás retomarla más tarde." disabled={busy} onClick={() => (working ? setSure(true) : dismiss())}>
            <LogOut />
          </IconButton>
          {working && (
            <button className="secondary" onClick={() => order(() => ask('POST', path + '/parar'))}>
              <Square />
              Parar
            </button>
          )}
          <button className="primary" aria-label="Enviar" disabled={busy || !text.trim()} onClick={send}>
            <ArrowUp />
            {!working && 'Enviar'}
          </button>
        </div>
      )}
    </footer>
  )
}

export function Conversation({
  session: s, team, big, resize, shared, seen,
}: {
  session: Session
  team: Agent[]
  big: boolean
  resize: () => void
  shared: boolean
  seen: () => void
}) {
  const live = useLive()!
  const { error, busy, order } = useOrder()
  const agent = team.find((a) => a.id === s.id)
  const asks = live.solicitudes.filter((r) => r.sessionId === s.id)
  return (
    <section className="talk" aria-label={'Sesión de ' + folderName(s.carpeta)}>
      <header>
        {agent && <Portrait agent={agent} size={46} />}
        <div>
          <h2 title={s.carpeta}>{folderName(s.carpeta)}</h2>
          <small title={s.titulo}>{[agent?.role, aiName(live, s), modelName(live, s)].filter(Boolean).join(' · ')}</small>
        </div>
        <IconButton className="grow" label={big ? 'Volver a la columna' : 'Ampliar sobre la sala'} onClick={resize}>
          {big ? <Shrink /> : <Expand />}
        </IconButton>
        <IconButton label="Cerrar conversación" title="Cerrar conversación. La sesión sigue." onClick={() => openTalk('')}>
          <X />
        </IconButton>
      </header>
      {live.sesiones.length > 1 && (
        <nav className="others" aria-label="Otras sesiones">
          {live.sesiones.map((o) => (
            <button key={o.id} className={o.estado} aria-current={o.id === s.id || undefined} title={o.titulo} onClick={() => openTalk(o.id)}>
              <i />
              {folderName(o.carpeta)}
            </button>
          ))}
        </nav>
      )}
      {shared && (
        <p className="shared" role="status">
          Hay otra sesión trabajando en esta carpeta: pueden pisarse los cambios.
          <button className="link" onClick={seen}>
            Entendido
          </button>
        </p>
      )}
      {s.externa ? (
        <div className="chat outside">
          <p>
            <SquareTerminal size={17} />
            Está abierta en una terminal y se dirige desde allí. Aquí ves qué hace y puedes contestar lo que pregunte.
          </p>
          {s.titulo && <p>{s.titulo}</p>}
          <div className="step busy">{doing(s, asks[0])}</div>
        </div>
      ) : (
        <Log session={s} />
      )}
      {asks.map((r) => (
        <RequestCard key={r.id} request={r} />
      ))}
      {s.externa ? (
        <footer className="composer">
          <Problem text={error} />
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              order(async () => openTalk((await ask<{ id: string }>('POST', 'sesiones', { ia: 'claude', retomar: s.id, copia: true, modo: 'ask', confio: true })).id))
            }
          >
            <Copy />
            Traer una copia aquí
          </button>
          <p>La copia sigue la conversación en la oficina. La de la terminal se queda como está.</p>
        </footer>
      ) : (
        <Composer key={s.id} session={s} />
      )}
    </section>
  )
}
