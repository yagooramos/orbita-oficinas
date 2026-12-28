/**
 * The motherboard (src/station.ts, drawn and laid out by scripts/station):
 * enough places to work, walks that go round people and furniture, and who is
 * drawn in front of whom.
 */

import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { findWaypointPath } from '../src/agentManager'
import { ASSETS } from '../src/assets'
import { charOf } from '../src/config'
import { FAMILY_NAMES } from '../shared/model-family.mjs'
import { ROOMS } from '../src/rooms'
import { DESK_GEOMETRY, SPOT_DESK } from '../src/screens'
import { directionFromDelta } from '../src/walk'
import { depthAt } from '../src/station'

const room = ROOMS['main-office']
const spot = (id: string) => room.agentSpots.find(s => s.id === id)!
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url))

describe('places', () => {
  it('sixteen consoles for the agents and one more, on the bridge, for the boss', () => {
    const desks = room.agentSpots.filter(s => s.type === 'desk')
    expect(desks).toHaveLength(17)
    expect(desks[0].id).toBe('spot-1')
    expect(room.furniture.find(f => f.id === SPOT_DESK['spot-1'])!.sprite).toBe('console-captain')
    expect(new Set(desks.map(s => SPOT_DESK[s.id])).size).toBe(17)
  })

  it('sixteen more can work standing or sitting about once the consoles are taken', () => {
    expect(room.agentSpots.filter(s => s.type === 'standing')).toHaveLength(16)
  })

  it('every console has the two screens the office draws on it, every piece its picture, every robot its four sides', () => {
    for (const desk of Object.values(SPOT_DESK)) expect(DESK_GEOMETRY[room.furniture.find(f => f.id === desk)!.sprite].screens).toHaveLength(2)
    for (const f of room.furniture) if (f.type !== 'hotspot') expect(existsSync(PUBLIC + ASSETS[f.sprite].path), f.sprite).toBe(true)
    for (const base of [charOf('boss'), ...FAMILY_NAMES.flatMap(name => [charOf('assistant', name), charOf('Explore', name)])]) for (const dir of ['front-left', 'front-right', 'rear-left', 'rear-right']) {
      expect(existsSync(`${PUBLIC}/sprites/characters/${base}-${dir}.png`), base).toBe(true)
      for (const n of [1, 2, 3, 4]) expect(existsSync(`${PUBLIC}/sprites/characters/${base}-${dir}-walk${n}.webp`), base).toBe(true)
    }
  })
})

describe('walks', () => {
  const seats = room.waypoints!.filter(w => w.seat)
  const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, (a.y - b.y) / 1.5) < 0.5

  it('lead from the door to every place, and never over somebody else\'s seat', () => {
    for (const s of room.agentSpots) for (let i = 0; i < 5; i++) {
      const path = findWaypointPath(room.entryPoint.x, room.entryPoint.y, s.x, s.y, room.waypoints!)
      expect(near(path[path.length - 1], s), s.id).toBe(true)
      for (const p of path.slice(0, -1)) expect(seats.find(w => near(w, p) && !near(w, s))?.id, `on the way to ${s.id}`).toBeUndefined()
    }
  })

  it('take the shortest way, not the one with the fewest turns', () => {
    const line = [
      { id: 'a', x: 0, y: 0, connections: ['b', 'far'] }, { id: 'b', x: 10, y: 0, connections: ['a', 'c'] }, { id: 'c', x: 20, y: 0, connections: ['b', 'd'] },
      { id: 'd', x: 30, y: 0, connections: ['c', 'far'] }, { id: 'far', x: 15, y: 90, connections: ['a', 'd'] },
    ]
    for (let i = 0; i < 40; i++) expect(findWaypointPath(0, 0, 30, 0, line).every(p => p.y < 5)).toBe(true)
  })

  it('a robot looks where it walks', () => {
    expect(directionFromDelta(-1, 1)).toBe('front-left')
    expect(directionFromDelta(1, 1)).toBe('front-right')
    expect(directionFromDelta(-1, -1)).toBe('rear-left')
    expect(directionFromDelta(1, -1)).toBe('rear-right')
  })
})

describe('who is in front', () => {
  it('at a console: the chair behind the robot, the console in front of it', () => {
    for (const [id, desk] of Object.entries(SPOT_DESK)) {
      const z = (f: string) => room.furniture.find(p => p.id === f)!.zIndex!
      expect(spot(id).zIndex, id).toBeGreaterThan(z(desk.replace('desk', 'chair')))
      expect(spot(id).zIndex, id).toBeLessThan(z(desk))
    }
  })

  it('on the sofa: in front of it; walking past the processor: behind it at the back, before it at the front', () => {
    const z = (f: string) => room.furniture.find(p => p.id === f)!.zIndex!
    expect(spot('deck-11').zIndex).toBeGreaterThan(z('sofa'))
    expect(depthAt(spot('deck-4'))).toBeLessThan(z('cpu'))
    expect(depthAt(spot('deck-2'))).toBeGreaterThan(z('cpu'))
  })
})
