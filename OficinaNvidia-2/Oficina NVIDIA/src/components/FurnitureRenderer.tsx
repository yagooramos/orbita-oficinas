/** FurnitureRenderer - the room's furniture sprites and clickable hotspots, with their hover names. */
import React from 'react'
import ResilientImg from './ResilientImg'
import { FurnitureItem } from '../rooms'
import { useT } from '../i18n'
import { furnitureLabel } from '../roomText'
import { ASSETS } from '../assets'
import { seasonalUrl, useSeasonArt } from '../season'
import DeskScreens from './DeskScreens'
import { SPRITES } from '../station'
import { DESK_GEOMETRY, type DeskScreen } from '../screens'

interface FurnitureRendererProps {
  items: FurnitureItem[]
  onItemClick?: (itemId: string) => void
  /** A page the printer is printing (roomLife.ts printJob): a green one or a red one, keyed by when */
  printJob?: { ok: boolean; at: number } | null
  /** What each desk's two monitors show, by furniture id (screens.ts deskScreens) */
  screens?: Record<string, DeskScreen>
}

function resolveSpriteUrl(sprite: string): string | null {
  // Legacy sprite-sheet format "sheet-name:frame" — no image available
  if (!ASSETS[sprite] && sprite.includes(':')) return null
  // Why seasonalUrl: a desk or plant shows its seasonal copy (tinsel and a
  // Christmas tree in December, a pumpkin at Halloween; src/season.ts) once
  // that file exists, else the normal sprite
  return seasonalUrl(ASSETS[sprite] ? ASSETS[sprite].path : sprite)
}

/** The station's pieces scale with the room; the closed rooms' furniture has a fixed height. */
function spriteSize(sprite: string): { box?: string; img: React.CSSProperties } {
  const asset = ASSETS[sprite]
  if (asset?.roomWidth) return { box: `${asset.roomWidth}%`, img: { width: '100%', height: 'auto' } }
  return { img: { width: 'auto', height: asset?.height ?? 64 } }
}

// Why: still pictures instead of motion when the viewer asks for less
const MOVE = !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/** Wisps of steam curling up from a coffee machine that is on (over the sprite's own painted steam). */
function CoffeeSteam() {
  if (!MOVE) return null
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" style={{ position: 'absolute', left: '5%', bottom: '78%', width: '55%', height: '70%', pointerEvents: 'none', overflow: 'visible' }}>
      {[[30, '2.6s', '0s'], [55, '3.1s', '0.9s'], [75, '2.8s', '1.7s']].map(([x, dur, begin]) => (
        <path key={x as number} d={`M ${x} 100 q -10 -20 0 -40 q 10 -20 0 -40`} fill="none" stroke="#f1f5f9" strokeWidth={5} strokeLinecap="round" opacity={0}>
          <animate attributeName="opacity" values="0;0.7;0" dur={dur as string} begin={begin as string} repeatCount="indefinite" />
          <animateTransform attributeName="transform" type="translate" values="0 10;0 -20" dur={dur as string} begin={begin as string} repeatCount="indefinite" />
        </path>
      ))}
    </svg>
  )
}

/**
 * A page sliding out into the printer's tray when a build, test run or deploy
 * finishes, its top stripe green or red. Mounted afresh per job (keyed), so
 * its animation starts as it appears.
 */
function PrintedPage({ ok }: { ok: boolean }) {
  // The tray, as % of the sprite: back left, back right, front right, front left
  const [bl, br, fr, fl] = SPRITES['printer-working'].tray!
  const toFront = (back: number[], front: number[], k: number) => [back[0] + (front[0] - back[0]) * k, back[1] + (front[1] - back[1]) * k]
  const points = (...ps: number[][]) => ps.map(p => p.join(',')).join(' ')
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 2 }}>
      <g opacity={MOVE ? 0 : 1}>
        {MOVE && <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.8;1" dur="5s" fill="freeze" />}
        {MOVE && <animateTransform attributeName="transform" type="translate" values="14 -8;0 0;0 0" keyTimes="0;0.35;1" dur="5s" fill="freeze" />}
        <polygon points={points(bl, br, fr, fl)} fill="#f8fafc" />
        <polygon points={points(bl, br, toFront(br, fr, 0.35), toFront(bl, fl, 0.35))} fill={ok ? '#22c55e' : '#ef4444'} />
      </g>
    </svg>
  )
}

// Items that the boss can interact with
const CLICKABLE_TYPES = new Set([
  'coffee-machine', 'filing-cabinet', 'printer',
  'plant',
  'hotspot',
])

const FurnitureRenderer: React.FC<FurnitureRendererProps> = ({ items, onItemClick, screens, printJob }) => {
  useSeasonArt() // Why: memoised; re-render when a seasonal desk or plant file turns out to exist
  const tr = useT()
  return (
    <>
      {items.map(item => {
        const clickable = CLICKABLE_TYPES.has(item.type) || item.interactive
        // Why the check: an item without a label in the room data shows none
        const label = item.label ? furnitureLabel(item.id, item.label) : undefined

        // Hotspots — invisible clickable zones over background art
        if (item.type === 'hotspot') {
          return (
            <div
              key={item.id}
              className="furniture-item interactive clickable-furniture hotspot"
              style={{
                position: 'absolute',
                left: `${item.x}%`,
                top: `${item.y}%`,
                transform: 'translate(-50%, -50%)',
                width: '6%',
                height: '8%',
                zIndex: 10,
                pointerEvents: 'auto',
                cursor: 'pointer',
              }}
              title={label}
              onClick={onItemClick ? () => onItemClick(item.id) : undefined}
            />
          )
        }

        const url = resolveSpriteUrl(item.sprite)
        if (!url) return null // skip items with no available sprite

        const size = spriteSize(item.sprite)
        // A console's screens are drawn over it in code (DeskScreens)
        const desk = DESK_GEOMETRY[item.sprite]
        const deskScreen: DeskScreen | undefined = desk ? screens?.[item.id] ?? ['off', 'off'] : undefined

        return (
          <div
            key={item.id}
            className={`furniture-item${clickable ? ' interactive clickable-furniture' : ''}`}
            style={{
              position: 'absolute',
              left: `${item.x}%`,
              top: `${item.y}%`,
              width: size.box,
              transform: 'translate(-50%, -100%)',
              zIndex: item.zIndex ?? Math.round(item.y),
              pointerEvents: clickable ? 'auto' : 'none',
              cursor: clickable ? 'pointer' : 'default',
            }}
            title={label || (clickable ? tr('ui.rooms.furniture.clickToInteract') : undefined)}
            onClick={clickable && onItemClick ? () => onItemClick(item.id) : undefined}
          >
            {desk && deskScreen && <DeskScreens geometry={desk} screens={deskScreen} layer="back" />}
            <ResilientImg
              src={url}
              alt={label || item.type}
              style={{
                ...size.img,
                imageRendering: 'pixelated',
                display: 'block',
                // Why positioned: so a rear desk's glow (z 0) sits behind it and the screens (z 2) on it
                position: desk ? 'relative' : undefined,
                zIndex: desk ? 1 : undefined,
              }}
              draggable={false}
            />
            {desk && deskScreen && <DeskScreens geometry={desk} screens={deskScreen} layer="front" />}
            {item.sprite === 'coffee-on' && <CoffeeSteam />}
            {item.type === 'printer' && item.sprite !== 'printer-broken' && printJob && <PrintedPage key={printJob.at} ok={printJob.ok} />}
          </div>
        )
      })}
    </>
  )
}

// Why: items only change when a furniture state flips, not on every walking frame
export default React.memo(FurnitureRenderer)
