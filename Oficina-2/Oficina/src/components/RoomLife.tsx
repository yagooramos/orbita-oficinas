/**
 * RoomLife - the room's wall props, animated in code over the room art.
 *
 * One SVG laid over the room in the art's own pixels, so everything lines up
 * with the picture at any size:
 *   - the status screen: a dashboard, a deploy shipping, then SHIPPED or
 *     ROLLBACK (roomLife.ts tvMode), and the alarm while prod is down
 *   - space through the windows: twinkling and shooting stars, a passing ship
 *   - the water cooler: bubbles while someone is at it or waiting
 *   - the bell: rings (swings, with sound waves) when the boss shouts Claude a
 *     prompt or rings it himself
 *   - the fire extinguisher: rattles and glows red while prod is down
 * The bell and the extinguisher are the room art's own pixels, copied out
 * (both day and night layers, blended as the room is) so they can move.
 */

import React, { useEffect, useRef, useState } from 'react'
import '../styles/room-life.css'
import type { TvMode } from '../roomLife'
import { ART, WALL } from '../station'
import { useT } from '../i18n'

// Why: still pictures instead of motion when the viewer asks for less
const MOVE = !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/** The room art's size in pixels: the overlay's coordinate space. */
const { w: ROOM_W, h: ROOM_H } = ART

// ---------------------------------------------------------------------------
// Where things are on the station's walls (src/station.json, from its 3D model)
// ---------------------------------------------------------------------------

/** A slanted rectangle: corner, along-the-top and down-the-side vectors */
interface Pane { x: number; y: number; ux: number; uy: number; vy: number }
const pane = ([tl, tr, bl]: readonly number[][]): Pane => ({ x: tl[0], y: tl[1], ux: tr[0] - tl[0], uy: tr[1] - tl[1], vy: bl[1] - tl[1] })

const TV = pane(WALL.tv)
const GLASS = WALL.windows.map(pane) // the long window with the planet, and the one in the back wall
const [WATER_TOP, WATER_LOW] = WALL.water // the water cooler's bottle, top and bottom
const box = ([top, low]: readonly number[][], w: number) => ({ x: top[0] - w / 2, y: top[1], w, h: low[1] - top[1] })
const BELL = { ...box(WALL.bell, 20), pivotX: 50, pivotY: 6 }
const EXTINGUISHER = { ...box(WALL.extinguisher, 15), pivotX: 50, pivotY: 8 }

/** A point on window `g` at (u, v), each 0..1 across and down it. */
function onGlass(g: Pane, u: number, v: number): [number, number] {
  return [g.x + u * g.ux, g.y + u * g.uy + v * g.vy]
}

/** The glass between the window's bars, one shape per pane */
function glassPath(g: Pane, panes: number): string {
  const bar = 1.8 / g.ux
  return Array.from({ length: panes }, (_, i) => {
    const [a, b] = [i / panes + bar, (i + 1) / panes - bar]
    return `M ${[onGlass(g, a, 0.03), onGlass(g, b, 0.03), onGlass(g, b, 0.98), onGlass(g, a, 0.98)].map(p => p.join(' ')).join(' L ')} Z`
  }).join(' ')
}

// A fixed scatter of twinkling stars: [window, u, v, seconds per twinkle, size]
// Why fixed (not random per render): the sky must not reshuffle on every re-render
const STARS: Array<[number, number, number, number, number]> = Array.from({ length: 34 }, (_, i) => {
  const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1
  return [i % 4 === 0 ? 1 : 0, r(1), 0.05 + r(2) * 0.9, 3 + r(3) * 6, i % 5 === 0 ? 2 : 1]
})

// ---------------------------------------------------------------------------
// The deploy TV
// ---------------------------------------------------------------------------

function TvScreen({ mode }: { mode: TvMode | 'incident' }) {
  const tr = useT()
  const label = (text: string, colour: string) => (
    // Why textLength: at 12 px monospace "DEPLOYING" ran 9 px past the screen's edge;
    // squeezed to 52 it ends at 96, inside the screen clip
    <text x={44} y={52} fontFamily="monospace" fontWeight="bold" fontSize={12} fill={colour} textLength={Math.min(52, text.length * 7.2)} lengthAdjust="spacingAndGlyphs">{text}</text>
  )
  return (
    <g transform={`matrix(${TV.ux / 100} ${TV.uy / 100} 0 ${TV.vy / 100} ${TV.x} ${TV.y})`}>
      {/* Why: the dashboard's chart is drawn 150 wide and scrolls sideways; without
          this it ran past the screen onto the TV's frame and the wall */}
      <clipPath id="room-life-tv-screen"><rect width={100} height={100} /></clipPath>
      <g clipPath="url(#room-life-tv-screen)">
      {mode === 'dashboard' && (
        <>
          <rect width={100} height={100} fill="#0b1220" />
          <rect width={100} height={14} fill="#1e293b" />
          <circle cx={7} cy={7} r={3} fill="#22c55e">
            {MOVE && <animate attributeName="opacity" values="1;0.3;1" dur="2s" repeatCount="indefinite" />}
          </circle>
          <rect x={14} y={5} width={30} height={4} fill="#94a3b8" />
          <g>
            {MOVE && <animateTransform attributeName="transform" type="translate" from="0 0" to="-50 0" dur="5s" repeatCount="indefinite" />}
            <polyline points="0,60 10,52 20,58 30,40 40,48 50,60 60,52 70,58 80,40 90,48 100,60 110,52 120,58 130,40 140,48 150,60" fill="none" stroke="#22c55e" strokeWidth={3} />
          </g>
          {[8, 40, 72].map(x => <rect key={x} x={x} y={80} width={22} height={8} rx={4} fill="#166534" />)}
        </>
      )}
      {mode === 'deploying' && (
        <>
          <rect width={100} height={100} fill="#0b1220" />
          <circle cx={22} cy={46} r={12} fill="none" stroke="#1e293b" strokeWidth={5} />
          <circle cx={22} cy={46} r={12} fill="none" stroke="#38bdf8" strokeWidth={5} strokeDasharray="20 56">
            {MOVE && <animateTransform attributeName="transform" type="rotate" from="0 22 46" to="360 22 46" dur="1s" repeatCount="indefinite" />}
          </circle>
          {label(tr('ui.rooms.tv.deploying'), '#e2e8f0')}
          <rect x={44} y={66} width={50} height={6} fill="#1e293b" />
          <rect x={44} y={66} width={50} height={6} fill="#38bdf8">
            {MOVE && <animate attributeName="width" values="0;50" dur="6s" repeatCount="indefinite" />}
          </rect>
        </>
      )}
      {mode === 'shipped' && (
        <>
          <rect width={100} height={100} fill="#052e16" />
          <polyline points="10,46 20,58 36,30" fill="none" stroke="#22c55e" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
          {label(tr('ui.rooms.tv.shipped'), '#bbf7d0')}
        </>
      )}
      {mode === 'incident' && (
        <>
          <rect width={100} height={100} fill="#450a0a">
            {MOVE && <animate attributeName="fill" values="#450a0a;#991b1b" dur="1.2s" calcMode="discrete" repeatCount="indefinite" />}
          </rect>
          <path d="M 23 24 L 38 60 L 8 60 Z" fill="none" stroke="#ff4d4d" strokeWidth={5} strokeLinejoin="round" />
          {label(tr('ui.incident.rollback'), '#fecaca')}
          <polyline points="6,80 30,80 38,70 46,90 54,80 94,80" fill="none" stroke="#ff4d4d" strokeWidth={3} />
        </>
      )}
      {mode === 'failed' && (
        <>
          {/* Why 1 s: one flash a second, far under the 3-a-second photosensitivity limit */}
          <rect width={100} height={100} fill="#450a0a">
            {MOVE && <animate attributeName="fill" values="#450a0a;#7f1d1d" dur="1s" calcMode="discrete" repeatCount="indefinite" />}
          </rect>
          <path d="M 12 32 L 34 58 M 34 32 L 12 58" stroke="#ef4444" strokeWidth={7} strokeLinecap="round" />
          {label(tr('ui.rooms.tv.rollback'), '#fecaca')}
        </>
      )}
      </g>
    </g>
  )
}

// ---------------------------------------------------------------------------
// Space through the windows
// ---------------------------------------------------------------------------

function Space() {
  if (!MOVE) return null // the picture has stars of its own
  const [long, back] = GLASS
  return (
    // Why a clip per pane: a passing ship goes behind the window's bars, not over them
    <g clipPath="url(#room-life-glass)">
      <clipPath id="room-life-glass">{GLASS.map((g, i) => <path key={i} d={glassPath(g, WALL.panes[i])} />)}</clipPath>
      {STARS.map(([w, u, v, dur, size], i) => {
        const [x, y] = onGlass(GLASS[w], u, v)
        return (
          <rect key={i} x={Math.round(x)} y={Math.round(y)} width={size} height={size} fill="#fff" opacity={0}>
            <animate attributeName="opacity" values="0;0;0.9;0" keyTimes="0;0.4;0.7;1" dur={`${dur}s`} begin={`${-i}s`} repeatCount="indefinite" />
          </rect>
        )
      })}
      {/* A supply ship on its round */}
      <g>
        <animateMotion path={`M ${onGlass(long, -0.05, 0.82).join(' ')} L ${onGlass(long, 1.05, 0.7).join(' ')}`} dur="48s" repeatCount="indefinite" />
        <path d="M -5 1 L 4 -4 L 6 -3 L 2 1 L -4 4 Z" fill="#d8deee" />
        <path d="M 4 -4 L 6 -3 L 7 -5 Z" fill="#d97757" />
        <rect x={-8} y={3} width={4} height={1} fill="#ffb03c"><animate attributeName="opacity" values="1;0.3;1" dur="0.4s" repeatCount="indefinite" /></rect>
      </g>
      {/* A shooting star every now and then */}
      {([[long, 0.3, 17], [back, 0.2, 29]] as const).map(([g, u, dur], i) => {
        const [x, y] = onGlass(g, u, 0.05), [x2, y2] = onGlass(g, u + 0.35, 0.6)
        return (
          <line key={i} x1={0} y1={0} x2={(x - x2) / 6} y2={(y - y2) / 6} stroke="#fff" strokeWidth={1} opacity={0}>
            <animateMotion path={`M ${x} ${y} L ${x2} ${y2} L ${x2} ${y2}`} keyPoints="0;1;1" keyTimes="0;0.05;1" calcMode="linear" dur={`${dur}s`} repeatCount="indefinite" />
            <animate attributeName="opacity" values="0;1;0;0" keyTimes="0;0.02;0.05;1" dur={`${dur}s`} repeatCount="indefinite" />
          </line>
        )
      })}
    </g>
  )
}

// ---------------------------------------------------------------------------
// Pieces of the art copied out so they can move
// ---------------------------------------------------------------------------

interface CropProps {
  box: { x: number; y: number; w: number; h: number; pivotX: number; pivotY: number }
  day: string
  night: string
  nightLevel: number
  className: string
  clipPath?: string
}

/** The room art inside `box` (day and night layers blended as the room is), as its own element. */
function Crop({ box, day, night, nightLevel, className, clipPath }: CropProps) {
  // Why these percentages: background-position p% puts p% of the image at p% of the box,
  // so the box's own corner lands on its spot in the room art
  const layer = (url: string, opacity: number) => (
    <div style={{
      backgroundImage: `url(${url})`,
      backgroundSize: `${(ROOM_W / box.w) * 100}% ${(ROOM_H / box.h) * 100}%`,
      backgroundPosition: `${(box.x / (ROOM_W - box.w)) * 100}% ${(box.y / (ROOM_H - box.h)) * 100}%`,
      opacity,
    }} />
  )
  return (
    <div
      className={`room-crop ${className}`}
      style={{
        left: `${(box.x / ROOM_W) * 100}%`, top: `${(box.y / ROOM_H) * 100}%`,
        width: `${(box.w / ROOM_W) * 100}%`, height: `${(box.h / ROOM_H) * 100}%`,
        transformOrigin: `${box.pivotX}% ${box.pivotY}%`,
        clipPath,
      }}
    >
      {layer(day, 1)}
      {nightLevel > 0 && layer(night, nightLevel)}
    </div>
  )
}

// Why this outline: the bell's own shape (narrow crown, flared mouth), so the
// wall around it does not swing with it
const BELL_SHAPE = 'polygon(36% 0, 64% 0, 100% 88%, 100% 100%, 0 100%, 0 88%)'

interface Props {
  tv: TvMode
  /** 0 = day, 1 = night: how much of the night art shows */
  night: number
  incident: boolean
  waterBusy: boolean
  /** Changes each time the bell should ring */
  bellKey: number
  dayImage: string
  nightImage: string
}

const RoomLife: React.FC<Props> = ({ tv, night, incident, waterBusy, bellKey, dayImage, nightImage }) => {
  const [ringing, setRinging] = useState(0)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return } // Why: no ring on page load
    setRinging(bellKey)
    const t = setTimeout(() => setRinging(0), 2400)
    return () => clearTimeout(t)
  }, [bellKey])

  return (
    <>
      <svg
        className="room-life"
        viewBox={`0 0 ${ROOM_W} ${ROOM_H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 2 }}
      >
        <Space />
        <TvScreen mode={incident ? 'incident' : tv} />
        {waterBusy && MOVE && [-3, 0, 3].map((dx, i) => (
          <circle key={dx} cx={WATER_LOW[0] + dx} cy={WATER_LOW[1]} r={1.1} fill="none" stroke="#f0f9ff" strokeWidth={0.7} opacity={0}>
            <animate attributeName="cy" values={`${WATER_LOW[1]};${WATER_TOP[1] + 2}`} dur={`${1.6 + i * 0.3}s`} begin={`${i * 0.5}s`} repeatCount="indefinite" />
            <animate attributeName="opacity" values="0;0.9;0" dur={`${1.6 + i * 0.3}s`} begin={`${i * 0.5}s`} repeatCount="indefinite" />
          </circle>
        ))}
      </svg>
      {ringing > 0 && MOVE && (
        // Why its own svg, keyed by the ring: SMIL time starts when its svg is created,
        // so a fresh one makes the waves start now, not at page load
        <svg key={`waves-${ringing}`} viewBox={`0 0 ${ROOM_W} ${ROOM_H}`} preserveAspectRatio="none" aria-hidden="true"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 2 }}>
          {[0, 0.35].map(begin => (
            <path key={begin} d={`M ${BELL.x + BELL.w + 2} ${BELL.y + 4} q 4 6 0 12`} fill="none" stroke="#fde68a" strokeWidth={1.2} strokeLinecap="round" opacity={0}>
              <animate attributeName="opacity" values="0;1;0" dur="0.7s" begin={`${begin}s`} repeatCount="3" />
              <animateTransform attributeName="transform" type="translate" values="0 0;4 0" dur="0.7s" begin={`${begin}s`} repeatCount="3" />
            </path>
          ))}
        </svg>
      )}
      {ringing > 0 && (
        <Crop key={`bell-${ringing}`} box={BELL} day={dayImage} night={nightImage} nightLevel={night} className="bell-ring" clipPath={BELL_SHAPE} />
      )}
      {incident && (
        <Crop box={EXTINGUISHER} day={dayImage} night={nightImage} nightLevel={night} className="extinguisher-alarm" clipPath="inset(0 round 30%)" />
      )}
    </>
  )
}

export default React.memo(RoomLife)
