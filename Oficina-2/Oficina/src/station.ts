/**
 * station.ts - the office's room: a space station.
 *
 * Its pictures and every position on them come out of one 3D model
 * (scripts/station/station.js; `node scripts/station/build.mjs` draws it and
 * writes station.json). Nothing here is measured by hand: to move a console,
 * move it in the model and draw again. This file turns that layout into what
 * the office works with (src/rooms.ts, src/screens.ts, src/assets.ts).
 *
 * Positions are % of the picture; a character's position is where its sprite's
 * bottom centre goes. "Floor units" are the model's own: x runs down to the
 * right on screen, z down to the left.
 */

import layout from './station.json'

export interface Position { x: number; y: number }
type Facing = 'front-left' | 'front-right' | 'rear-left' | 'rear-right'
type SpotKind = 'desk' | 'standing' | 'water' | 'coffee' | 'filing' | 'printer'

/** The picture's width over its height */
export const STAGE_ASPECT = layout.stage.w / layout.stage.h
/** The width of a character's sprite, in % of the room */
export const CHARACTER_WIDTH = (layout.character.w / layout.stage.w) * 100

/** One 3D model, one scale: how much of the room's width a sprite covers, in %. */
export const widthOf = (sprite: { w: number }): number => (sprite.w / layout.stage.w) * 100

// ---------------------------------------------------------------------------
// Who is in front of whom
// ---------------------------------------------------------------------------

// Why 20: the pieces are numbered back to front, and between two of them there
// is room for the people standing there, ordered by how near they are
const LAYERS = 20
const { ox, oy, ax, b } = layout.floor
// Half a character's width on the floor's left-right axis
const REACH = layout.character.w / layout.stage.w * 100 / 2 / ax * 0.7

/** The stacking order (z-index) of a floor point: just in front of the nearest piece that is behind it. */
function depthOnFloor(x: number, z: number): number {
  let rank = 0
  for (const f of layout.furniture) {
    const [x0, z0, x1, z1] = f.hides
    const overlaps = x0 - z1 < x - z + REACH && x - z - REACH < x1 - z0
    if (overlaps && (x >= x1 || z >= z1)) rank = Math.max(rank, f.rank)
  }
  return rank * LAYERS + 1 + Math.min(LAYERS - 2, Math.max(0, Math.floor((x + z) / (layout.floor.w + layout.floor.d) * (LAYERS - 2))))
}

/** The stacking order of somebody standing or walking at a point of the picture. */
export function depthAt(p: Position): number {
  const across = (p.x - ox) / ax, along = (p.y - oy) / b
  return depthOnFloor((along + across) / 2, (along - across) / 2)
}

// ---------------------------------------------------------------------------
// What stands where
// ---------------------------------------------------------------------------

export const FURNITURE = layout.furniture.map(f => ({ id: f.id, sprite: f.sprite, x: f.x, y: f.y, zIndex: f.rank * LAYERS }))

export const SPOTS = layout.spots.map(s => ({
  id: s.id, type: s.type as SpotKind, x: s.x, y: s.y, spriteFacing: s.face as Facing, zIndex: depthOnFloor(s.floor[0], s.floor[1]),
}))

/** Which console each desk spot works at */
export const SPOT_DESK: Readonly<Record<string, string>> = Object.fromEntries(layout.spots.flatMap(s => s.desk ? [[s.id, s.desk]] : []))

export const WAYPOINTS = layout.waypoints

/** The airlock: where everybody comes in and goes out */
export const DOOR: Position = layout.door

export type Place = keyof typeof layout.visits
/** Where to stand to look at something, or to gather round it */
export const visit = (place: Place): Position => layout.visits[place]

/** Where the n-th one waits when there is no place left at all: a queue inside the airlock. */
export function queuePlace(n: number): Position {
  const q = layout.queue
  const p = q[n % q.length], again = Math.floor(n / q.length)
  return { x: p.x + again * 0.8, y: p.y + again * 0.6 }
}

// ---------------------------------------------------------------------------
// Fixed to the walls (drawn over in code: RoomLife, TaskBoard, IncidentLayer)
// ---------------------------------------------------------------------------

/** The overlay's coordinates: the picture's own art pixels */
export const ART = layout.stage
export const WALL = layout.wall
/** A console's and the printer's pictures, in art pixels */
export const SPRITES: Readonly<Record<string, { w: number; h: number; screens?: { x0: number; y0: number; x1: number; y1: number; h: number }[]; tray?: number[][] }>> = layout.sprites

/** An art-pixel point as % of the room */
export const onStage = ([x, y]: readonly number[]): Position => ({ x: x / ART.w * 100, y: y / ART.h * 100 })
