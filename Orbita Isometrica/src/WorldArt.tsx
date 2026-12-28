import { memo, type CSSProperties } from 'react'
import { avatars, items, worldInfo, activity, type Agent, type Design, type Piece, type Point } from './model.ts'
import { scene, rooms, friend } from './pixel-assets'
import heads from './cabezas.json' with { type: 'json' }

// Each symbol is drawn on the same small pixel grid as the character.
const badges = [
  [],
  ['y....y....y', 'yy..yyy..yy', 'yyy.yyy.yyy', '.yyyyyyyyy.', '.ooooooooo.'],
  ['pp.....pp', 'ppp...ppp', 'pppphpppp', 'ppp...ppp', 'pp.....pp'],
  ['.......ggg', 'ggg...gggg', '.ggg.gggg.', '..ggggg...', '....gg....', '....g.....'],
  ['..cccccc..', '.cc....cc.', 'cc......cc', 'c........c', 'ccc....ccc', 'ccc....ccc', 'ccc....ccc'],
  ['..yyyyyy..', 'yy......yy', '..yyyyyy..'],
  [
    '.....vvv..',
    '....vvvvv.',
    '....vv....',
    '...vvv....',
    '..vvvvv...',
    '.vvvvvvv..',
    'viooooooiv',
    'vvvvvvvvvv',
  ],
  ['...ppp...', '.ppppppp.', 'pppHHHppp', '.ppHHHpp.', '..ppppp..', '..pp.pp..'],
]
const ink: Record<string, string> = {
  y: '#ffe47a',
  o: '#d68b39',
  p: '#fa759b',
  h: '#ffcbab',
  H: '#ffdb54',
  g: '#71d65c',
  c: '#8bdcff',
  v: '#9062ed',
  i: '#4e396f',
}
// Cada accesorio indica su ancho, cuánto baja sobre la cabeza y su desplazamiento lateral.
const fit: [number, number, number][] = [
  [0, 0, 0],
  [36, 4, 0],
  [27, 7, 14],
  [30, 3, 0],
  [64, 28, 4],
  [44, -7, 0],
  [44, 7, 0],
  [25, 8, 15],
]
export const Sprite = memo(function Sprite({ agent }: { agent: Pick<Agent, 'avatar' | 'face' | 'tone' | 'accessory'> }) {
  const meta = avatars[agent.avatar],
    right = agent.face === 'front-right'
  const badge = badges[agent.accessory]
  const [middle, top] = (heads as unknown as Record<string, number[]>)[agent.avatar] ?? [50, 15]
  const [width, down, side] = fit[agent.accessory]
  return (
    <span aria-hidden="true" className="sprite">
      <img
        alt=""
        draggable="false"
        src={meta.sprite != null ? friend[meta.sprite] : right ? meta.right : meta.left}
        style={{
          scale: meta.sprite != null && right ? '-1 1' : undefined,
          filter: agent.tone ? 'hue-rotate(' + agent.tone + 'deg)' : undefined,
        }}
      />
      {agent.accessory > 0 && (
        <svg
          className="hat"
          viewBox={'0 0 ' + badge[0].length + ' ' + badge.length}
          shapeRendering="crispEdges"
          style={{
            width: width + '%',
            left: (right ? 100 - middle - side : middle + side) + '%',
            bottom: 100 - top - down + '%',
          }}
        >
          {badge.map((row, y) =>
            Array.from(
              row,
              (color, x) =>
                ink[color] && <rect key={x + ',' + y} x={x} y={y} width="1" height="1" fill={ink[color]} />,
            ),
          )}
        </svg>
      )}
    </span>
  )
})
export function Scenery({ sky, photo, night = false }: { sky: number; photo?: string; night?: boolean }) {
  return (
    <span className={'scenery' + (night ? ' moonlight' : '')} aria-hidden="true">
      {photo ? (
        <img alt="" src={photo} />
      ) : (
        <span style={{ backgroundImage: 'url("' + scene[sky] + '")', backgroundSize: '100% 100%' }} />
      )}
    </span>
  )
}
export const artSize = (size: number) => size / 9.6
export const place = (p: Point, width: number): CSSProperties => ({
  left: p.x + '%',
  top: p.y + '%',
  width: width + '%',
  zIndex: Math.round(p.z * 10),
})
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
// Las sombras forman una capa propia para no caer sobre los muebles vecinos.
const Shadow = memo(function Shadow({ p }: { p: Piece }) {
  const cast = items[p.key].shadow
  if (!cast) return null
  return (
    <img
      alt=""
      draggable="false"
      className="cast"
      src={cast.src}
      style={{
        left: p.x + ((p.flip ? -1 : 1) * cast.dx) / 9.6 + '%',
        top: p.y + cast.dy / 6.4 + '%',
        width: artSize(cast.w) + '%',
        scale: p.flip ? '-1 1' : undefined,
      }}
    />
  )
})
// Los muebles quietos no se vuelven a dibujar mientras se arrastra otro.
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
      <span style={{ scale: p.flip ? '-1 1' : undefined }}>
        <img draggable="false" src={sprite.src} alt="" />
        <Screens item={p} visible={active} />
      </span>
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

export function Base({ d }: { d: Pick<Design, 'base' | 'night' | 'hue'> }) {
  const original = d.base === 17 ? ' claude' : d.base === 18 ? ' nvidia' : ''
  return (
    <>
      <img
        draggable="false"
        className={'base' + original}
        style={{ filter: d.hue ? 'hue-rotate(' + d.hue + 'deg)' : undefined }}
        src={rooms[d.base][d.night ? 'night' : 'day']}
        alt=""
      />
      {original && <Wall board={d.base === 18} />}
    </>
  )
}
/** Recorrido de las pausas, en porcentaje del propio personaje y paralelo a las diagonales del suelo. */
export function route(a: Agent) {
  const side = a.face === 'front-left' ? 1 : -1
  // Quien está en el sofá sale por delante y se aparta de la mesa baja.
  if (!a.desk) return { back: -26 * side, rise: 13, side: -58 * side, down: -27 }
  const u = (a.x - 43.77) / 2.0771,
    v = (a.y - 23.09) / 1.5578
  // Junto a la pared se camina en paralelo a ella. En el centro, hacia el fondo.
  const beforeWall = (v - side * u) / 2 < 5
  return { back: 26 * side, rise: -13, side: 58 * side, down: beforeWall ? 27 : -27 }
}
export function stroll(d: Design, i: number, animate: boolean, editing = false) {
  const path = route(d.agents[i])
  return {
    className: animate ? ' moving' + (editing || d.rest === 1 ? '' : d.rest === 2 ? ' tour' : ' roam') : '',
    style: {
      '--back': path.back + '%',
      '--rise': path.rise + '%',
      '--side': path.back + path.side + '%',
      '--down': path.rise + path.down + '%',
      '--delay': (i % 4) * -0.7 + 's',
    } as CSSProperties,
  }
}
export function Room({
  d,
  step = 0,
  crew = true,
  editing = false,
  selected = '',
  lit = '',
  animate = false,
}: {
  d: Design
  step?: number
  crew?: boolean
  editing?: boolean
  selected?: string
  lit?: string
  animate?: boolean
}) {
  const now = d.agents.map((_, i) => activity(i, step).state)
  const occupied = new Set(crew ? d.agents.filter((_, i) => now[i] === 'working').map((a) => a.desk) : [])
  return (
    <>
      <Base d={d} />
      {d.pieces.map((p) => (
        <Shadow key={'s' + p.id} p={p} />
      ))}
      {d.pieces.map((p) => (
        <Furniture
          key={p.id}
          p={p}
          active={occupied.has(p.id)}
          editing={editing}
          selected={editing && p.id === selected}
        />
      ))}
      {crew &&
        d.agents.map((a, i) => {
          const walk = stroll(d, i, animate, editing)
          return (
            <div
              key={a.id}
              className={
                'actor ' + now[i] + walk.className + ((editing ? selected : lit) === a.id ? ' selected' : '')
              }
              style={{ ...place(a, artSize(62)), ...walk.style }}
              data-move={editing ? a.id : undefined}
            >
              <Sprite agent={a} />
            </div>
          )
        })}
    </>
  )
}
export function View({ d, crew = false }: { d: Design; crew?: boolean }) {
  return (
    <span className="world-view" aria-hidden="true">
      <Scenery sky={d.sky} photo={d.photo} night={d.night} />
      <span className={'stage mini-stage' + (d.night ? ' night' : '')}>
        <Room d={d} crew={crew} />
      </span>
    </span>
  )
}
export const Atmosphere = memo(function Atmosphere({
  sky,
  climate,
  effects,
}: {
  sky: number
  climate: number
  effects: boolean
}) {
  const mode = climate || worldInfo[sky][1]
  return (
    <div className="atmosphere" aria-hidden="true" style={{ '--spark': worldInfo[sky][2] } as CSSProperties}>
      {mode > 1 && (
        <div className={'climate weather-' + mode}>
          {Array.from({ length: mode === 2 ? 56 : 24 }, (_, i) => (
            <i
              key={i}
              style={
                {
                  left: ((i * 83) % 100) + '%',
                  animationDelay: -((i * 1.73) % 13) + 's',
                  animationDuration: (mode === 2 ? 0.75 + (i % 5) * 0.1 : 6 + (i % 7)) + 's',
                  '--size': (i % 4) + 3 + 'px',
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
      {effects && (
        <div className="glow-field">
          {Array.from({ length: 28 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 47) % 100) + '%',
                top: ((i * 73) % 98) + '%',
                animationDelay: -((i * 1.33) % 6) + 's',
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
})
