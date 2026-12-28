import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowUp, Check, ChevronRight, CircleAlert, CornerLeftUp, Folder, FolderOpen, Hand, Info, Paintbrush, Plus,
  RefreshCw, Settings2, Square, SquarePen, Trash2, TriangleAlert, Wrench,
} from 'lucide-react'
import { aiName, ask, useLive, type Ai, type Live, type Message, type Permission } from './live'
import type { Agent } from './model.ts'
import { Badge } from './Panels'
import { IconButton, Modal, Portrait, Source } from './ui'

/** Ejecuta una orden y recuerda por qué ha fallado, si falla. */
function useOrder() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function order(what: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await what()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { error, busy, order }
}
const Problem = ({ text }: { text: string }) =>
  text ? (
    <p className="problem" role="alert">
      <CircleAlert size={17} />
      {text}
    </p>
  ) : null

/** Lo justo para leer bien una respuesta: bloques de código, `código` y negritas. Nunca HTML. */
function Text({ children }: { children: string }) {
  const inline = (t: string): ReactNode[] =>
    t.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((s, i) =>
      s.length > 2 && s[0] === '`' && s.endsWith('`') ? (
        <code key={i}>{s.slice(1, -1)}</code>
      ) : s.length > 4 && s.startsWith('**') && s.endsWith('**') ? (
        <strong key={i}>{s.slice(2, -2)}</strong>
      ) : (
        s.replace(/^#{1,6} /gm, '')
      ),
    )
  return children
    .split(/```[^\n]*\n([\s\S]*?)(?:```|$)/)
    .map((s, i) => (i % 2 ? <pre key={i} tabIndex={0}>{s.trimEnd()}</pre> : s.trim() && <p key={i}>{inline(s.trim())}</p>))
}

export function Ask({ agent, ask: p }: { agent: Agent; ask: Permission }) {
  const { error, busy, order } = useOrder()
  const reply = (permitir: boolean) =>
    order(() => ask('POST', `agentes/${agent.id}/permiso`, { permiso: p.id, permitir }))
  return (
    <div className="permission" role="group" aria-label={agent.name + ' pide permiso'}>
      <strong>
        <Hand size={18} />
        {agent.name} pide permiso
      </strong>
      <p>{p.titulo}</p>
      <pre tabIndex={0}>{p.detalle}</pre>
      <Problem text={error} />
      <div className="modal-actions">
        <button className="secondary" disabled={busy} onClick={() => reply(false)}>
          Denegar
        </button>
        <button className="primary" disabled={busy} onClick={() => reply(true)}>
          <Check />
          Permitir una vez
        </button>
      </div>
    </div>
  )
}

type Places = { ruta: string; arriba: string; dentro: { nombre: string; ruta: string }[] }
function FolderPicker({ from, pick }: { from: string; pick: (path: string) => void }) {
  const [here, setHere] = useState<Places | null>(null)
  const { error, order } = useOrder()
  const go = (ruta: string) => order(async () => setHere(await ask<Places>('POST', 'carpetas', { ruta })))
  useEffect(() => {
    // La carpeta habitual puede no existir todavía.
    go(from).then((ok) => ok || go(''))
  }, [])
  return (
    <div className="folders">
      <div className="line">
        <span className="path">{here?.ruta}</span>
        <button type="button" className="secondary" disabled={!here} onClick={() => pick(here!.ruta)}>
          Usar esta
        </button>
      </div>
      <Problem text={error} />
      <ul>
        {here?.arriba && (
          <li>
            <button type="button" onClick={() => go(here.arriba)}>
              <CornerLeftUp size={17} />
              Subir un nivel
            </button>
          </li>
        )}
        {here?.dentro.map((d) => (
          <li key={d.ruta}>
            <button type="button" onClick={() => go(d.ruta)}>
              <Folder size={17} />
              {d.nombre}
              <ChevronRight size={15} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Prepare({ agent, live, done, openAis }: { agent: Agent; live: Live; done: () => void; openAis: () => void }) {
  const now = live.agentes[agent.id]
  const ready = live.ias.filter((a) => a.lista)
  const usual = agent.provider === 'nvidia' ? 'codex' : 'claude'
  const [ia, setIa] = useState(now?.ia ?? (ready.find((a) => a.id === usual) ?? ready[0])?.id ?? '')
  const [carpeta, setFolder] = useState(now?.carpeta ?? live.habitual)
  const [permiso, setLimit] = useState(now?.permiso ?? 'leer')
  const [picking, setPicking] = useState(false)
  const { error, busy, order } = useOrder()
  const chosen = live.ias.find((a) => a.id === ia)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (await order(() => ask('PUT', 'agentes/' + agent.id, { ia, carpeta, permiso }))) done()
  }
  return (
    <form className="prepare" onSubmit={submit}>
      <fieldset>
        <legend>¿Con qué IA trabaja?</legend>
        <div className="options">
          {live.ias.map((a) => (
            <label key={a.id} className={a.lista ? '' : 'missing'}>
              <input type="radio" name="ia" checked={ia === a.id} onChange={() => setIa(a.id)} />
              <span>
                {a.nombre}
                {!a.lista && <small>No encontrada</small>}
              </span>
            </label>
          ))}
        </div>
        {chosen && !chosen.lista && <p className="hint">{chosen.instalar}</p>}
        <button type="button" className="link" onClick={openAis}>
          <Plus size={15} />
          Añadir otra IA
        </button>
      </fieldset>
      <fieldset>
        <legend>¿En qué carpeta?</legend>
        <div className="folder-line">
          <input
            type="text"
            aria-label="Carpeta de trabajo"
            spellCheck={false}
            value={carpeta}
            onChange={(e) => setFolder(e.target.value)}
          />
          <button type="button" className="secondary" aria-expanded={picking} onClick={() => setPicking(!picking)}>
            <FolderOpen />
            Buscar
          </button>
        </div>
        {picking && (
          <FolderPicker
            from={carpeta}
            pick={(p) => {
              setFolder(p)
              setPicking(false)
            }}
          />
        )}
      </fieldset>
      <fieldset>
        <legend>¿Qué puede hacer?</legend>
        <div className="options">
          <label>
            <input type="radio" name="permiso" checked={permiso === 'leer'} onChange={() => setLimit('leer')} />
            <span>
              Solo leer
              <small>Mira y responde, sin cambiar archivos.</small>
            </span>
          </label>
          <label>
            <input type="radio" name="permiso" checked={permiso === 'editar'} onChange={() => setLimit('editar')} />
            <span>
              Cambiar archivos
              <small>Crea y modifica dentro de su carpeta.</small>
            </span>
          </label>
        </div>
        {chosen?.propia ? (
          <p className="hint warn">
            <TriangleAlert size={17} />
            Órbita no puede limitar lo que hace {chosen.nombre}. Depende de las opciones que lleve su comando.
          </p>
        ) : (
          <p className="hint">
            {ia === 'codex'
              ? 'Codex no pregunta: trabaja dentro de este límite.'
              : permiso === 'editar'
                ? 'Antes de ejecutar comandos, Claude te pedirá permiso aquí.'
                : 'Si quiere mirar fuera de su carpeta, Claude te pedirá permiso aquí.'}
          </p>
        )}
      </fieldset>
      <Problem text={error} />
      <div className="modal-actions">
        {now && (
          <button type="button" className="secondary" onClick={done}>
            Volver
          </button>
        )}
        <button className="primary" disabled={busy || !ia}>
          <Check />
          {now ? 'Guardar' : 'Preparar a ' + agent.name}
        </button>
      </div>
    </form>
  )
}

const hour = (at: number) => new Date(at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
// Lo que se estaba escribiendo a cada agente no se pierde al cerrar su ventana.
const drafts = new Map<string, string>()
export function Chat({ agent, close, edit, openAis }: { agent: Agent; close: () => void; edit: () => void; openAis: () => void }) {
  const live = useLive()!
  const now = live.agentes[agent.id]
  const [setup, setSetup] = useState(!now)
  const [list, setList] = useState<Message[]>([])
  const [text, setText] = useState(drafts.get(agent.id) ?? '')
  const { error, busy, order } = useOrder()
  const end = useRef<HTMLDivElement>(null)
  const working = now && now.estado !== 'idle'
  useEffect(() => {
    let current = true
    ask<Message[]>('GET', 'agentes/' + agent.id)
      .then((m) => current && setList(m))
      .catch(() => {})
    return () => {
      current = false
    }
  }, [agent.id, now?.mensajes])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [list, now?.permisos.length, setup])
  const write = (t: string) => {
    drafts.set(agent.id, t)
    setText(t)
  }
  async function send() {
    if (!text.trim() || working || busy) return
    if (await order(() => ask('POST', `agentes/${agent.id}/tarea`, { texto: text, nombre: agent.name, rol: agent.role }))) write('')
  }
  return (
    <Modal title={setup && now ? 'Ajustes de ' + agent.name : agent.name} close={close} wide>
      <div className="chat-head line">
        <Portrait agent={agent} size={52} />
        <div>
          <span>{agent.role}</span>
          <Source agent={agent} />
          {now && !setup && (
            <span className="path" title={now.carpeta}>
              {now.carpeta} · {now.permiso === 'leer' ? 'solo leer' : 'puede cambiar archivos'}
            </span>
          )}
        </div>
        {now && !setup && (
          <div className="chat-tools">
            <Badge state={now.estado} />
            <IconButton label="IA, carpeta y permisos" disabled={working} onClick={() => setSetup(true)}>
              <Settings2 />
            </IconButton>
            <IconButton
              label="Empezar una conversación nueva"
              disabled={working || !list.length}
              onClick={() => order(() => ask('POST', `agentes/${agent.id}/nueva`))}
            >
              <SquarePen />
            </IconButton>
            <IconButton label="Editar aspecto" onClick={edit}>
              <Paintbrush />
            </IconButton>
          </div>
        )}
      </div>
      {setup ? (
        <Prepare agent={agent} live={live} done={() => setSetup(false)} openAis={openAis} />
      ) : (
        <>
          <div className="chat" role="log" aria-label={'Conversación con ' + agent.name} tabIndex={0}>
            {!list.length && <p className="empty">Escríbele su primera tarea.</p>}
            {list.map((m) =>
              m.de === 'tu' || m.de === 'agente' ? (
                <div key={m.id} className={'bubble ' + m.de}>
                  <Text>{m.texto}</Text>
                  <time>{hour(m.hora)}</time>
                </div>
              ) : (
                <div key={m.id} className={'step ' + m.de}>
                  {m.de === 'paso' ? <Wrench size={14} /> : m.de === 'error' ? <CircleAlert size={16} /> : <Info size={14} />}
                  <span>{m.texto}</span>
                </div>
              ),
            )}
            {now?.permisos.map((p) => <Ask key={p.id} agent={agent} ask={p} />)}
            {now?.estado === 'working' && <div className="step busy">{now.tarea}…</div>}
            <div ref={end} />
          </div>
          <Problem text={error || (live.unida ? '' : 'La oficina está cerrada. Abre Orbita.cmd para seguir.')} />
          <div className="composer">
            <textarea
              aria-label={'Tarea para ' + agent.name}
              placeholder={
                now?.estado === 'waiting'
                  ? agent.name + ' espera tu respuesta'
                  : working
                    ? agent.name + ' está trabajando'
                    : 'Escribe una tarea'
              }
              rows={2}
              value={text}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  send()
                }
              }}
            />
            {working ? (
              <button className="secondary" disabled={busy} onClick={() => order(() => ask('POST', `agentes/${agent.id}/parar`))}>
                <Square />
                Detener
              </button>
            ) : (
              <button className="primary" disabled={busy || !text.trim()} onClick={send}>
                <ArrowUp />
                Enviar
              </button>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}

/** Quién necesita una respuesta, siempre a la vista encima del equipo. */
export function Pending({ team, open }: { team: Agent[]; open: (id: string) => void }) {
  const live = useLive()
  const waiting = team.filter((a) => live?.agentes[a.id]?.permisos.length)
  useEffect(() => {
    const title = document.title.replace(/^\(\d+\) /, '')
    document.title = (waiting.length ? `(${waiting.length}) ` : '') + title
  }, [waiting.length])
  if (!live) return null
  return (
    <>
      {!live.unida && (
        <p className="problem" role="alert">
          <CircleAlert size={17} />
          La oficina está cerrada. Abre Orbita.cmd para que vuelvan a trabajar.
        </p>
      )}
      {waiting.map((a) => (
        <button key={a.id} className="needs" onClick={() => open(a.id)}>
          <Hand size={18} />
          <span>
            <strong>{a.name} te necesita</strong>
            {live.agentes[a.id].permisos[0].titulo}
          </span>
          <ChevronRight size={17} />
        </button>
      ))}
    </>
  )
}

const examples = [
  ['Gemini', 'gemini -p {tarea}'],
  ['OpenCode', 'opencode run {tarea}'],
  ['Ollama', 'ollama run llama3.2'],
]
export function Ais({ close }: { close: () => void }) {
  const live = useLive()!
  const blank = { id: '', nombre: '', comando: '' }
  const [form, setForm] = useState(blank)
  const { error, busy, order } = useOrder()
  const row = (a: Ai) => (
    <li key={a.id}>
      <span className={'light ' + (a.lista ? 'on' : '')} />
      <div>
        <strong>{a.nombre}</strong>
        <small>{a.lista ? (a.comando ?? 'Lista para trabajar') : a.instalar}</small>
      </div>
      {a.propia && (
        <>
          <IconButton label={'Editar ' + a.nombre} onClick={() => setForm({ id: a.id, nombre: a.nombre, comando: a.comando! })}>
            <Settings2 />
          </IconButton>
          <IconButton label={'Quitar ' + a.nombre} onClick={() => order(() => ask('DELETE', 'ias/' + a.id))}>
            <Trash2 />
          </IconButton>
        </>
      )}
    </li>
  )
  return (
    <Modal title="IAs de tu oficina" close={close}>
      <div className="line">
        <p>Usan la sesión que ya tengas iniciada en este ordenador.</p>
        <button className="link" disabled={busy} onClick={() => order(() => ask('POST', 'revisar'))}>
          <RefreshCw size={15} />
          Volver a buscar
        </button>
      </div>
      <ul className="ais">{live.ias.map(row)}</ul>
      <form
        className="prepare"
        onSubmit={async (e) => {
          e.preventDefault()
          if (await order(() => ask('POST', 'ias', { ...form, id: form.id || undefined }))) setForm(blank)
        }}
      >
        <h3>{form.id ? 'Cambiar ' + form.nombre : 'Añadir otra IA'}</h3>
        <label>
          Nombre
          <input type="text" maxLength={24} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
        </label>
        <label>
          Comando
          <input
            type="text"
            maxLength={500}
            spellCheck={false}
            placeholder="programa {tarea}"
            value={form.comando}
            onChange={(e) => setForm({ ...form, comando: e.target.value })}
          />
        </label>
        <p className="hint">
          La tarea va donde pongas <code>{'{tarea}'}</code>. Si no lo pones, se envía por la entrada del programa. No
          escribas claves aquí.
        </p>
        <div className="group-filters">
          {examples.map(([nombre, comando]) => (
            <button type="button" key={nombre} onClick={() => setForm({ id: '', nombre, comando })}>
              {nombre}
            </button>
          ))}
        </div>
        <Problem text={error} />
        <div className="modal-actions">
          {form.id && (
            <button type="button" className="secondary" onClick={() => setForm(blank)}>
              Cancelar
            </button>
          )}
          <button className="primary" disabled={busy || !form.nombre.trim() || !form.comando.trim()}>
            <Check />
            {form.id ? 'Guardar' : 'Añadir'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
