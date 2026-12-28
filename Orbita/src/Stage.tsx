import { memo, useRef, useState, type CSSProperties, type PointerEvent, type KeyboardEvent } from 'react'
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
import { rooms, type Piece } from './art.ts'
import {
  avatars,
  items,
  activity,
  states,
  move,
  clamp,
  type Design,
  type Point,
  type Preferences,
} from './model.ts'
import Cosmos from './Cosmos'
import { IconButton } from './ui'

const Background = memo(Cosmos)
const place = (p: Point, width: number): CSSProperties => ({
  left: p.x + '%',
  top: p.y + '%',
  width: width + '%',
  zIndex: Math.round(p.z * 10),
})
const artSize = (size: number) => size / 9.6

function Screens({ item, visible }: { item: Piece; visible: boolean }) {
  const sprite = items[item.key]
  if (!sprite.screens) return null
  return (
    <svg className="screen" aria-hidden="true" viewBox={'0 0 ' + sprite.w + ' ' + sprite.h}>
      {sprite.screens.map(([x0, y0, x1, y1, h], j) => (
        <g key={j} transform={'matrix(1 ' + (y1 - y0) / (x1 - x0) + ' 0 1 ' + x0 + ' ' + y0 + ')'}>
          <rect width={x1 - x0} height={h} fill={visible ? '#10213b' : '#19233c'} />
          {visible ? (
            j === 0 ? (
              [8, 12, 10, 7, 13, 9].map((w, k) => (
                <rect
                  key={k}
                  x={k % 2 ? 4 : 2}
                  y={2 + k * 2.5}
                  width={w}
                  height="1"
                  fill={['#9cdcfe', '#cba7ff', '#73f1ce', '#f9b883'][k % 4]}
                />
              ))
            ) : (
              <>
                <path d="M2 9l4-3 4 2 6-5 5 5 6-4 5 1" stroke="#5fead4" fill="none" strokeWidth="1.25" />
                <rect x="2" y="11" width="30" height="0.7" fill="#667dff" />
              </>
            )
          ) : (
            <path d="M3 5h8" stroke="#7ea1dd" />
          )}
        </g>
      ))}
    </svg>
  )
}
// Stationary furniture need not rerender while dragging another object or panning.
const Furniture = memo(function Furniture({
  p,
  editing,
  selected,
  active,
}: {
  p: Piece
  editing: boolean
  selected: boolean
  active: boolean
}) {
  const sprite = items[p.key]
  return (
    <div
      data-move={editing ? p.id : undefined}
      className={'piece' + (selected ? ' selected' : '')}
      style={place(p, artSize(sprite.w))}
    >
      <img draggable="false" src={sprite.src} alt="" />
      <Screens item={p} visible={active} />
    </div>
  )
})
function Wall({ board }: { board: boolean }) {
  return (
    <svg className="wall" viewBox="0 0 960 640" aria-hidden="true">
      <g transform={'matrix(1 .5 0 1 565 ' + (board ? 136 : 125) + ')'}>
        {['#ffb56f', '#b795ff', '#2ec9a9', '#fd85a6', '#a38bfc'].map((c, i) => (
          <rect key={i} x={3 + 21 * (i % 3)} y={7 + (i > 2 ? 14 : 0)} width="13" height="8" fill={c} />
        ))}
      </g>
      <g transform={'matrix(1 .5 0 1 640 ' + (board ? 178 : 169) + ')'}>
        <path d="M3 10H40 M3 18H40 M3 26H40" stroke="#283353" />
        <path
          d="M3 23L8 16L13 18L18 9L22 11L27 8L31 16L36 11L40 12"
          fill="none"
          stroke="#56f3c1"
          strokeWidth="2"
        />
      </g>
    </svg>
  )
}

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
}: StageProps) {
  const [zoom, setZoom] = useState(100)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [preview, setPreview] = useState<Design | null>(null)
  const drag = useRef<Drag | null>(null),
    stage = useRef<HTMLDivElement>(null)
  const d = preview || design
  const statesNow = d.agents.map((_, i) => activity(i, step))
  const occupied = new Set(d.agents.filter((_, i) => statesNow[i].state === 'working').map((a) => a.desk))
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
  return (
    <section className="scene" aria-label="Vista de la oficina">
      {d.photo ? <img alt="" className="photo" src={d.photo} /> : <Background sky={d.sky} />}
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
          className="stage"
          ref={stage}
          style={{ transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + zoom / 100 + ')' }}
        >
          <img
            draggable="false"
            className={'base ' + d.base}
            style={{ filter: 'hue-rotate(' + d.hue + 'deg)' }}
            src={rooms[d.base][d.night ? 'night' : 'day']}
            alt=""
          />
          <Wall board={d.base === 'nvidia'} />
          {d.pieces.map((p) => (
            <Furniture
              key={p.id}
              p={p}
              active={occupied.has(p.id)}
              editing={editing}
              selected={editing && p.id === selected}
            />
          ))}
          {d.agents.map((a, i) => {
            const s = statesNow[i].state,
              avatar = avatars[a.avatar],
              selectedNow = editing ? selected === a.id : lit === a.id
            return (
              <div
                key={a.id}
                className={'actor ' + s + (selectedNow ? ' selected' : '')}
                style={place(a, artSize(62))}
                data-move={editing ? a.id : undefined}
              >
                <img
                  src={a.face === 'front-left' ? avatar.left : avatar.right}
                  draggable="false"
                  alt=""
                  style={{ filter: 'hue-rotate(' + a.tone + 'deg)', animationDelay: -i * 0.6 + 's' }}
                />
              </div>
            )
          })}
          {d.agents.map((a, i) => {
            const { state, task } = statesNow[i]
            return (
              <button
                key={a.id}
                className={'hit ' + state + (a.id === lit ? ' lit' : '')}
                data-move={editing ? a.id : undefined}
                style={{ ...place(a, artSize(62)), zIndex: 1100 }}
                aria-label={a.name + ' · ' + states[state] + ' · ' + task}
                title={a.name + ' · ' + task}
                onClick={() => pick(a.id)}
              >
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
      <div className="station">
        {editing ? (
          <h1>{d.name}</h1>
        ) : (
          <h1>
            <button onClick={templates} aria-label={'Cambiar plantilla, ' + d.name}>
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
