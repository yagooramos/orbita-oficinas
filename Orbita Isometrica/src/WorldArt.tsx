import { memo, type CSSProperties, type ReactNode } from 'react'
import { avatars, items, nativeLook, worldInfo, type Agent, type Design, type Piece, type Point } from './model.ts'
import { scene, rooms, friend } from './pixel-assets'
import parajes from './parajes.json' with { type: 'json' }
import { crewNow, useLive, type Live } from './live'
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
  // Escafandra: una burbuja de cristal con su anilla.
  Array.from({ length: 27 }, (_, y) =>
    Array.from({ length: 28 }, (_, x) => {
      const r = Math.hypot((x - 13.5) / 14, (y - 13) / 13.4)
      if (y > 23) return Math.abs(x - 13.5) < 10 - (y - 24) ? (y === 24 ? 't' : 'n') : '.'
      if (r > 1) return '.'
      if (r > 0.925) return 'w'
      return r > 0.68 && r < 0.8 && x < 11 && y < 13 && y > 4 ? 'W' : 'G'
    }).join(''),
  ),
  ['.....www.....', '.....www.....', '...qqqqqqq...', '..qqqqqqqqq..', '.wwwwwwwwwww.', '.qqqqqqqqqqq.', 'wwwwwwwwwwwww', '.wwwwwwwwwww.'],
  [
    '..........s..........',
    '........sssss........',
    '......ssSsssSss......',
    '....ssssSsssSssss....',
    '..ssssSssssssssSsss..',
    'sssssSsssssssssSsssss',
    '..SSSSSSSSSSSSSSSSS..',
  ],
  ['.....e.....', '....eee....', '.....m.....', '.....m.....', '.....m.....', 'c.mmmmmmm.c', 'cmmmmmmmmmc', 'c.........c'],
  ['.........LL....', '....llllll.....', '..lllLllllll...', '.llllLlllllll..', 'llLLLLLLLLllll.', '.lllllLllllllll', '...lll.lll.ll..'],
  ['....nnnnnn....', '..nnyyWWynnn..', '.nnyyeWWeynnn.', '.nnnnyeeynnnn.', 'nnnnnnnnnnnnnn', '.oooooooooooo.'],
  ['.......d.......', '....ddddddd....', '.ddddddddddddd.', 'dddddddtddddddd', '..ddddddddddt..', '...iiiiiiiiit..', '...iiiiiiiiit..', '............t..'],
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
  w: '#e8f1ff',
  W: '#ffffffd9',
  G: '#a9dcff30',
  t: '#ffcf5a',
  n: '#f0a52c',
  q: '#e2544f',
  s: '#e6bd6c',
  S: '#b98a3f',
  e: '#7ff8ff',
  m: '#98a3c6',
  l: '#5cb84d',
  L: '#3a8a3c',
  d: '#353862',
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
  [104, 74, 0],
  [58, 13, 0],
  [92, 9, 0],
  [44, 5, 0],
  [80, 5, 0],
  [62, 12, 0],
  [66, 9, 0],
]
export const tallHats = [1, 3, 5, 6, 8, 9, 10, 11, 12, 13, 14]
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
type Land = { src: string; orilla?: string; caja?: number[] }
const land = parajes as unknown as Record<string, Land>
/** Terreno del paisaje bajo la sala. Ocupa 1620 × 1000 píxeles alrededor de la escena de 960 × 640. */
export const Ground = memo(function Ground({ sky, front = false }: { sky: number; front?: boolean }) {
  const { src, orilla, caja } = land[sky]
  if (front && !orilla) return null
  const [x, y, w, h] = front ? caja! : [-330, -120, 1620, 1000]
  return (
    <img
      alt=""
      aria-hidden="true"
      draggable="false"
      className={'ground' + (front ? ' front' : '')}
      src={front ? orilla : src}
      style={{ left: x / 9.6 + '%', top: y / 6.4 + '%', width: w / 9.6 + '%', height: h / 6.4 + '%' }}
    />
  )
})
// Luz de cada paisaje sobre la sala y sus personajes: ganancia por canal y color que se suma.
const light: [number, number, number, number, number, number][] = [
  [0.98, 1, 0.88, 0, 0.01, 0],
  [0.92, 0.98, 1.02, 0, 0.01, 0.03],
  [0.74, 0.88, 1.08, 0, 0.02, 0.06],
  [0.8, 0.8, 0.98, 0.03, 0.01, 0.06],
  [1.02, 0.92, 0.98, 0.03, 0, 0.03],
  [1.03, 0.92, 0.82, 0.02, 0, 0],
  [1.03, 0.97, 0.9, 0.01, 0, 0.01],
  [1.01, 1.01, 1, 0, 0, 0.01],
  [1.04, 0.86, 0.87, 0.04, 0, 0.01],
  [0.88, 0.97, 1.06, 0, 0.01, 0.03],
  [0.94, 0.88, 1.05, 0.02, 0, 0.04],
  [0.68, 0.84, 0.92, 0, 0.02, 0.05],
  [1.02, 0.97, 0.94, 0.01, 0, 0.01],
  [1.04, 0.9, 0.76, 0.03, 0, 0],
  [0.93, 0.9, 1.06, 0.02, 0, 0.04],
  [0.88, 0.8, 0.98, 0.03, 0, 0.04],
  [1.02, 0.97, 1.01, 0.01, 0, 0.02],
  [0.94, 0.92, 1.08, 0, 0, 0.02],
  [0.84, 1.03, 0.86, 0, 0.02, 0],
  [0.94, 0.96, 1.05, 0, 0, 0.01],
]
/** Se dibuja una sola vez en la página. La sala usa url(#luz-N) y el paisaje nocturno url(#noche). */
export const Lights = memo(function Lights() {
  const matrix = ([r, g, b, x, y, z]: number[]) =>
    `${r} 0 0 0 ${x} 0 ${g} 0 0 ${y} 0 0 ${b} 0 ${z} 0 0 0 1 0`
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      {light.map((l, i) => (
        <filter key={i} id={'luz-' + i} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feColorMatrix values={matrix(l)} />
        </filter>
      ))}
      <filter id="noche" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
        <feColorMatrix values=".31 .12 .03 0 0  .07 .36 .05 0 .01  .1 .22 .48 0 .05  0 0 0 1 0" />
      </filter>
    </svg>
  )
})
/** Paisaje, terreno, sala y orilla: las capas que comparten la oficina y las vistas previas. */
export function Place({ d, children }: { d: Design; children: ReactNode }) {
  // En el agua se flota y en la Luna se salta más alto.
  const habitat = d.photo ? '' : d.sky === 1 || d.sky === 2 ? ' sea' : d.sky === 19 ? ' moon' : ''
  // En los paisajes oscuros el equipo recibe algo más de luz para que se distinga.
  const dim = !d.photo && [2, 8, 10, 11, 14, 15].includes(d.sky) ? ' dim' : ''
  return (
    <>
      {!d.photo && <Ground sky={d.sky} />}
      <div className={'hall' + habitat + dim} style={d.photo ? undefined : { filter: 'url(#luz-' + d.sky + ')' }}>
        {children}
      </div>
      {!d.photo && <Ground sky={d.sky} front />}
    </>
  )
}
export function Scenery({
  sky,
  photo,
  night = false,
  style,
}: {
  sky: number
  photo?: string
  night?: boolean
  style?: CSSProperties
}) {
  return (
    <span className={'scenery' + (night ? ' moonlight' : '')} style={style} aria-hidden="true">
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
/** De la puerta al puesto en dos tramos paralelos al suelo, medidos también en tamaños del personaje. */
function fromDoor(a: Agent) {
  const width = artSize(62),
    height = (width * 1.5 * 56) / 52
  const at = (u: number, v: number) => ({ x: 43.77 + (u - v) * 2.0771, y: 23.09 + (u + v) * 1.5578 })
  const row = ((a.y - 23.09) / 1.5578 - (a.x - 43.77) / 2.0771) / 2
  const gap = (p: { x: number; y: number }) => [((p.x - a.x) / width) * 100 + '%', ((p.y - a.y) / height) * 100 + '%']
  const [x0, y0] = gap(at(8, 23)),
    [x1, y1] = gap(at(8, row))
  return { '--door-x': x0, '--door-y': y0, '--turn-x': x1, '--turn-y': y1 } as CSSProperties
}
export function stroll(d: Design, i: number, animate: boolean, editing = false, live: Live | null = null) {
  const { id } = d.agents[i]
  const crossing = live?.salen.some((s) => s.id === id) ? ' leaving' : live?.entran.includes(id) ? ' arriving' : ''
  if (crossing) return { className: ' moving' + crossing, style: fromDoor(d.agents[i]) }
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
  const live = useLive()
  const now = crewNow(live, d.agents, step).map((m) => m.state)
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
          const walk = stroll(d, i, animate, editing, live)
          const helpers = live?.sesiones.find((s) => s.id === a.id)?.ayudantes ?? []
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
              {helpers.slice(0, 3).map((h, n) => (
                <span key={h.id} className="helper">
                  <Sprite agent={{ ...a, ...nativeLook(d.sky, i + n + 6) }} />
                </span>
              ))}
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
        <Place d={d}>
          <Room d={d} crew={crew} />
        </Place>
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
