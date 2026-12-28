/**
 * station.js - the space station itself: what stands where, and what it looks like.
 *
 * Everything is placed in floor units (x runs down to the right on screen, z
 * down to the left, y up). build.mjs draws it and writes where every piece,
 * seat and aisle lands on the picture to src/station.json, so the office's
 * coordinates are never measured by hand.
 */
import { T, seed, R, pick, into, at, box, cyl, ball, ring, glass, clear, halo, lamp, tex, lit, plane, bush, mug, glow, mat, claude, Stage, asGhosts } from './lib.js'

const PI = Math.PI
export const PX = 960, PY = 640, SCALE = 28.2 // the picture in art pixels, art pixels per floor unit
const W = 26, D = 20, H = 5
/** The floor point under a character sits this many art pixels above its sprite's bottom edge */
const FOOT = 7
const CHAR_W = 52, CHAR_H = 56

const C = { hull: 0x39435f, dark: 0x262d45, steel: 0x8d9ac0, white: 0xd8deee, orange: 0xd97757, cyan: 0x54e0ff, green: 0x5cff9d, amber: 0xffb03c }

// ---------------------------------------------------------------------------
// The crew
// ---------------------------------------------------------------------------

const phones = c => () => { ring(0, .52, 0, .6, .06, c); box(-.62, .44, 0, .14, .38, .38, c); box(.62, .44, 0, .14, .38, .38, c); box(-.5, .4, .4, .3, .06, .06, c) }
const cap = (c, band) => () => { box(0, .95, 0, .94, .2, .56, c); box(0, .95, .42, .72, .06, .36, band ?? c) }
const hardHat = c => () => { box(0, .94, 0, 1.16, .07, .76, c); box(0, 1, 0, .86, .24, .54, c); box(0, 1.02, 0, .16, .28, .6, 0xfff2c0) }
const glasses = c => () => { for (const s of [-1, 1]) { box(s * .25, .5, .31, .34, .06, .04, c); box(s * .25, .78, .31, .34, .06, .04, c); box(s * .4, .5, .31, .06, .34, .04, c); box(s * .1, .5, .31, .06, .34, .04, c) } }
export const CREW = {
  claude: {},
  captain: { body: 0xf2dfc6, wear: () => { box(0, .95, 0, 1.0, .16, .6, 0x24407c); box(0, 1.1, 0, 1.16, .14, .7, 0x2f55a4); box(0, .95, .42, .76, .06, .34, 0x18233f); box(0, 1.0, .34, .2, .16, .06, glow(0xffd05c, 1)); box(-.63, .66, 0, .26, .06, .34, 0xffd05c); box(.63, .66, 0, .26, .06, .34, 0xffd05c) } },
  debugger: { wear: () => { box(0, .84, 0, 1.1, .14, .6, 0xc93a4a); box(.58, .8, -.18, .1, .3, .1, 0xc93a4a); box(-.25, .84, .33, .28, .18, .08, 0x9fe8ff); box(.25, .84, .33, .28, .18, .08, 0x9fe8ff) } },
  reviewer: { wear: glasses(0x20263c) },
  designer: { wear: () => { cyl(.06, .95, 0, .5, .16, 0x9a5fd0, .56, 12); cyl(.06, 1.1, 0, .05, .12, 0x9a5fd0) } },
  builder: { wear: hardHat(0xffc93c) },
  tester: { wear: () => { box(0, .95, 0, 1.02, .16, .5, 0xf4f6ff); box(0, .7, .3, .9, .2, .07, 0x7fe8c0) } },
  guard: { wear: cap(0x3c6fe0, 0x1f2f5c) },
  operator: { wear: phones(0xe6ebf8) },
  datakeeper: { wear: () => { cyl(0, .95, 0, .03, .22, 0x5b8f3a); box(.15, 1.1, 0, .28, .08, .16, 0x7cc04b); box(-.13, 1.15, 0, .22, .08, .16, 0x8fd45c) } },
  explorer: { wear: () => { clear(ball(0, .6, 0, .84, new T.MeshLambertMaterial({ color: 0xbfe9ff, transparent: true, opacity: .05, emissive: 0xbfe9ff, emissiveIntensity: .1, depthWrite: false }), .85, 2)); const r = ring(0, .12, 0, .62, .06, C.white); r.rotation.x = PI / 2; box(0, .3, -.42, .6, .5, .24, C.white) } },
  worker: { wear: phones(0xffd05c) },
}
const DIRECTIONS = { 'front-left': 0, 'front-right': PI / 2, 'rear-right': PI, 'rear-left': -PI / 2 }

// ---------------------------------------------------------------------------
// Furniture: name -> how to draw it, standing at its own origin
// ---------------------------------------------------------------------------

const tube = () => { cyl(0, 0, 0, .7, .35, C.steel); cyl(0, 2.4, 0, .7, .3, C.steel); ball(0, .4, 0, .48, 0x5b3d28, .5); cyl(0, .4, 0, .06, 1, 0x5b7a3a); bush(0, 1.45, 0, .5, [0x5cd684, 0x3fae68, 0x86f0a0], 9); clear(cyl(0, .35, 0, .63, 2.05, new T.MeshLambertMaterial({ color: 0x9fffc8, transparent: true, opacity: .16, depthWrite: false }))) }
// The console's own frame: it faces +z, whoever works at it sits behind it (-z)
const PANE = { x: -.78, y: 1.16, z: .12, w: .92, h: .74 }
const FRONT = { x: 0, y: .16, z: .5, w: 1.7, h: .54 }
const console_ = (top = C.white, trim = C.cyan) => {
  box(0, 0, .1, 2.3, .86, .72, C.hull); box(0, .86, 0, 2.5, .13, 1.1, top)
  box(-1.18, 0, .02, .12, .88, 1.04, C.steel); box(1.18, 0, .02, .12, .88, 1.04, C.steel)
  box(0, FRONT.y - .05, .46, FRONT.w + .12, FRONT.h + .1, .06, C.dark); box(0, FRONT.y, .48, FRONT.w, FRONT.h, .04, 0x0b1220)
  box(0, .8, .5, 2.2, .04, .04, glow(trim, 1.2))
  // The hologram's foot; the picture in the air is drawn by the office (DeskScreens.tsx)
  box(PANE.x, .99, PANE.z, .6, .06, .16, C.steel); box(PANE.x, 1.05, PANE.z, .5, .03, .08, glow(trim, 1.3))
  glass(PANE.x, PANE.y, PANE.z, PANE.w, PANE.h, .02, trim, .3)
  box(.3, .99, .16, .7, .05, .44, 0xc6cce0); const l = box(.3, 1.02, .4, .7, .4, .05, 0xc6cce0); l.rotation.x = .16; box(.3, 1.17, .46, .12, .12, .03, C.orange)
  mug(1, .99, .2, C.orange)
}
const chair = c => { cyl(0, 0, .42, .4, .09, C.steel); cyl(0, .09, .42, .08, .42, C.steel); box(0, .5, .42, 1.02, .14, .8, c); box(0, .64, 0, 1.02, 1, .14, c) }
const SEAT_Y = .64

const DRAW = {
  'console': () => console_(),
  'console-captain': () => { console_(0xf1dfae, C.amber); for (const s of [-1, 1]) { cyl(s * 1.25, 0, .42, .1, 1.3, C.steel); ball(s * 1.25, 1.36, .42, .13, glow(C.amber, 1.4)) } },
  'chair-white': () => chair(C.white),
  'chair-blue': () => chair(0x54b8d8),
  'chair-captain': () => { chair(0xd9a441); box(0, 1.6, 0, .7, .22, .14, 0xd9a441) },
  'holo-table': () => {
    cyl(0, 0, 0, 2, .25, C.hull, 1.9, 30); cyl(0, .25, 0, 1.2, .5, 0x4b5782, 1.75, 30); cyl(0, .75, 0, 1.85, .12, C.steel, undefined, 30); cyl(0, .87, 0, 1.54, .03, glow(C.cyan, 1.1), undefined, 30)
    const m = clear(ball(0, 2.35, 0, 1.05, new T.MeshBasicMaterial({ color: C.cyan, wireframe: true, transparent: true, opacity: .85 }), 1, 3)); m.castShadow = false
    clear(ball(0, 2.35, 0, 1.0, new T.MeshLambertMaterial({ color: C.cyan, transparent: true, opacity: .16, emissive: C.cyan, emissiveIntensity: .5, depthWrite: false }), 1, 3))
    for (const [r, x, y, c] of [[1.4, 1.25, .3, C.amber], [1.65, 1.75, -.35, C.green]]) { const o = ring(0, 2.35, 0, r, .035, glow(c, 1.4)); o.rotation.x = x; o.rotation.y = y; o.castShadow = false }
    box(1.3, 2.7, .4, .2, .2, .2, glow(0xffd05c, 1.4)).castShadow = false
  },
  'stool': () => { cyl(0, 0, 0, .3, .06, C.steel); cyl(0, .06, 0, .06, .6, C.steel); cyl(0, .66, 0, .36, .12, C.orange) },
  'sofa': () => { box(0, 0, .1, 4.2, .42, 1.3, C.orange); box(0, .4, -.45, 4.2, .75, .36, C.orange); for (const s of [-1, 1]) { box(s * 2, .0, .1, .3, .78, 1.3, 0xb85c3f); } for (let i = 0; i < 3; i++) box((i - 1) * 1.22, .42, .18, 1.16, .16, .98, 0xe8926f) },
  'lounge-table': () => { cyl(0, 0, 0, .3, .42, C.steel); cyl(0, .42, 0, .95, .1, C.white, undefined, 24); cyl(0, .52, 0, .5, .03, glow(C.amber, 1.1), undefined, 20); mug(.65, .52, .2, 0x54b8d8); mug(-.55, .52, -.35, C.orange) },
  'sleep-pod': () => { box(0, 0, 0, 3, .55, 1.4, C.steel); box(0, .55, 0, 2.7, .12, 1.1, C.white); box(0, .22, .72, 2.4, .08, .04, glow(C.amber, 1.2)); box(-1, .67, 0, .6, .16, .8, 0x9fc4ff); box(.35, .67, 0, 1.9, .12, 1, 0x5c78c8); glass(0, .6, 0, 2.7, 1.2, 1.15, 0x9fe4ff, .13); box(-1.4, .55, 0, .14, 1.3, 1.3, C.steel); box(1.4, .55, 0, .14, 1.3, 1.3, C.steel) },
  'rocket': () => {
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, o = box(Math.cos(a) * .85, .1, Math.sin(a) * .85, .7, 1.1, .12, C.orange); o.rotation.y = -a }
    cyl(0, .25, 0, .4, .3, C.hull, .55); cyl(0, .5, 0, .72, 1.5, 0xf2f4fb, .86, 20); cyl(0, 2, 0, .86, .9, 0xf2f4fb, .76, 20); cyl(0, 2.9, 0, .76, .28, C.orange, .66, 20); cyl(0, 3.18, 0, .66, 1, C.orange, .06, 20); cyl(0, 1.05, 0, .83, .16, C.orange, undefined, 20)
    const p = cyl(0, 0, 0, .34, .1, C.steel, undefined, 16); p.position.set(.57, 2.15, .57); p.rotation.set(PI / 2, 0, -PI / 4); const q = cyl(0, 0, 0, .24, .12, glow(C.cyan, 1), undefined, 16); q.position.set(.59, 2.15, .59); q.rotation.set(PI / 2, 0, -PI / 4)
  },
  'bio-tube': tube,
  'planter': () => { box(0, 0, 0, 1.5, .5, .7, C.steel); box(0, .5, 0, 1.3, .05, .5, 0x5b3d28); bush(0, .8, 0, .5, [0x5cd684, 0x3fae68, 0x86f0a0, 0xffa0c8], 8); box(0, .2, .36, 1.2, .06, .03, glow(C.green, 1.1)) },
  'robot': () => { box(0, .2, 0, .7, .6, .6, C.white); cyl(0, .8, 0, .3, .22, C.steel, .22); box(0, .45, .31, .4, .16, .03, glow(C.cyan, 1.3)); for (const a of [-.32, .32]) cyl(a, 0, 0, .17, .2, C.dark); box(0, 1, 0, .03, .3, .03, C.steel); ball(0, 1.33, 0, .07, glow(0xff6b5c, 1.3)) },
  'crates': () => { box(0, 0, 0, .9, .7, .7, 0xb98755); box(.1, .7, 0, .6, .5, .55, 0xd9a441); box(.05, 0, .8, .8, .55, .6, 0x54688f) },
  'coffee-off': () => coffee(false), 'coffee-on': () => coffee(true),
  'filing-closed': () => rack(false), 'filing-open': () => rack(true),
  'printer-working': () => printer(C.green), 'printer-broken': () => printer(0xff5c5c),
}
const coffee = on => { box(0, 0, 0, .8, .85, .5, C.white); box(0, .62, .26, .6, .14, .03, 0x20263c); box(0, .1, .22, .5, .4, .1, 0x20263c); box(.2, .67, .28, .08, .05, .02, glow(on ? C.green : C.amber, 1.4)); mug(0, .06, .3, C.orange); if (on) box(0, .2, .3, .05, .34, .05, 0x6b3a20) }
const rackRows = (from = 0) => { for (let y = from; y < 9; y++) { box(0, .25 + y * .35, .41, .86, .26, .04, C.hull); for (let q = 0; q < 5; q++) box(-.32 + q * .13, .33 + y * .35, .44, .06, .07, .03, glow(pick([C.cyan, C.green, C.amber, C.cyan, C.hull]), 1.2)) } }
const rack = open => { box(0, 0, 0, 1, 3.5, .8, 0x2f3858); box(0, 3.42, .41, .9, .06, .03, glow(C.amber, 1.2)); rackRows(3); for (let i = 0; i < 2; i++) { const out = open && i === 1 ? .55 : 0; box(0, .16 + i * .54, .2 + out, .88, .46, .5, C.steel); box(0, .34 + i * .54, .46 + out, .3, .08, .04, C.white); if (out) { box(0, .6 + i * .54, .62, .7, .1, .4, glow(C.cyan, .9)) } } }
const printer = c => { box(0, 0, 0, 1.2, .7, 1, C.steel); box(0, .7, -.1, 1.2, .5, .8, C.white); box(0, .55, .56, .9, .06, .34, 0xc6cce0); box(0, .62, .5, .7, .02, .3, 0xffffff); box(.36, 1.0, .31, .26, .1, .03, glow(c, 1.4)); box(-.2, .98, .31, .5, .16, .03, 0x20263c) }

// ---------------------------------------------------------------------------
// The plan: every free-standing piece. `foot` is what it covers on the floor
// ([x0, z0, x1, z1] from its own origin), for walking round and for who hides whom
// ---------------------------------------------------------------------------

const DESK_FOOT = [-1.25, -.55, 1.25, .58], CHAIR_FOOT = [-.51, -.08, .51, .08]
const turn = ([a, b, c, d], rot) => rot ? [b, -c, d, -a] : [a, b, c, d] // a quarter turn: +z becomes +x
const PIECES = []
const SEATS = []
/** `o.hides`: the part of it that hides what is behind, when that is less than its foot (a sofa's back, a stool under a sitter) */
const place = (id, sprite, x, z, foot, o = {}) => {
  const [f, h] = [foot, o.hides ?? foot].map(b => turn(b, o.rot).map((v, i) => v + (i % 2 ? z : x)))
  PIECES.push({ id, sprite, x, z, y: 0, rot: 0, ...o, foot: f, hides: h })
}

/** A console with its chair; the seat is a spot of the office */
function workplace(n, x, z, rot = 0, kind = '', chairs = ['chair-white', 'chair-blue']) {
  const dx = rot ? 1 : 0, dz = rot ? 0 : 1
  place(`chair-${n}`, kind ? `chair-${kind}` : chairs[n % 2], x - dx * 1.62, z - dz * 1.62, CHAIR_FOOT, { rot })
  place(`desk-${n}`, kind ? `console-${kind}` : 'console', x, z, DESK_FOOT, { rot })
  SEATS.push({ id: `spot-${n}`, type: 'desk', x: x - dx * 1.16, z: z - dz * 1.16, y: SEAT_Y, face: rot ? 'front-right' : 'front-left', desk: `desk-${n}`, access: [[-1.75, -1.16], [1.75, -1.16]].map(([a, b]) => rot ? [x + b, z - a] : [x + a, z + b]) })
}
workplace(1, 17.9, 13.6, 0, 'captain')
;[[12.6, 7.5], [9.5, 7.5], [6.4, 7.5], [3.3, 7.5], [12.6, 4], [9.5, 4], [6.4, 4], [3.3, 4]].forEach(([x, z], i) => workplace(i + 2, x, z))
;[[7, 11.4], [7, 14.5], [3.3, 11.4], [3.3, 14.5], [7, 17.6], [3.3, 17.6]].forEach(([x, z], i) => workplace(i + 10, x, z, 1))
workplace(16, 11.3, 18); workplace(17, 14.6, 18)

place('holo-table', 'holo-table', 13, 12, [-1.9, -1.9, 1.9, 1.9])
;[22.2, 23.3, 24.4].forEach((x, i) => place(`stool-${i + 1}`, 'stool', x, 2.3, [-.3, -.3, .3, .3], { hides: [-.3, -.3, 0, 0] }))
place('sofa', 'sofa', 22.8, 7.6, [-2.15, -.65, 2.15, .75], { hides: [-2.15, -.65, 2.15, -.25] })
place('lounge-table', 'lounge-table', 22.8, 10.1, [-.9, -.9, .9, .9])
place('sleep-pod', 'sleep-pod', 24, 13.8, [-1.5, -.7, 1.5, .7])
place('ship-it-poster', 'rocket', 23.7, 16.7, [-.9, -.9, .9, .9])
place('plant-1', 'planter', 24.9, 5.2, [-.75, -.35, .75, .35])
place('plant-2', 'bio-tube', 1, 1, [-.7, -.7, .7, .7])
place('plant-3', 'planter', 9, 19.3, [-.75, -.35, .75, .35])
place('plant-4', 'bio-tube', 17.3, 5.9, [-.7, -.7, .7, .7])
place('plant-5', 'planter', 17.2, 19.3, [-.75, -.35, .75, .35])
place('robot', 'robot', 16.4, 16, [-.4, -.35, .4, .35])
place('crates', 'crates', 25.2, 18.6, [-.5, -.4, .5, 1.1])
place('printer-1', 'printer-working', 20.4, 17.2, [-.6, -.5, .6, .7])
place('filing-1', 'filing-closed', 15, .5, [-.5, -.4, .5, .45])
place('coffee', 'coffee-off', 22.3, .4, [-.4, -.25, .4, .5], { y: 1.16 })

/** Sprites that take the place of another one when something happens (same origin) */
const ALTERNATES = { 'coffee-on': 'coffee', 'filing-open': 'filing-1', 'printer-broken': 'printer-1' }

const at4 = (id, type, x, z, face, y = 0, access) => SEATS.push({ id, type, x, z, y, face, access })
// Room for sixteen more once every console is taken: round the holo table, at the bar, on the sofa, by the racks and the window
;[[10.4, 12, 'front-right'], [13, 14.7, 'rear-right'], [15.6, 12, 'rear-left'], [11.2, 10, 'front-left'], [10.9, 13.9, 'rear-right'], [14.6, 9.6, 'front-left']].forEach(([x, z, f], i) => at4(`deck-${i + 1}`, 'standing', x, z, f))
;[22.2, 23.3, 24.4].forEach((x, i) => at4(`deck-${i + 7}`, 'standing', x, 2.3, 'front-left', .76, [[x, 3.3]]))
;[21.6, 22.8, 24].forEach((x, i) => at4(`deck-${i + 10}`, 'standing', x, 7.95, 'front-left', .56, [[x, 8.68]]))
at4('deck-13', 'standing', 16.3, 1.7, 'rear-right'); at4('deck-14', 'standing', 17.4, 1.7, 'rear-right')
at4('deck-15', 'standing', 0.75, 10.1, 'rear-left'); at4('deck-16', 'standing', 18.4, 16.8, 'front-right')
at4('spot-coffee-1', 'coffee', 21.7, 1.7, 'rear-right'); at4('spot-coffee-2', 'coffee', 21.5, 3.2, 'front-left')
at4('spot-water-1', 'water', 25.2, 1.6, 'rear-right', 0, [[25.2, 3.3]]); at4('spot-water-2', 'water', 24.2, 3.6, 'front-left')
at4('spot-filing', 'filing', 15, 1.6, 'rear-right')
at4('spot-printer', 'printer', 20.4, 18.7, 'rear-right')

const DOOR = [19.6, 1.25]
/** Where to stand to look at something: where a click on it sends the boss (src/interactions.ts), and where the office events gather */
const VISITS = {
  'coffee': [21.4, 2.3], 'filing-1': [15, 2.3], 'printer-1': [20.4, 18.7], 'plant-1': [23.6, 5], 'plant-2': [1.9, 2.4], 'plant-3': [9.5, 16.6], 'plant-4': [18.5, 6.3], 'plant-5': [18.6, 19],
  'fire-extinguisher': [1, 18.9], 'water-cooler': [25.2, 3.3], 'bell': [20.9, 2.2], 'kanban-board': [9.1, 1.6], 'tv-monitor': [12.2, 1.6], 'ship-it-poster': [21.4, 17], 'bridge': [15.7, 13.4], 'lounge': [21.2, 9.9],
}
/** Where the ones wait for whom there is no place at all: a queue inside the airlock */
const QUEUE = Array.from({ length: 12 }, (_, i) => [20.4 - (i % 4) * 1.05, 3.1 + Math.floor(i / 4) * .95])

/** Where the aisles cross; the walks between them are worked out from what stands in the way */
const AISLES = [DOOR, [19.6, 2.8], [21.4, 2.6], [17, 2.9], [14.9, 2.3], [21.5, 4.6], [23.4, 5], [19.4, 5.2], [15.5, 5.2], [15.5, 9], [19.4, 8.8], [17, 9], [12.6, 9.3], [9.5, 9.4], [6.4, 9.4], [3.3, 9.5], [1.1, 9.4], [1.1, 6], [1.1, 3],
  [1.6, 5.35], [4.85, 5.35], [7.95, 5.35], [11.05, 5.35], [14.3, 5.35], [14.7, 7], [14.7, 4], [9.4, 11.2], [9.4, 13.4], [9.3, 16], [4.7, 9.6], [4.7, 13], [4.7, 16], [4.6, 19.3], [1, 13], [1, 16], [12, 15.4], [15.4, 15.2], [16.7, 17.6], [13, 19.4], [19.6, 11], [20.6, 11.8], [21.7, 12], [21.4, 14.8], [22, 18.9], [20.2, 15], [18.8, 18.9], [22.9, 6.2], [16.2, 10.6], [10.2, 10.1], [17.9, 15.2], [6.8, 19.4], [1.8, 2], [4.85, 1.6], [7.95, 1.6], [11.05, 1.6], [14.2, 1.7]]

// ---------------------------------------------------------------------------
// The hull: floor, walls and everything fixed to them (the backdrop)
// ---------------------------------------------------------------------------

const BOARD = { x: 7.4, y: 1.75, w: 3.3, h: 1.95 }, TV = { x: 11.15, y: 1.95, w: 2.2, h: 1.5 }
const WINDOW_Z = { x: 1.8, y: .95, w: 5.1, h: 3.3 }, WINDOW_X = { z: 1.8, y: .95, w: 14, h: 3.3 }
const SIGN = { z: 16.5, y: 2.1, w: 2.6, h: 1.7 }, BELL = [21.05, 2.3], EXTINGUISHER = [17.4, .5]

function hull(night) {
  const slabC = 0x323b57
  box(W / 2, -.7, D / 2, W, .7, D, slabC)
  for (const [x, z] of [[5, D - 1.2], [13, D - 1.2], [21, D - 1.2], [W - 1.2, 4], [W - 1.2, 11]]) { cyl(x, -1.7, z, .8, .95, C.hull, .55); cyl(x, -1.85, z, .5, .16, glow(C.cyan, 1.4), .62) }
  for (let i = 0; i < 12; i++) box(1.5 + i * 2.1, -.45, D + .02, 1.1, .12, .04, glow(0xffc25c, 1.1))
  for (let i = 0; i < 9; i++) box(W + .02, -.45, 1.5 + i * 2.1, .04, .12, 1.1, glow(0xffc25c, 1.1))
  const line = (k, x, y, w, h, c) => { k.strokeStyle = c; k.lineWidth = 2; k.strokeRect(x * 24, y * 24, w * 24, h * 24) }
  const floor = tex(W, D, (k, a, b) => {
    for (let x = 0; x < a; x += 24) for (let y = 0; y < b; y += 24) {
      k.fillStyle = pick(['#59658a', '#54608a', '#5f6b93', '#505b80']); k.fillRect(x, y, 24, 24); k.fillStyle = '#434d6e'; k.fillRect(x, y, 24, 1); k.fillRect(x, y, 1, 24)
      if (R() < .1) { k.fillStyle = '#39425f'; for (let i = 4; i < 21; i += 4) k.fillRect(x + 4, y + i, 17, 2) }
    }
    line(k, 9.9, 8.7, 6.3, 6.5, '#54e0ff')
    k.fillStyle = '#39435f'; k.fillRect(19.9 * 24, 6.6 * 24, 5.8 * 24, 4.9 * 24); line(k, 19.9, 6.6, 5.8, 4.9, '#ffb03c')
    k.fillStyle = '#434d6e'; k.beginPath(); k.arc(23.7 * 24, 16.7 * 24, 2.2 * 24, 0, 7); k.fill(); k.strokeStyle = '#ffd05c'; k.lineWidth = 3; k.setLineDash([12, 8]); k.beginPath(); k.arc(23.7 * 24, 16.7 * 24, 2.1 * 24, 0, 7); k.stroke(); k.setLineDash([])
    // The way in: arrows from the airlock
    k.fillStyle = '#5cff9d'; for (let i = 0; i < 3; i++) { k.globalAlpha = .8 - i * .22; k.beginPath(); k.moveTo(19.1 * 24, (1.5 + i * .5) * 24); k.lineTo(20.1 * 24, (1.5 + i * .5) * 24); k.lineTo(19.6 * 24, (1.85 + i * .5) * 24); k.fill() } k.globalAlpha = 1
  })
  const f = plane(W / 2, .01, D / 2, W, D, 0, new T.MeshLambertMaterial({ map: floor })); f.rotation.x = -PI / 2
  const panels = w => new T.MeshLambertMaterial({ map: tex(w, H, (k, a, b) => {
    k.fillStyle = '#3c4767'; k.fillRect(0, 0, a, b)
    for (let x = 0; x < a; x += 34) for (let y = 0; y < b; y += 31) { k.fillStyle = pick(['#46527a', '#4b5782', '#414c70']); k.fillRect(x + 1, y + 1, 32, 29); k.fillStyle = '#5b6896'; k.fillRect(x + 1, y + 1, 32, 1); k.fillStyle = '#2b3350'; k.fillRect(x + 3, y + 4, 2, 2); k.fillRect(x + 29, y + 25, 2, 2) }
    k.fillStyle = '#54e0ff'; k.fillRect(0, b - 13, a, 2); k.fillRect(0, 7, a, 2)
  }) })
  plane(W / 2, H / 2, 0, W, H, 0, panels(W)); plane(0, H / 2, D / 2, D, H, PI / 2, panels(D))
  box(W / 2, H, -.12, W + .3, .16, .34, 0x6b7799); box(-.12, H, D / 2, .34, .16, D, 0x6b7799)
  box(W + .1, 0, -.12, .2, H, .34, 0x5b6896); box(-.12, 0, D + .1, .34, H, .2, 0x5b6896)
  const space = (w, h, planet) => lit(tex(w, h, (k, a, b) => {
    k.fillStyle = night ? '#080a1c' : '#0f1436'; k.fillRect(0, 0, a, b)
    for (let i = 0; i < 16; i++) { k.fillStyle = pick(['rgba(110,60,170,.18)', 'rgba(50,90,190,.18)', 'rgba(190,70,140,.13)']); k.beginPath(); k.ellipse(R(0, a), R(0, b), R(20, 60), R(8, 24), -.5, 0, 7); k.fill() }
    for (let i = 0; i < a * b / 130; i++) { k.fillStyle = pick(['#fff', '#bcd4ff', '#ffe7b0', '#7f8fc9']); const q = R() < .1 ? 2 : 1; k.fillRect(Math.floor(R(0, a)), Math.floor(R(0, b)), q, q) }
    if (!planet) return
    const x = a * .56, y = b * .54, r = b * .38
    k.save(); k.beginPath(); k.arc(x, y, r, 0, 7); k.clip()
    ;['#ffb27a', '#f0885c', '#ffc793', '#d96f56', '#f59c6c', '#c25a50', '#ffb27a', '#e07c5c'].forEach((c, i) => { k.fillStyle = c; k.fillRect(x - r, y - r + i * r / 4, r * 2, r / 4 + 1) })
    k.fillStyle = 'rgba(30,10,50,.42)'; k.beginPath(); k.rect(x - r * 2, y - r * 2, r * 4, r * 4); k.arc(x - r * .3, y - r * .25, r * 1.12, 0, 7, true); k.fill(); k.restore()
    k.strokeStyle = '#ffe2b8'; k.lineWidth = 2; k.beginPath(); k.ellipse(x, y, r * 1.65, r * .36, -.3, -.35, PI + .35); k.stroke()
    k.fillStyle = '#b9c4e8'; k.beginPath(); k.arc(a * .18, b * .3, b * .1, 0, 7); k.fill(); k.fillStyle = '#8a96c2'; k.fillRect(a * .18 - 3, b * .3 - 2, 3, 2); k.fillRect(a * .18 + 2, b * .3 + 2, 2, 2)
  }))
  const pane = (w, h, m, bars) => { plane(0, h / 2, .03, w, h, 0, m); for (const y of [-.08, h - .02]) box(0, y, .06, w + .2, .1, .14, C.steel); for (let i = 0; i <= bars + 1; i++) box(-w / 2 + i * w / (bars + 1), -.06, .06, .1, h + .12, .14, C.steel) }
  at(WINDOW_Z.x + WINDOW_Z.w / 2, WINDOW_Z.y, 0, 0, () => pane(WINDOW_Z.w, WINDOW_Z.h, space(WINDOW_Z.w, WINDOW_Z.h, false), 2))
  at(0, WINDOW_X.y, WINDOW_X.z + WINDOW_X.w / 2, PI / 2, () => pane(WINDOW_X.w, WINDOW_X.h, space(WINDOW_X.w, WINDOW_X.h, true), 5))
  // The task board: three columns, as src/taskBoard.ts COLUMNS splits them
  box(BOARD.x + BOARD.w / 2, BOARD.y - .1, .05, BOARD.w + .2, BOARD.h + .42, .12, C.steel)
  plane(BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h / 2, .12, BOARD.w, BOARD.h, 0, lit(tex(BOARD.w, BOARD.h, (k, a, b) => { k.fillStyle = night ? '#a9b8dc' : '#dfe8fb'; k.fillRect(0, 0, a, b); k.fillStyle = '#7f90c0'; k.fillRect(a * .29, 0, 2, b); k.fillRect(a * .69, 0, 2, b) }, 30)))
  ;[[0, .29, '#ffb03c'], [.29, .4, '#54b8ff'], [.69, .31, '#3fd07f']].forEach(([a, w, c]) => box(BOARD.x + BOARD.w * (a + w / 2), BOARD.y + BOARD.h + .06, .12, BOARD.w * w - .1, .12, .04, glow(c, 1.1)))
  // The status screen
  box(TV.x + TV.w / 2, TV.y - .1, .06, TV.w + .2, TV.h + .2, .14, 0x20263c); plane(TV.x + TV.w / 2, TV.y + TV.h / 2, .14, TV.w, TV.h, 0, lit(tex(1, 1, (k, a, b) => { k.fillStyle = '#0b1220'; k.fillRect(0, 0, a, b) })))
  for (const x of [16.1, 17.2]) at(x, 0, .5, 0, () => { box(0, 0, 0, 1, 3.5, .8, C.dark); rackRows() })
  // The airlock
  at(DOOR[0], 0, .12, 0, () => { box(0, 0, 0, 2.2, 3.9, .25, C.steel); box(0, 0, .05, 1.8, 3.6, .25, 0x2b3350); box(-.43, .1, .1, .84, 3.35, .22, C.white); box(.43, .1, .1, .84, 3.35, .22, C.white); box(0, 3.95, .1, 1.3, .17, .2, glow(C.green, 1.3)); for (const a of [-.43, .43]) box(a, 2, .2, .46, .6, .05, glow(C.cyan, .9)); halo(0, 4, .3, 1.7, C.green, .5) })
  at(BELL[0], BELL[1], .2, 0, () => { box(0, .62, -.1, .12, .1, .3, C.steel); cyl(0, .1, 0, .24, .42, 0xe0a93c, .12, 12); cyl(0, .02, 0, .3, .1, 0xc98f2c, .26, 12); ball(0, 0, 0, .08, 0x8a5f1c) })
  // The bar: the coffee machine is a sprite, the rest is built in
  at(23.6, 0, .4, 0, () => {
    box(0, 0, 0, 4.4, 1.05, .75, C.hull); box(0, 1.05, 0, 4.5, .11, .9, C.white); box(0, .55, .39, 4, .08, .03, glow(C.amber, 1.2))
    for (let i = 0; i < 4; i++) mug(-.55 + i * .24, 1.16, .15, pick([C.orange, 0xf2ede4, 0xffd05c]))
    box(.72, 1.16, -.05, 1.05, 2, .55, C.orange); box(.65, 1.4, .23, .75, 1.55, .03, glow(0xbff4ff, .7)); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) box(.38 + x * .18, 1.46 + y * .38, .26, .11, .25, .04, pick([0xff5c5c, C.green, 0xffd05c, 0x5c8cff]))
    halo(.7, 2.2, .5, 2.6, 0x9fe8ff, .3)
    box(1.7, 1.16, 0, .5, .6, .5, C.white); box(1.7, 1.4, .26, .3, .14, .03, 0x20263c); cyl(1.7, 1.76, 0, .2, .55, new T.MeshLambertMaterial({ color: 0x7fd0ff, emissive: 0x3c9fff, emissiveIntensity: .5 }), .2, 12)
  })
  at(0, EXTINGUISHER[1], EXTINGUISHER[0] + 1.5, PI / 2, () => { box(0, .2, .06, .5, .9, .08, C.white); cyl(0, .1, .28, .2, .8, 0xe0392f, .18, 12); cyl(0, .9, .28, .08, .16, 0x20263c); box(.12, 1, .3, .26, .07, .1, 0x20263c) })
  // Light in the air
  halo(13, 2.3, 12, 6, 0x3cb8ff, .5); lamp(13, 2, 12, 0x54d0ff, 20, 10); halo(22.8, .6, 10.1, 2.6, 0xffa040, .3)
  for (const [x, z] of [[1, 1], [17.3, 5.9]]) { halo(x, 1.5, z, 3, 0x5cffa0, .3); lamp(x, 1.7, z + .6, 0x5cff9d, 3, 4) }
}

function lights(scene, night, tx = W / 2, tz = D / 2, reach = 24) {
  scene.add(new T.HemisphereLight(night ? 0x8f9cf0 : 0xd4daff, night ? 0x38346c : 0x6a659c, night ? 1.05 : 2.05))
  const l = new T.DirectionalLight(night ? 0xa9b6ff : 0xe6ebff, night ? .75 : 1.9)
  l.position.set(tx + 6, 16, tz + 9); l.target.position.set(tx, 0, tz); l.castShadow = true; l.shadow.mapSize.setScalar(reach > 8 ? 4096 : 1024)
  Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 80 }); l.shadow.bias = -.002; l.shadow.normalBias = .03
  scene.add(l, l.target)
}

// ---------------------------------------------------------------------------
// Drawing it all
// ---------------------------------------------------------------------------

/** The canvas cut to what is drawn on it, as a data URL with where the cut starts */
function cut(canvas, whole) {
  const k = document.createElement('canvas'); k.width = canvas.width; k.height = canvas.height
  const g = k.getContext('2d', { willReadFrequently: true }); g.drawImage(canvas, 0, 0)
  if (whole) return { url: k.toDataURL(), x: 0, y: 0, w: k.width, h: k.height }
  const p = g.getImageData(0, 0, k.width, k.height).data
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1
  for (let y = 0; y < k.height; y++) for (let x = 0; x < k.width; x++) if (p[(y * k.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(k, -x0, -y0)
  return { url: o.toDataURL(), x: x0, y: y0, w: o.width, h: o.height }
}

const CENTRE = [W / 2, 2.05, D / 2]
const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n

window.build = () => {
  const images = {}, stage = new Stage(PX, PY, SCALE); stage.look(...CENTRE)
  for (const night of [false, true]) {
    seed(9)
    const scene = new T.Scene(), base = new T.Group(); scene.add(base); lights(scene, night); into(base); hull(night)
    for (const [x, z] of [[4, 5], [12, 4], [21, 4], [5, 14], [13, 16], [22, 13]]) lamp(x, 4.4, z, 0xcfe0ff, night ? 5 : 9, 9)
    lamp(1.4, 2.6, 9, 0xffa870, 7, 8)
    const pieces = PIECES.map(p => at(p.x, p.y, p.z, p.rot ? PI / 2 : 0, DRAW[p.sprite]))
    images[`rooms/office-${night ? 'night' : 'day'}`] = asGhosts(pieces, ghosts => cut(stage.draw(scene, night ? ['#07081a', '#171339'] : ['#0c0e2a', '#2b2560'], ghosts), true)).url
  }
  // Furniture: each kind drawn once per way it faces, on its own small stage
  const small = new Stage(200, 220, SCALE), sprites = {}
  const kinds = new Map()
  for (const p of PIECES) kinds.set(p.sprite + (p.rot ? '-turned' : ''), [p.sprite, p.rot])
  for (const [alt, id] of Object.entries(ALTERNATES)) kinds.set(alt, [alt, PIECES.find(p => p.id === id).rot])
  for (const [name, [sprite, rot]] of kinds) {
    seed(sprite.length * 7 + 3)
    const scene = new T.Scene(), g = new T.Group(); scene.add(g); lights(scene, false, 0, 0, 5); into(g); lamp(1.5, 4.4, 2, 0xcfe0ff, 9, 9)
    at(0, 0, 0, rot ? PI / 2 : 0, DRAW[sprite]); small.look(0, 1.4, 0)
    const c = cut(small.draw(scene)), o = small.project(0, 0, 0)
    images[`sprites/station/${name}`] = c.url
    // Where the picture's bottom centre is from the piece's origin on the floor
    sprites[name] = { w: c.w, h: c.h, dx: c.x + c.w / 2 - o[0], dy: c.y + c.h - o[1], left: c.x, top: c.y }
    // The printer's paper tray, in % of the picture
    if (sprite === 'printer-working') sprites[name].tray = [[-.35, .33], [.35, .33], [.35, .72], [-.35, .72]].map(([x, z]) => small.project(x, .65, z).map((v, i) => round((v - (i ? c.y : c.x)) / (i ? c.h : c.w) * 100, 1)))
    if (sprite.startsWith('console')) {
      const quad = q => {
        const pt = (sx, sy) => { const v = new T.Vector3(q.x + sx * q.w / 2, q.y + sy * q.h, q.z + .02); if (rot) v.set(v.z, v.y, -v.x); return small.project(v.x, v.y, v.z).map((n, i) => n - (i ? c.y : c.x)) }
        const [a, b] = [pt(-1, 1), pt(1, 1)].sort((m, n) => m[0] - n[0]), low = pt(-1, 0), top = pt(-1, 1)
        return { x0: round(a[0]), y0: round(a[1]), x1: round(b[0]), y1: round(b[1]), h: round(low[1] - top[1]) }
      }
      sprites[name].screens = [quad(PANE), quad(FRONT)]
    }
  }
  // The days-since sign hangs on the left wall
  { const scene = new T.Scene(), g = new T.Group(); scene.add(g); lights(scene, false, 0, 0, 5); into(g)
    at(0, 0, 0, PI / 2, () => { box(0, 0, .05, SIGN.w, SIGN.h, .1, C.steel); plane(0, SIGN.h / 2, .11, SIGN.w - .16, SIGN.h - .16, 0, lit(tex(SIGN.w - .16, SIGN.h - .16, (k, a, b) => { k.fillStyle = '#20263c'; k.fillRect(0, 0, a, b); k.fillStyle = '#ffb03c'; k.fillRect(0, 0, a, 4); k.fillStyle = '#54e0ff'; k.fillRect(5, 11, a * .42, 3); k.fillRect(5, 18, a * .34, 3); k.fillStyle = '#8d9ac0'; k.fillRect(5, 26, a * .4, 2); k.fillRect(5, 31, a * .25, 2) }))) })
    small.look(0, 1, 0); const c = cut(small.draw(scene)); images['sprites/station/days-sign'] = c.url; sprites['days-sign'] = { w: c.w, h: c.h } }
  // The crew
  const cs = new Stage(CHAR_W, CHAR_H, SCALE)
  for (const [name, who] of Object.entries(CREW)) for (const [dir, rot] of Object.entries(DIRECTIONS)) for (const step of [null, 0, 1, 2, 3]) {
    const scene = new T.Scene(), g = new T.Group(); scene.add(g); lights(scene, false, 0, 0, 5); into(g)
    at(0, 0, 0, rot, () => claude({ ...who, step }))
    // The floor point goes to the middle, FOOT pixels up from the bottom edge
    cs.look(0, 0, 0); const up = (CHAR_H / 2 - FOOT) / SCALE / Math.cos(PI / 6); cs.look(0, up, 0)
    images[`sprites/characters/${name}-${dir}${step === null ? '' : `-walk${step + 1}`}`] = cut(cs.draw(scene), true).url
  }

  // ---- the layout ----
  const pct = ([x, y]) => ({ x: round(x / PX * 100), y: round(y / PY * 100) })
  /** Where a character's sprite stands for a point of the room */
  const stand = (x, z, y = 0) => { const [a, b] = stage.project(x, y, z); return pct([a, b + FOOT]) }
  const O = stage.project(0, 0, 0), X = stage.project(1, 0, 0), Z = stage.project(0, 0, 1)
  const furniture = PIECES.map(p => {
    const name = p.sprite + (p.rot ? '-turned' : ''), s = sprites[name], [a, b] = stage.project(p.x, p.y, p.z)
    return { id: p.id, sprite: name, ...pct([a + s.dx, b + s.dy]) }
  })
  // Back to front: a piece comes after everything it stands in front of and overlaps on screen
  const behind = (a, b) => a.hides[0] - a.hides[3] < b.hides[2] - b.hides[1] && b.hides[0] - b.hides[3] < a.hides[2] - a.hides[1] && (a.hides[2] <= b.hides[0] || a.hides[3] <= b.hides[1])
  const rank = new Map(), left = [...PIECES]
  while (left.length) {
    const free = left.filter(b => !left.some(a => a !== b && behind(a, b))).sort((a, b) => a.x + a.z - b.x - b.z)[0]
    if (!free) throw new Error('two pieces are in front of each other')
    rank.set(free.id, rank.size + 1); left.splice(left.indexOf(free), 1)
  }
  furniture.forEach((f, i) => { f.rank = rank.get(f.id); f.hides = PIECES[i].hides.map(v => round(v)) })
  const rects = PIECES.map(p => p.foot)
  const walls = [[-9, -9, .45, 99], [-9, -9, 99, .85], [W - .3, -9, 99, 99], [-9, D - .3, 99, 99], [21.4, 0, 26, 1.15]]
  // Whoever sits at a console, on a stool or on the sofa is walked round, not through
  const taken = SEATS.filter(s => s.access).map(s => [s.x - .35, s.z - .35, s.x + .35, s.z + .35])
  const crosses = (a, b, pad, solid = [...rects, ...walls, ...taken]) => solid.some(([x0, z0, x1, z1]) => {
    let t0 = 0, t1 = 1
    for (const [p, d, lo, hi] of [[a[0], b[0] - a[0], x0 - pad, x1 + pad], [a[1], b[1] - a[1], z0 - pad, z1 + pad]]) {
      if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue }
      const [m, n] = [(lo - p) / d, (hi - p) / d].sort((q, r) => q - r); t0 = Math.max(t0, m); t1 = Math.min(t1, n)
    }
    return t1 - t0 > 1e-6
  })
  const nodes = AISLES.map((p, i) => ({ id: i ? `W-${i}` : 'W-door', p, to: new Set() }))
  const seats = SEATS.map(s => ({ id: `W-${s.id}`, p: [s.x, s.z], s, to: new Set() }))
  const problems = []
  for (const s of seats) {
    // A seat behind a console is reached from beside it, a stool or the sofa from in front
    const ways = (s.s.access ?? []).filter(q => !crosses(q, q, .18)).map((q, i) => ({ id: `${s.id}-${'ab'[i]}`, p: q, to: new Set([s.id]) }))
    for (const w of ways) { nodes.push(w); s.to.add(w.id) }
  }
  const PAD = .27, link = (a, b) => { a.to.add(b.id); b.to.add(a.id) }
  for (let i = 0; i < nodes.length; i++) {
    if (crosses(nodes[i].p, nodes[i].p, .18)) problems.push(`aisle ${nodes[i].id} (${nodes[i].p}) stands in something`)
    for (let j = 0; j < i; j++) { const [a, b] = [nodes[i], nodes[j]]; if (Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < 7.5 && !crosses(a.p, b.p, PAD)) link(a, b) }
  }
  for (const s of seats) if (!s.s.access) for (const n of nodes) if (Math.hypot(n.p[0] - s.p[0], n.p[1] - s.p[1]) < 4 && !crosses(n.p, s.p, .1)) link(s, n)
  { // Every seat must be reached from the door without passing through another
    const by = new Map([...nodes, ...seats].map(n => [n.id, n])), seen = new Set(['W-door']), todo = ['W-door']
    while (todo.length) for (const id of by.get(todo.pop()).to) if (!seen.has(id)) { seen.add(id); if (!by.get(id).s) todo.push(id) }
    for (const id of by.keys()) if (!seen.has(id)) problems.push(`no way from the door to ${id}`)
    // Aisles that lead nowhere else
    for (const [k, p] of Object.entries(VISITS)) if (crosses(p, p, .1)) problems.push(`${k}: its visitor stands in something`)
    for (const p of QUEUE) if (crosses(p, p, .1)) problems.push(`the queue at ${p} stands in something`)
  }
  const art = (x, y, z) => stage.project(x, y, z).map(v => round(v))
  const layout = {
    stage: { w: PX, h: PY }, character: { w: CHAR_W, h: CHAR_H },
    // x% = ox + ax*x + az*z, y% = oy + b*(x+z): the floor under a character
    floor: { ox: stand(0, 0).x, oy: stand(0, 0).y, ax: round((X[0] - O[0]) / PX * 100, 4), az: round((Z[0] - O[0]) / PX * 100, 4), b: round((X[1] - O[1]) / PY * 100, 4), w: W, d: D },
    sprites: Object.fromEntries(Object.entries(sprites).map(([k, s]) => [k, { w: s.w, h: s.h, ...(s.screens ? { screens: s.screens } : {}), ...(s.tray ? { tray: s.tray } : {}) }])),
    furniture,
    spots: SEATS.map(s => ({ id: s.id, type: s.type, ...stand(s.x, s.z, s.y), face: s.face, ...(s.desk ? { desk: s.desk } : {}), floor: [s.x, s.z] })),
    door: stand(...DOOR),
    visits: Object.fromEntries(Object.entries(VISITS).map(([k, p]) => [k, stand(...p)])),
    queue: QUEUE.map(p => stand(...p)),
    waypoints: [...nodes, ...seats].map(n => ({ id: n.id, ...(n.s ? stand(n.s.x, n.s.z, n.s.y) : stand(...n.p)), connections: [...n.to], ...(n.s ? { seat: true } : {}) })),
    // Fixed to the walls, in art pixels: a top-left corner, then where its right and bottom edges end
    wall: {
      board: [art(BOARD.x, BOARD.y + BOARD.h, .12), art(BOARD.x + BOARD.w, BOARD.y + BOARD.h, .12), art(BOARD.x, BOARD.y, .12)],
      tv: [art(TV.x, TV.y + TV.h, .14), art(TV.x + TV.w, TV.y + TV.h, .14), art(TV.x, TV.y, .14)],
      windows: [[art(0, WINDOW_X.y + WINDOW_X.h, WINDOW_X.z + WINDOW_X.w), art(0, WINDOW_X.y + WINDOW_X.h, WINDOW_X.z), art(0, WINDOW_X.y, WINDOW_X.z + WINDOW_X.w)], [art(WINDOW_Z.x, WINDOW_Z.y + WINDOW_Z.h, 0), art(WINDOW_Z.x + WINDOW_Z.w, WINDOW_Z.y + WINDOW_Z.h, 0), art(WINDOW_Z.x, WINDOW_Z.y, 0)]],
      panes: [6, 3],
      sign: art(.05, SIGN.y + SIGN.h / 2, SIGN.z + SIGN.w / 2), bell: [art(BELL[0], BELL[1] + .72, .2), art(BELL[0], BELL[1] - .1, .2)], beacon: art(DOOR[0], 4.5, .2), extinguisher: [art(.28, EXTINGUISHER[1] + 1.1, EXTINGUISHER[0] + 1.5), art(.28, EXTINGUISHER[1] + .02, EXTINGUISHER[0] + 1.5)], water: [art(25.3, 2.3, .4), art(25.3, 1.76, .4)], counter: art(22.95, 1.16, .5),
    },
  }
  return { images, layout, problems }
}
