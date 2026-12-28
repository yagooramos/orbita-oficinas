import { useState, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { Sun, Moon, Tags, Focus, Plus, Minus, Maximize, Minimize, ChevronDown } from 'lucide-react'
import { states, activity, clamp, type Design, type Preferences } from './model.ts'
import { IconButton } from './ui'
import { Scenery, Island, Workers, Atmosphere } from './WorldArt'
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
}
type Drag = {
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
}: StageProps) {
  const [zoom, setZoom] = useState(100)
  const [pan, setPan] = useState({ x: 0, y: 0 })

  const drag = useRef<Drag | null>(null),
    stage = useRef<HTMLDivElement>(null)
  const d = design
  const statesNow = d.agents.map((_, i) => activity(i, step))
  const zoomTo = (level: number) => {
    const value = clamp(level, 60, 220)
    setZoom(value)
    if (value <= 100) setPan({ x: 0, y: 0 })
  }
  function pointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || drag.current) return
    if (zoom <= 100) return
    drag.current = {
      startX: e.clientX,
      startY: e.clientY,
      x: pan.x,
      y: pan.y,
      pointer: e.pointerId,
      moved: false,
    }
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
    setPan({ x: clamp(g.x + x, -w * 0.44, w * 0.44), y: clamp(g.y + y, -h * 0.44, h * 0.44) })
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== drag.current?.pointer) return
    drag.current = null
  }
  return (
    <section className="scene" aria-label="Vista de la oficina">
      <Scenery sky={d.sky} photo={d.photo} night={d.night} />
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
          className={
            'stage world-map' +
            (d.base >= 14 ? ' original' : '') +
            (d.agents.length > 6 ? ' packed' : '') +
            (d.agents.length > 12 ? ' full' : '')
          }
          ref={stage}
          style={{ transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + zoom / 100 + ')' }}
        >
          <Island d={d} />
          <Workers
            d={d}
            pick={pick}
            lit={selected || lit}
            step={step}
            names={prefs.names}
            editing={editing}
          />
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
    </section>
  )
}
