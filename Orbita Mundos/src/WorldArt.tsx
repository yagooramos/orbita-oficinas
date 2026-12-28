import { memo, type CSSProperties } from 'react'
import { rooms, consoles } from './art.ts'
import { avatars, skin, worldInfo, activity, type Agent, type Design } from './model.ts'
import { seating } from './seating.ts'
import { scene, base, desk, friend } from './pixel-assets'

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
export function Sprite({ agent }: { agent: Agent }) {
  const meta = avatars[agent.avatar],
    id = meta.sprite
  const right = agent.face === 'front-right'
  return (
    <span aria-hidden="true" className={'sprite acc-' + agent.accessory}>
      <span
        className="sprite-ink"
        style={{ filter: agent.tone ? 'hue-rotate(' + agent.tone + 'deg)' : undefined }}
      >
        {id != null ? (
          <img
            alt=""
            className="atlas-friend"
            src={friend[id]}
            draggable="false"
            style={{ scale: right ? '-1 1' : undefined }}
          />
        ) : (
          <img alt="" draggable="false" src={right ? meta.right : meta.left} />
        )}
      </span>
      {agent.accessory > 0 && (
        <svg
          className="hat"
          aria-hidden="true"
          viewBox={'0 0 ' + badges[agent.accessory][0].length + ' ' + badges[agent.accessory].length}
          shapeRendering="crispEdges"
        >
          {badges[agent.accessory].map((row, y) =>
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
}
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
export function Island({ d }: { d: Design }) {
  const sid = skin(d)
  const old = sid === 16 ? 'claude' : 'nvidia'
  const filter =
    'hue-rotate(' + d.hue + 'deg)' + (d.night && d.base < 14 ? ' brightness(.73) saturate(.88)' : '')
  return (
    <span className="island" aria-hidden="true" style={{ filter }}>
      {d.base >= 14 ? (
        <img className={'base ' + old} src={rooms[old][d.night ? 'night' : 'day']} alt="" draggable="false" />
      ) : (
        <span
          className="tile"
          style={{
            backgroundImage: 'url("' + base[sid >= 18 ? sid - 2 : sid] + '")',
            backgroundSize: '100% 100%',
          }}
        />
      )}
    </span>
  )
}
function Workstation({ id }: { id: number }) {
  return id < 16 || id >= 18 ? (
    <img className="tabletop" alt="" draggable="false" src={desk[id >= 18 ? id - 2 : id]} />
  ) : (
    <img src={consoles[id === 16 ? 'claude' : 'nvidia']} className="legacy-desk" alt="" />
  )
}
type CrewProps = {
  d: Design
  step?: number
  names?: boolean
  lit?: string
  pick?: (id: string) => void
  editing?: boolean
}
export function Workers({ d, step = 0, names, lit, pick, editing }: CrewProps) {
  const sid = skin(d)
  const places = seating(d)
  return (
    <>
      {places.map(({ x, y, width, walk }, i) => {
        const a = d.agents[i],
          { state, task } = activity(i, step)
        const labelBeside = places.length <= 6 && places.some(p => p.y < y - 6 && Math.abs(p.x - x) < width)
        const free = state === 'idle'
        const walking = free && d.rest !== 1 && !editing
        const style = {
          left: x + '%',
          top: y + '%',
          width: width + '%',
          zIndex: Math.round(y * 10),
          '--walk': (walk / width / (d.base >= 14 ? 0.85 : 0.8)) * 100 + '%',
          '--glint': worldInfo[d.sky][3],
          '--delay': (i % 4) * -0.45 + 's',
        } as CSSProperties
        return (
          <span
            key={a.id}
            className={
              'work ' +
              state +
              (labelBeside ? ' side-tag' : '') +
              (a.id === lit ? ' highlight' : '') +
              (d.base >= 14 ? ' old' : sid >= 18 ? ' low' : '') +
              (d.animate && pick ? ' moving' : '') +
              (walking ? (d.rest === 0 ? ' roam' : ' tour') : '')
            }
            style={style}
          >
            <span className="desk-shadow" />
            <span className="walker">
              <span className="body-motion">
                <Sprite agent={a} />
              </span>
              {free && <span className="doze" aria-hidden="true" />}
              {pick && (
                <button
                  className="character-hit"
                  title={a.name + ' · ' + task}
                  aria-label={a.name + ' · ' + task}
                  onClick={() => pick(a.id)}
                >
                  {(names || a.id === lit) && (
                    <span className="tag">
                      <i />
                      <span>{a.name}</span>
                    </span>
                  )}
                </button>
              )}
            </span>
            <Workstation id={sid} />
            {pick && (
              <button
                className="desk-hit"
                aria-label={'Puesto de ' + a.name}
                tabIndex={-1}
                onClick={() => pick(a.id)}
              />
            )}
          </span>
        )
      })}
    </>
  )
}
export function View({ d, crew = false }: { d: Design; crew?: boolean }) {
  return (
    <span className="world-view" aria-hidden="true">
      <Scenery sky={d.sky} photo={d.photo} night={d.night} />
      <span className={'model-view' + (d.base >= 14 ? ' old' : '')}>
        <Island d={d} />
        {crew && <Workers d={d} />}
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
  const mode = climate || worldInfo[sky][2]
  return (
    <div className="atmosphere" aria-hidden="true" style={{ '--spark': worldInfo[sky][3] } as CSSProperties}>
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
