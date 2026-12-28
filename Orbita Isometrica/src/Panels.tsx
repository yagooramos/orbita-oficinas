import { useState, type ReactNode } from 'react'
import {
  UsersRound,
  Activity,
  SlidersHorizontal,
  ArrowRight,
  Coffee,
  Hourglass,
  AudioLines,
  Pencil,
  Check,
  X,
  Search,
  Pause,
  Play,
  Eye,
  FlaskConical,
} from 'lucide-react'
import { type Agent, type Preferences, type Status, activity, providerName, states, history } from './model.ts'
import { aiName, crewNow, useLive } from './live'
import { Pending } from './Office'
import { Portrait, Source, EventIcon, IconButton, Modal, Toggle } from './ui'

type Session = { team: Agent[]; step: number; at: number; open: (id: string) => void }
const time = (at: number, age: number) =>
  new Date(at - age * 1000).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
function Log({
  team,
  step,
  at,
  open,
  limit = 24,
  filter,
  query = '',
}: Session & { limit?: number; filter?: string; query?: string }) {
  const live = useLive()
  const happened = live
    ? live.actividad.flatMap((ev) => {
        const agent = team.find((a) => a.id === ev.agente)
        return agent
          ? [{ key: ev.id, agent, label: ev.texto, state: ev.estado, when: time(ev.hora, 0), source: aiName(live, agent.id) }]
          : []
      })
    : history(team, step).map((ev) => ({ ...ev, key: ev.age, when: time(at, ev.age), source: ev.agent.provider as string }))
  const events = happened.filter(
    (ev) =>
      (!filter || ev.agent.id === filter) &&
      [ev.agent.name, ev.label, ev.source]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <div className="events">
      {events.slice(0, limit).map(({ agent, label, key, when, state }) => (
        <button className="event" key={key} onClick={() => open(agent.id)} disabled={!!filter}>
          <EventIcon state={state} />
          <span>
            <strong>{agent.name}</strong> {label[0].toLowerCase() + label.slice(1)}
          </span>
          <time>{when}</time>
        </button>
      ))}
      {!events.length && <p>{query ? 'No hay actividad que coincida con tu búsqueda.' : 'Todavía no hay actividad.'}</p>}
    </div>
  )
}
export function Badge({ state }: { state: Status }) {
  const Icon = state === 'working' ? AudioLines : state === 'idle' ? Coffee : Hourglass
  return (
    <span className={'badge ' + state}>
      <Icon size={15} />
      {states[state]}
    </span>
  )
}
export function Team({
  light,
  viewLog,
  ...session
}: Session & { light: (id: string) => void; viewLog: () => void }) {
  const live = useLive()
  const [filter, setFilter] = useState('all')
  const [show, setShow] = useState(false)
  const { team, open, step } = session
  const now = crewNow(live, team, step)
  const sourceOf = (a: Agent) => (live ? aiName(live, a.id) : providerName[a.provider])
  const filters: Record<string, string> = {
    all: 'Todos',
    ...Object.fromEntries((live ? team.map(sourceOf) : Object.values(providerName)).map((n) => ['de ' + n, n])),
    ...states,
  }
  const list = team
    .map((a, i) => ({ ...now[i], a }))
    .filter(({ a, state }) => filter === 'all' || filter === 'de ' + sourceOf(a) || filter === state)
  return (
    <div className="team">
      <Pending team={team} open={open} />
      <div className="line">
        <h2>
          <UsersRound />
          Agentes <span className="count">{list.length}</span>
        </h2>
        <IconButton
          label="Filtrar agentes"
          aria-expanded={show}
          aria-pressed={show || filter !== 'all'}
          onClick={() => setShow(!show)}
        >
          <SlidersHorizontal />
        </IconButton>
      </div>
      {show && (
        <div className="filters">
          {Object.keys(filters).map((key) => {
            const k = key
            return (
              <button
                key={k}
                aria-pressed={filter === k}
                onClick={() => {
                  setFilter(k)
                  setShow(false)
                }}
              >
                {filter === k && <Check size={14} />}
                {filters[k]}
              </button>
            )
          })}
        </div>
      )}
      {!show && filter !== 'all' && (
        <button className="resetfilter" onClick={() => setFilter('all')}>
          {filters[filter]}
          <X size={14} />
        </button>
      )}
      <div className="rows">
        {list.map(({ a, state }) => (
          <button
            key={a.id}
            className="person"
            onClick={() => open(a.id)}
            onMouseEnter={() => light(a.id)}
            onMouseLeave={() => light('')}
            onFocus={() => light(a.id)}
            onBlur={() => light('')}
          >
            <Portrait agent={a} />
            <span className="id">
              <strong>{a.name}</strong>
              <Source agent={a} />
            </span>
            <Badge state={state} />
          </button>
        ))}
        {!list.length && <p>No hay agentes con este filtro.</p>}
      </div>
      <div className="log-head line">
        <h2>
          <Activity />
          Actividad reciente
        </h2>
        <button className="link" onClick={viewLog}>
          Ver todo
          <ArrowRight size={15} />
        </button>
      </div>
      <Log {...session} limit={4} />
    </div>
  )
}
export function Details({
  close,
  edit,
  id,
  ...session
}: Session & { id: string; close: () => void; edit: () => void }) {
  const idx = session.team.findIndex((a) => a.id === id)
  const a = session.team[idx]
  const { state, task } = activity(idx, session.step)
  return (
    <Modal title="Perfil del agente" close={close}>
      <div className="bio">
        <Portrait agent={a} size={76} />
        <div>
          <h3>{a.name}</h3>
          <Source agent={a} />
        </div>
        <Badge state={state} />
      </div>
      <dl>
        <div>
          <dt>Rol</dt>
          <dd>{a.role}</dd>
        </div>
        <div>
          <dt>Actividad</dt>
          <dd>{task}</dd>
        </div>
      </dl>
      <h3>Últimos eventos</h3>
      <Log {...session} limit={3} filter={id} />
      <div className="modal-actions">
        <button className="primary" onClick={edit}>
          <Pencil />
          Editar perfil
        </button>
      </div>
    </Modal>
  )
}
export function ActivityLog({
  close,
  paused,
  toggle,
  ...session
}: Session & { close: () => void; paused: boolean; toggle: () => void }) {
  const [query, setQuery] = useState('')
  const live = useLive()
  return (
    <Modal title="Actividad del equipo" close={close}>
      {!live && <div className="line">
        <p>Eventos de ejemplo</p>
        <button className="link" onClick={toggle}>
          {paused ? <Play size={16} /> : <Pause size={16} />}
          {paused ? 'Reanudar demo' : 'Pausar demo'}
        </button>
      </div>}
      <label className="search">
        <Search size={17} />
        <input
          aria-label="Buscar actividad"
          placeholder="Buscar por nombre, proveedor o evento"
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
      </label>
      <Log {...session} query={query} />
    </Modal>
  )
}
export function PreferencesPanel({
  prefs,
  change,
  close,
}: {
  prefs: Preferences
  change: (p: Preferences) => void
  close: () => void
}) {
  const toggle = (key: keyof Preferences, label: string, hint?: ReactNode) => (
    <Toggle label={label} active={prefs[key]} change={() => change({ ...prefs, [key]: !prefs[key] })}>
      {hint}
    </Toggle>
  )
  return (
    <Modal title="Ajustes de vista" close={close}>
      {toggle('names', 'Nombres en la sala')}
      {toggle('large', 'Texto grande', 'Amplía los nombres y los textos de los paneles.')}
      {toggle('contrast', 'Alto contraste', 'Refuerza los textos y los bordes.')}
      {toggle(
        'still',
        'Reducir movimiento',
        'Detiene el clima, los efectos y las animaciones. Se respeta también la preferencia del dispositivo.',
      )}
      <p>
        Las flechas mueven el objeto seleccionado en el editor. Con zoom, enfoca la sala y usa las flechas
        para recorrerla. Escape cierra la vista ampliada y los diálogos.
      </p>
    </Modal>
  )
}
export function Demo({ close, toggle, paused }: { close: () => void; toggle: () => void; paused: boolean }) {
  return (
    <Modal title="Modo demo" close={close}>
      <h3 className="demo-head">
        <FlaskConical /> Actividad simulada
      </h3>
      <p>Los estados de ejemplo cambian cada 30 segundos. Puedes detenerlos mientras comparas diseños.</p>
      <h3 className="demo-head">
        <Eye /> Solo lectura
      </h3>
      <p>
        Esta página suelta no envía órdenes a ninguna IA y los cambios de aspecto solo se guardan en este
        navegador. Para trabajar de verdad, abre la oficina con Orbita.cmd.
      </p>
      <div className="modal-actions">
        <button
          className="primary"
          onClick={() => {
            toggle()
            close()
          }}
        >
          {paused ? <Play /> : <Pause />}
          {paused ? 'Reanudar demo' : 'Pausar demo'}
        </button>
      </div>
    </Modal>
  )
}
