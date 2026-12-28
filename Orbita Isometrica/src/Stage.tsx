import { useRef, useState, type PointerEvent, type KeyboardEvent, type ReactNode } from 'react'
import {
  Sun,
  Moon,
  Tags,
  Focus,
  Plus,
  Minus,
  Maximize,
  Minimize,
  ChevronDown,
  Coffee,
  Hourglass,
} from 'lucide-react'
import { states, move, clamp, type Design, type Preferences } from './model.ts'
import { Atmosphere, Place, Room, Scenery, artSize, place, stroll, tallHats } from './WorldArt'
import { IconButton } from './ui'
import { crewNow, useLive } from './live'

type StageProps = {
  design: Design
  step: number
  prefs: Preferences
  editing: boolean
  selected: string
  lit: string
  focus: boolean
  pick: (id: string) => void
  save: (d: Design) => void
  toggleNames: () => void
  toggleFocus: () => void
  templates: () => void
  children?: ReactNode
}
type Drag = {
  id: string
  startX: number
  startY: number
  x: number
  y: number
  pointer: number
  moved: boolean
}
export default function Stage({
  design,
  step,
  prefs,
  editing,
  selected,
  lit,
  focus,
  pick,
  save,
  toggleNames,
  toggleFocus,
  templates,
  children,
}: StageProps) {
  const [zoom, setZoom] = useState(100)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [preview, setPreview] = useState<Design | null>(null)
  const drag = useRef<Drag | null>(null),
    stage = useRef<HTMLDivElement>(null)
  const d = preview || design
  const live = useLive()
  const statesNow = crewNow(live, d.agents, step)
  /** Lo que lleva sobre la cabeza quien te espera */
  const signOf = (id: string) => {
    const asks = live?.solicitudes.find((r) => r.sessionId === id)
    if (asks) return { permission: '!', question: '?', plan: '? plan' }[asks.kind]
    const s = live?.sesiones.find((s) => s.id === id)
    return s?.estado === 'failed' ? '✕' : s?.turno ? '⏳' : ''
  }
  const zoomTo = (level: number) => {
    const value = clamp(level, 60, 220)
    setZoom(value)
    if (value <= 100) setPan({ x: 0, y: 0 })
  }
  function pointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || drag.current) return
    const id = (e.target as Element).closest<HTMLElement>('[data-move]')?.dataset.move || ''
    if (!id && zoom <= 100) return
    drag.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      x: pan.x,
      y: pan.y,
      pointer: e.pointerId,
      moved: false,
    }
    if (id) pick(id)
  }
  function keyboardPan(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget || zoom <= 100 || !e.key.startsWith('Arrow')) return
    const { width: w, height: h } = stage.current!.getBoundingClientRect()
    e.preventDefault()
    setPan({
      x: clamp(pan.x + (e.key === 'ArrowRight' ? -45 : e.key === 'ArrowLeft' ? 45 : 0), -w * 0.44, w * 0.44),
      y: clamp(pan.y + (e.key === 'ArrowDown' ? -45 : e.key === 'ArrowUp' ? 45 : 0), -h * 0.44, h * 0.44),
    })
  }
  function pointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = drag.current
    if (!g || e.pointerId !== g.pointer) return
    const x = e.clientX - g.startX,
      y = e.clientY - g.startY
    if (!g.moved && Math.hypot(x, y) < 4) return
    if (!g.moved) {
      g.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    const { width: w, height: h } = stage.current!.getBoundingClientRect()
    if (g.id) setPreview(move(design, g.id, (x / w) * 100, (y / h) * 100))
    else setPan({ x: clamp(g.x + x, -w * 0.44, w * 0.44), y: clamp(g.y + y, -h * 0.44, h * 0.44) })
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== drag.current?.pointer) return
    drag.current = null
    if (preview && e.type === 'pointerup') save(preview)
    setPreview(null)
  }
  // El paisaje acompaña al zoom y al arrastre, pero menos que la sala, como algo que está lejos.
  const depth = Math.max(0, zoom / 100 - 1) * 0.35
  const far = depth
    ? { transform: `translate(${pan.x * depth * 1.1}px,${pan.y * depth * 1.1}px) scale(${1 + depth})` }
    : undefined
  return (
    <section className="scene" aria-label="Vista de la oficina">
      <Scenery sky={d.sky} photo={d.photo} night={d.night} style={far} />
      <div
        className={'viewport' + (zoom > 100 ? ' pannable' : '')}
        role="group"
        tabIndex={zoom > 100 ? 0 : undefined}
        aria-label={zoom > 100 ? 'Desplazar la vista con las flechas del teclado' : 'Agentes de la sala'}
        onKeyDown={keyboardPan}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div
          className={'stage' + (d.night ? ' night' : '') + (d.agents.length > 7 ? ' crowded' : '')}
          ref={stage}
          style={{ transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + zoom / 100 + ')' }}
        >
          <Place d={d}>
            <Room
              d={d}
              step={step}
              editing={editing}
              selected={selected}
              lit={lit}
              animate={d.animate}
            />
          </Place>
          {d.agents.map((a, i) => {
            const { state, task } = statesNow[i]
            const walk = stroll(d, i, d.animate, editing, live)
            const sign = editing ? '' : signOf(a.id)
            return (
              <button
                key={a.id}
                className={'hit ' + state + walk.className + (a.id === (editing ? selected : lit) ? ' lit' : '') + (tallHats.includes(a.accessory) ? ' hatted' : '')}
                data-move={editing ? a.id : undefined}
                style={{ ...place(a, artSize(62)), ...walk.style, zIndex: 1100 }}
                aria-label={a.name + ' · ' + states[state] + ' · ' + task}
                title={a.name + ' · ' + task}
                onClick={() => pick(a.id)}
              >
                {sign && (
                  <span className="sign" aria-hidden="true">
                    {sign}
                  </span>
                )}
                {(prefs.names || a.id === lit || a.id === selected) && (
                  <span className="tag">
                    {state === 'idle' ? <Coffee /> : state === 'waiting' ? <Hourglass /> : <i />}
                    <span>{a.name}</span>
                  </span>
                )}
                {state === 'idle' && (
                  <svg
                    className="nap"
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="white"
                    strokeWidth="2"
                  >
                    <path d="M1 7h6l-6 7h6M9 2h5l-5 5h5" />
                  </svg>
                )}
              </button>
            )
          })}
        </div>
      </div>
      <Atmosphere sky={d.sky} climate={d.climate} effects={d.effects} />
      <div className="station">
        {editing ? (
          <h1>{d.name}</h1>
        ) : (
          <h1>
            <button onClick={templates} aria-label={'Cambiar mundo, ' + d.name}>
              {d.name}
              <ChevronDown size={18} />
            </button>
          </h1>
        )}
        <div className="summary">
          {(Object.keys(states) as (keyof typeof states)[]).map((s) => {
            const count = statesNow.filter((m) => m.state === s).length
            return count ? (
              <span key={s} className={s}>
                <i />
                {count} {states[s].toLowerCase()}
              </span>
            ) : null
          })}
        </div>
      </div>
      <div className="dock left">
        <IconButton
          label="Iluminación de día"
          aria-pressed={!d.night}
          onClick={() => save({ ...design, night: false })}
        >
          <Sun />
        </IconButton>
        <IconButton
          label="Iluminación de noche"
          aria-pressed={d.night}
          onClick={() => save({ ...design, night: true })}
        >
          <Moon />
        </IconButton>
        <b />
        <IconButton label="Mostrar nombres" aria-pressed={prefs.names} onClick={toggleNames}>
          <Tags />
        </IconButton>
      </div>
      <div className="dock right">
        <IconButton label="Alejar" disabled={zoom <= 60} onClick={() => zoomTo(zoom - 20)}>
          <Minus />
        </IconButton>
        <button
          className="percent"
          aria-label={zoom + '%, restablecer zoom'}
          title="Restablecer zoom"
          onClick={() => zoomTo(100)}
        >
          {zoom}%
        </button>
        <IconButton label="Acercar" disabled={zoom >= 220} onClick={() => zoomTo(zoom + 20)}>
          <Plus />
        </IconButton>
        <b />
        <IconButton label="Centrar sala" onClick={() => zoomTo(100)}>
          <Focus />
        </IconButton>
        {!editing && (
          <IconButton label={focus ? 'Mostrar paneles' : 'Ampliar oficina'} onClick={toggleFocus}>
            {focus ? <Minimize /> : <Maximize />}
          </IconButton>
        )}
      </div>
      {children}
    </section>
  )
}
