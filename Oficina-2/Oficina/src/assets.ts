// ===== ASSET MANIFEST =====
// Maps logical asset names to actual file paths and the size they are drawn at.

import { SPRITES, widthOf } from './station'

export interface SpriteAsset {
  path: string
  width: number     // px, on a room 756 px wide
  height: number
  /** The width in % of the room: what is drawn from the station's model keeps its scale at any size */
  roomWidth?: number
  category: 'furniture' | 'appliance' | 'effect' | 'room'
}

const ROOM_PX = 756

/** The station's furniture (scripts/station), by the name src/station.json gives each picture */
const STATION = Object.fromEntries(Object.entries(SPRITES).map(([name, s]): [string, SpriteAsset] => {
  const roomWidth = widthOf(s), width = (roomWidth / 100) * ROOM_PX
  return [name, { path: `/sprites/station/${name}.png`, width, height: (width * s.h) / s.w, roomWidth, category: 'furniture' }]
}))

export const ASSETS: Record<string, SpriteAsset> = {
  ...STATION,

  // === THE CLOSED ROOMS' FURNITURE (src/rooms.ts) ===
  // Not in public/: these rooms are closed until they are drawn for the station.
  'meeting-table':             { path: '/sprites/rooms/meeting-table.webp', width: 234, height: 160, category: 'furniture' },
  'meeting-chair-front-right': { path: '/sprites/rooms/meeting-chair-front-right.webp', width: 34, height: 52, category: 'furniture' },
  'meeting-chair-rear-left':   { path: '/sprites/rooms/meeting-chair-rear-left.webp', width: 36, height: 47, category: 'furniture' },
  'whiteboard-mobile':         { path: '/sprites/rooms/whiteboard-mobile.webp', width: 62, height: 90, category: 'furniture' },
  'server-rack-1':             { path: '/sprites/rooms/server-rack-1.webp', width: 66, height: 125, category: 'furniture' },
  'server-rack-2':             { path: '/sprites/rooms/server-rack-2.webp', width: 67, height: 125, category: 'furniture' },
  'server-rack-3':             { path: '/sprites/rooms/server-rack-3.webp', width: 68, height: 125, category: 'furniture' },
  'network-cabinet':           { path: '/sprites/rooms/network-cabinet.webp', width: 68, height: 100, category: 'furniture' },
  'crash-cart':                { path: '/sprites/rooms/crash-cart.webp', width: 55, height: 80, category: 'furniture' },
  'kitchen-counter':           { path: '/sprites/rooms/kitchen-counter.webp', width: 132, height: 81, category: 'furniture' },
  'fridge':                    { path: '/sprites/rooms/fridge.webp', width: 44, height: 82, category: 'appliance' },
  'vending-machine':           { path: '/sprites/rooms/vending-machine.webp', width: 56, height: 84, category: 'appliance' },
  'water-cooler':              { path: '/sprites/rooms/water-cooler.webp', width: 24, height: 62, category: 'appliance' },
  'cafe-table':                { path: '/sprites/rooms/cafe-table.webp', width: 64, height: 58, category: 'furniture' },
  'cafe-chair-front-left':     { path: '/sprites/rooms/cafe-chair-front-left.webp', width: 36, height: 53, category: 'furniture' },
  'cafe-chair-front-right':    { path: '/sprites/rooms/cafe-chair-front-right.webp', width: 36, height: 53, category: 'furniture' },
  'cafe-chair-rear-left':      { path: '/sprites/rooms/cafe-chair-rear-left.webp', width: 34, height: 47, category: 'furniture' },
  'cafe-chair-rear-right':     { path: '/sprites/rooms/cafe-chair-rear-right.webp', width: 34, height: 47, category: 'furniture' },

  // === EFFECTS (small overlays — keep compact) ===
  'fx-build-failed':   { path: '/sprites/effects/build-failed.png', width: 24, height: 24, category: 'effect' },
  'fx-fire':           { path: '/sprites/effects/fire.png', width: 24, height: 24, category: 'effect' },
  'fx-pr-merge':       { path: '/sprites/effects/github-pr-merge.png', width: 24, height: 24, category: 'effect' },
  'fx-need-coffee':    { path: '/sprites/effects/need-coffee.png', width: 24, height: 24, category: 'effect' },
  'fx-rocket':         { path: '/sprites/effects/rocket.png', width: 24, height: 24, category: 'effect' },
  'fx-sleeping':       { path: '/sprites/effects/sleeping.png', width: 24, height: 24, category: 'effect' },
  'fx-star':           { path: '/sprites/effects/star.png', width: 24, height: 24, category: 'effect' },
  'fx-thumb-up':       { path: '/sprites/effects/thumb-up.png', width: 24, height: 24, category: 'effect' },
  'fx-typing':         { path: '/sprites/effects/typing.png', width: 24, height: 24, category: 'effect' },

  // === ROOMS ===
  'room-office-day':   { path: '/rooms/office-day.png', width: 800, height: 600, category: 'room' },
  'room-office-night': { path: '/rooms/office-night.png', width: 800, height: 600, category: 'room' },
}

// Helper: get asset by key, returns path or fallback
export function getAssetPath(key: string): string | null {
  return ASSETS[key]?.path ?? null
}

// Helper: get all assets by category
export function getAssetsByCategory(category: SpriteAsset['category']): Record<string, SpriteAsset> {
  return Object.fromEntries(
    Object.entries(ASSETS).filter(([, a]) => a.category === category)
  )
}

// Helper: check if an asset exists in the manifest
export function hasAsset(key: string): boolean {
  return key in ASSETS
}
