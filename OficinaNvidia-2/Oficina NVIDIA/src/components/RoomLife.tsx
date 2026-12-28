/**
 * RoomLife - the room's wall props, animated in code over the room art.
 *
 * One SVG laid over the room in the art's own pixels, so everything lines up
 * with the picture at any size:
 *   - the status screen: a dashboard, a deploy shipping, then SHIPPED or
 *     ROLLBACK (roomLife.ts tvMode), and the alarm while prod is down
 *   - bits of light running along the board's copper lines
 *   - the fan, its blades turning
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
// Where things are on the board (src/station.json, from its 3D model)
// ---------------------------------------------------------------------------

/** A slanted rectangle: corner, along-the-top and down-the-side vectors */
interface Pane { x: number; y: number; ux: number; uy: number; vy: number }
const pane = ([tl, tr, bl]: readonly number[][]): Pane => ({ x: tl[0], y: tl[1], ux: tr[0] - tl[0], uy: tr[1] - tl[1], vy: bl[1] - tl[1] })

const TV = pane(WALL.tv)
const [WATER_TOP, WATER_LOW] = WALL.water // the water cooler's bottle, top and bottom
const box = ([top, low]: readonly number[][], w: number) => ({ x: top[0] - w / 2, y: top[1], w, h: low[1] - top[1] })
const BELL = { ...box(WALL.bell, 20), pivotX: 50, pivotY: 6 }
const EXTINGUISHER = { ...box(WALL.extinguisher, 15), pivotX: 50, pivotY: 8 }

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
// The board at work
// ---------------------------------------------------------------------------

const BITS = ['#d8ffc0', '#fff2a8', '#b8f4ff']

/** A bit of light along each copper line, one now and then */
function Bits() {
  if (!MOVE) return null
  return (
    <g>
      {WALL.traces.map((line, i) => {
        const dur = 5 + (i * 7) % 9
        return (
          <circle key={i} r={1.7} fill={BITS[i % BITS.length]} opacity={0}>
            <animateMotion path={`M ${line.map(p => p.join(' ')).join(' L ')}`} keyPoints="0;1;1" keyTimes="0;0.3;1" calcMode="linear" dur={`${dur}s`} begin={`${-(i * 1.7) % dur}s`} repeatCount="indefinite" />
            <animate attributeName="opacity" values="0;0.95;0.95;0;0" keyTimes="0;0.04;0.26;0.3;1" dur={`${dur}s`} begin={`${-(i * 1.7) % dur}s`} repeatCount="indefinite" />
          </circle>
        )
      })}
    </g>
  )
}

/** The fan, drawn over the still one of the picture: a unit circle laid on its plane */
function Fan() {
  if (!MOVE) return null
  const [mid, side, top] = WALL.fan
  return (
    <g transform={`matrix(${side[0] - mid[0]} ${side[1] - mid[1]} ${top[0] - mid[0]} ${top[1] - mid[1]} ${mid[0]} ${mid[1]})`}>
      <circle r={0.93} fill="#0a1410" />
      <g>
        <animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="1.6s" repeatCount="indefinite" />
        {Array.from({ length: 7 }, (_, i) => <path key={i} d="M 0.18 -0.1 Q 0.6 -0.3 0.9 -0.06 Q 0.6 0.02 0.2 0.12 Z" fill="#3b5a4c" transform={`rotate(${i * 360 / 7})`} />)}
      </g>
      <circle r={0.25} fill="#76ff5c" />
      <circle r={0.12} fill="#d8ffc0" />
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
        <Bits />
        <Fan />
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
