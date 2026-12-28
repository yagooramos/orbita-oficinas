/**
 * station.js - the office, a motherboard: what stands where, and what it looks like.
 *
 * Everything is placed in floor units (x runs down to the right on screen, z
 * down to the left, y up). build.mjs draws it and writes where every piece,
 * seat and aisle lands on the picture to src/station.json, so the office's
 * coordinates are never measured by hand.
 */
import { T, seed, R, pick, into, at, box, cyl, ball, ring, halo, lamp, tex, lit, plane, mug, glow, robot, crown, Stage, asGhosts } from './lib.js'

const PI = Math.PI
export const PX = 960, PY = 640, SCALE = 28.2 // the picture in art pixels, art pixels per floor unit
const W = 26, D = 20, H = 5
/** The floor point under a character sits this many art pixels above its sprite's bottom edge */
const FOOT = 7
const CHAR_W = 52, CHAR_H = 56

const C = { board: 0x0f4a32, chip: 0x14181f, chipTop: 0x2a323f, gold: 0xe0b040, pin: 0xe0c060, steel: 0x9aa6b8, white: 0xd8dee8, green: 0x76ff5c, cyan: 0x54e0ff, blue: 0x2a4fb0, purple: 0x6a3fb0, red: 0xff5c5c }

// ---------------------------------------------------------------------------
// The crew
// ---------------------------------------------------------------------------

/** The colour each family of models glows in (names: shared/model-family.mjs FAMILY_NAMES) */
const FAMILIES = { nemotron: 0x76ff5c, glm: 0x4f9dff, kimi: 0xb07cff, minimax: 0xff5c70, qwen: 0xff9a3c, step: 0x3ce8f0, laguna: 0xffe04a, inkling: 0xff86dc, other: 0xe6ecf5 }
export const CREW = {
  captain: { body: 0xd9a432, light: 0xfff0b0, wear: crown },
  ...Object.fromEntries(Object.entries(FAMILIES).flatMap(([name, light]) => [[name, { light }], [`${name}-helper`, { light, small: true }]])),
}
const DIRECTIONS = { 'front-left': 0, 'front-right': PI / 2, 'rear-right': PI, 'rear-left': -PI / 2 }

// ---------------------------------------------------------------------------
// Furniture: name -> how to draw it, standing at its own origin
// ---------------------------------------------------------------------------

/** A chip lying on the board, its pins along the two long sides */
const dip = (w, h, d, c = C.chip) => { box(0, .06, 0, w, h - .06, d, c); const n = Math.floor(w / .4); for (let i = 0; i < n; i++) for (const s of [-1, 1]) box((i - (n - 1) / 2) * w / n, 0, s * (d / 2 + .07), .15, h * .55, .16, C.pin) }
const capacitor = (x, z, r, h, c) => { cyl(x, 0, z, r, h, c, r, 18); cyl(x, h, z, r * .96, .06, C.white, r * .96, 18); box(x, h + .06, z, r * 1.35, .02, .08, 0x6b7383); box(x, h + .06, z, .08, .02, r * 1.35, 0x6b7383) }
// The desk's own frame: it faces +z, whoever works at it sits behind it (-z).
// What is on its two screens is drawn by the office (DeskScreens.tsx)
const PANE = { x: -.72, y: 1.16, z: .12, w: .98, h: .74 }
const FRONT = { x: 0, y: .27, z: .5, w: 1.7, h: .43 }
const console_ = (top = C.chipTop, trim = C.gold) => {
  box(0, .06, .1, 2.3, .8, .72, C.chip); box(0, .86, 0, 2.5, .13, 1.1, top)
  for (let i = 0; i < 6; i++) box((i - 2.5) * .42, 0, .54, .15, .22, .18, C.pin)
  box(0, FRONT.y - .04, .46, FRONT.w + .1, FRONT.h + .08, .06, 0x39404f); box(0, FRONT.y, .48, FRONT.w, FRONT.h, .04, 0x07120d)
  box(0, .79, .5, 2.3, .05, .04, glow(trim, 1.3))
  box(PANE.x, .99, PANE.z, .5, .04, .26, 0x39404f); box(PANE.x, 1, PANE.z - .04, .12, .2, .08, 0x39404f)
  box(PANE.x, PANE.y - .06, PANE.z - .06, PANE.w + .12, PANE.h + .12, .08, 0x39404f); box(PANE.x, PANE.y, PANE.z - .01, PANE.w, PANE.h, .02, 0x07120d)
  box(.5, .99, -.16, .8, .05, .3, 0x4a5466); for (let i = 0; i < 3; i++) box(.24 + i * .26, 1.04, -.16, .18, .02, .2, 0x6b7687)
  mug(1, .99, .22, C.green)
}
const chair = c => { cyl(0, 0, .42, .4, .09, 0x6b7383); cyl(0, .09, .42, .08, .42, 0x6b7383); box(0, .5, .42, 1.02, .14, .8, c); box(0, .64, 0, 1.02, 1, .14, c) }
const SEAT_Y = .64

const DRAW = {
  'console': () => console_(),
  'console-captain': () => { console_(0xf0c04a, 0xfff0b0); for (const s of [-1, 1]) { cyl(s * 1.25, 0, .42, .1, 1.3, C.gold); ball(s * 1.25, 1.36, .42, .13, glow(0xffd05c, 1.4)) } },
  'chair': () => chair(0x2f8f60),
  'chair-captain': () => { chair(0xe0ad3c); box(0, 1.6, 0, .7, .22, .14, 0xe0ad3c) },
  'cpu': () => { box(0, 0, 0, 3.5, .3, 3.5, 0x9ab0a0); box(0, .3, 0, 2.9, .5, 2.9, 0xc9d2da); box(0, .8, 0, 2.1, .16, 2.1, glow(0x5cff7a, .9)); box(0, .97, 0, 1.3, .06, 1.3, glow(0xd8ffc0, 1.2)) },
  'stool': () => { cyl(0, 0, 0, .3, .6, C.blue); cyl(0, .6, 0, .34, .16, C.white) },
  'chip-sofa': () => { at(0, 0, .1, 0, () => dip(4.2, .42, 1.3)); box(0, .4, -.45, 4.2, .75, .36, C.chip); box(0, 1.15, -.45, 4.2, .05, .36, glow(C.gold, .9)); for (let i = 0; i < 3; i++) box((i - 1) * 1.36, .42, .18, 1.28, .14, .94, 0x2f8f60) },
  'chip-table': () => { dip(1.7, .5, 1.3, C.chipTop); box(0, .5, 0, .6, .03, .6, glow(0xffd05c, 1)); mug(.6, .5, .3, C.cyan); mug(-.55, .5, -.35, C.green) },
  'chip': () => { dip(3.1, .75, 1.3); box(-1.2, .75, 0, .28, .02, .28, 0x5a6474); box(.3, .75, 0, 1.5, .02, .1, 0x39404f); box(.1, .75, .25, 1.1, .02, .1, 0x39404f) },
  'battery': () => { cyl(0, 0, 0, 1.3, .3, 0x2a2f3b, 1.3, 28); cyl(0, .3, 0, 1.12, .3, C.white, 1.12, 28); cyl(0, .6, 0, .8, .02, 0xb0b9c6, .8, 28); box(0, .62, 0, .56, .02, .14, 0x6b7383); box(0, .62, 0, .14, .02, .56, 0x6b7383) },
  'capacitor': () => capacitor(0, 0, .55, 2.4, C.blue),
  'capacitors': () => { capacitor(-.38, 0, .34, 1.35, C.blue); capacitor(.38, 0, .34, .95, C.purple) },
  'coil': () => { const o = ring(0, .32, 0, .34, .15, 0xc97a3a); o.rotation.y = .4; for (let i = 0; i < 10; i++) { const a = i * PI / 5, b = ring(Math.cos(a) * .34 * Math.cos(.4), .32 + Math.sin(a) * .34, -Math.cos(a) * .34 * Math.sin(.4), .16, .035, 0xf0a860); b.rotation.set(0, .4 + PI / 2, 0) } box(0, 0, 0, .7, .1, .4, C.chip) },
  'resistors': () => { for (const [x, y, z, c] of [[0, .22, 0, 0xd8c29a], [0, .22, .55, 0x9fc4d8], [0, .62, .28, 0xd8c29a]]) { const o = cyl(0, 0, 0, .2, .72, c, .2, 12); o.position.set(x, y, z); o.rotation.z = PI / 2; [0xb5432e, 0x20263c, C.gold].forEach((b, i) => { const q = cyl(0, 0, 0, .21, .08, b, .21, 12); q.position.set(x - .2 + i * .18, y, z); q.rotation.z = PI / 2 }); if (y < .5) for (const s of [-1, 1]) box(x + s * .44, 0, z, .05, .26, .05, C.steel) } },
  'coffee-off': () => coffee(false), 'coffee-on': () => coffee(true),
  'filing-closed': () => rack(false), 'filing-open': () => rack(true),
  'printer-working': () => printer(C.green), 'printer-broken': () => printer(C.red),
}
const coffee = on => { box(0, 0, 0, .8, .85, .5, 0xc9d2da); box(0, .62, .26, .6, .14, .03, C.chip); box(0, .1, .22, .5, .4, .1, C.chip); box(.2, .67, .28, .08, .05, .02, glow(on ? C.green : 0xffb03c, 1.4)); mug(0, .06, .3, C.green); if (on) box(0, .2, .3, .05, .34, .05, 0x6b3a20) }
/** Drives in a bay: what the office keeps, and the two drawers at the bottom are the ones that open */
const rackRows = (from = 0) => { for (let y = from; y < 6; y++) { box(0, .25 + y * .35, .41, .86, .26, .04, 0x39404f); box(-.2, .34 + y * .35, .44, .4, .07, .03, C.steel); for (let q = 0; q < 2; q++) box(.18 + q * .15, .34 + y * .35, .44, .07, .07, .03, glow(pick([C.green, C.green, 0xffd05c, C.cyan]), 1.3)) } }
const RACK_H = 2.5
const rack = open => { box(0, 0, 0, 1, RACK_H, .8, 0x1b202b); box(0, RACK_H - .08, .41, .9, .06, .03, glow(C.gold, 1.2)); rackRows(3); for (let i = 0; i < 2; i++) { const out = open && i === 1 ? .55 : 0; box(0, .16 + i * .54, .2 + out, .88, .46, .5, C.steel); box(0, .34 + i * .54, .46 + out, .3, .08, .04, C.white); if (out) { box(0, .6 + i * .54, .62, .7, .1, .4, glow(C.green, .9)) } } }
const printer = c => { box(0, 0, 0, 1.2, .7, 1, 0x39404f); box(0, .7, -.1, 1.2, .5, .8, 0xc9d2da); box(0, .55, .56, .9, .06, .34, C.steel); box(0, .62, .5, .7, .02, .3, 0xffffff); box(.36, 1.0, .31, .26, .1, .03, glow(c, 1.4)); box(-.2, .98, .31, .5, .16, .03, C.chip) }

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
function workplace(n, x, z, rot = 0, kind = '') {
  const dx = rot ? 1 : 0, dz = rot ? 0 : 1
  place(`chair-${n}`, kind ? `chair-${kind}` : 'chair', x - dx * 1.62, z - dz * 1.62, CHAIR_FOOT, { rot })
  place(`desk-${n}`, kind ? `console-${kind}` : 'console', x, z, DESK_FOOT, { rot })
  SEATS.push({ id: `spot-${n}`, type: 'desk', x: x - dx * 1.16, z: z - dz * 1.16, y: SEAT_Y, face: rot ? 'front-right' : 'front-left', desk: `desk-${n}`, access: [[-1.75, -1.16], [1.75, -1.16]].map(([a, b]) => rot ? [x + b, z - a] : [x + a, z + b]) })
}
workplace(1, 17.9, 13.6, 0, 'captain')
;[[12.6, 7.5], [9.5, 7.5], [6.4, 7.5], [3.3, 7.5], [12.6, 4], [9.5, 4], [6.4, 4], [3.3, 4]].forEach(([x, z], i) => workplace(i + 2, x, z))
;[[7, 11.4], [7, 14.5], [3.3, 11.4], [3.3, 14.5], [7, 17.6], [3.3, 17.6]].forEach(([x, z], i) => workplace(i + 10, x, z, 1))
workplace(16, 11.3, 18); workplace(17, 14.6, 18)

place('cpu', 'cpu', 13, 12, [-1.75, -1.75, 1.75, 1.75])
;[22.2, 23.3, 24.4].forEach((x, i) => place(`stool-${i + 1}`, 'stool', x, 2.3, [-.3, -.3, .3, .3], { hides: [-.3, -.3, 0, 0] }))
place('sofa', 'chip-sofa', 22.8, 7.6, [-2.15, -.65, 2.15, .75], { hides: [-2.15, -.65, 2.15, -.25] })
place('lounge-table', 'chip-table', 22.8, 10.1, [-.9, -.8, .9, .8])
place('chip', 'chip', 23.9, 13.6, [-1.6, -.8, 1.6, .8])
place('ship-it-poster', 'battery', 23.7, 16.7, [-1.3, -1.3, 1.3, 1.3])
place('plant-1', 'capacitors', 24.9, 5.2, [-.75, -.35, .75, .35])
place('plant-2', 'capacitor', 1, 1, [-.6, -.6, .6, .6])
place('plant-3', 'capacitors', 9, 19.3, [-.75, -.35, .75, .35])
place('plant-4', 'capacitor', 17.3, 5.9, [-.6, -.6, .6, .6])
place('plant-5', 'capacitors', 17.2, 19.3, [-.75, -.35, .75, .35])
place('coil', 'coil', 16.4, 16, [-.4, -.35, .4, .35])
place('resistors', 'resistors', 25.2, 18.8, [-.5, -.3, .5, .8])
place('printer-1', 'printer-working', 20.4, 17.2, [-.6, -.5, .6, .7])
place('filing-1', 'filing-closed', 15, .5, [-.5, -.4, .5, .45])
place('coffee', 'coffee-off', 22.3, .4, [-.4, -.25, .4, .5], { y: 1.16 })

/** Sprites that take the place of another one when something happens (same origin) */
const ALTERNATES = { 'coffee-on': 'coffee', 'filing-open': 'filing-1', 'printer-broken': 'printer-1' }

const at4 = (id, type, x, z, face, y = 0, access) => SEATS.push({ id, type, x, z, y, face, access })
// Room for sixteen more once every console is taken: round the processor, at the bar, on the sofa, by the racks and at the edge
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
/** Where the ones wait for whom there is no place at all: a queue by the port */
const QUEUE = Array.from({ length: 12 }, (_, i) => [20.4 - (i % 4) * 1.05, 3.1 + Math.floor(i / 4) * .95])

/** Where the aisles cross; the walks between them are worked out from what stands in the way */
const AISLES = [DOOR, [19.6, 2.8], [21.4, 2.6], [17, 2.9], [14.9, 2.3], [21.5, 4.6], [23.4, 5], [19.4, 5.2], [15.5, 5.2], [15.5, 9], [19.4, 8.8], [17, 9], [12.6, 9.3], [9.5, 9.4], [6.4, 9.4], [3.3, 9.5], [1.1, 9.4], [1.1, 6], [1.1, 3],
  [1.6, 5.35], [4.85, 5.35], [7.95, 5.35], [11.05, 5.35], [14.3, 5.35], [14.7, 7], [14.7, 4], [9.4, 11.2], [9.4, 13.4], [9.3, 16], [4.7, 9.6], [4.7, 13], [4.7, 16], [4.6, 19.3], [1, 13], [1, 16], [12, 15.4], [15.4, 15.2], [16.7, 17.6], [13, 19.4], [19.6, 11], [20.6, 11.8], [21.7, 12], [21.4, 14.8], [22, 18.9], [20.2, 15], [18.8, 18.9], [22.9, 6.2], [16.2, 10.6], [10.2, 10.1], [17.9, 15.2], [6.8, 19.4], [1.8, 2], [4.85, 1.6], [7.95, 1.6], [11.05, 1.6], [14.2, 1.7]]

// ---------------------------------------------------------------------------
// The board: its floor and everything fixed to it (the backdrop)
// ---------------------------------------------------------------------------

/** The two sticks of memory behind the desks; the task board and the status screen hang on the front one */
const RAM = { x: .5, w: 13.3, h: 3.75 }
const BOARD = { x: 7.4, y: 1.35, w: 3.3, h: 1.9 }, TV = { x: 11.15, y: 1.6, w: 2.2, h: 1.5 }
const SIGN = { z: 16.5, y: 1.3, w: 2.6, h: 1.7 }, BELL = [21.05, 2.3], EXTINGUISHER = [17.4, .3]
const FAN = { x: 23.3, y: 3.15, z: .02, r: 1.25 }
/** The copper lines a bit runs along now and then (RoomLife.tsx), in floor units */
const TRACES = []

function hull(night) {
  // The slab, with a tongue at the back for the memory and the heat sink
  box(W / 2, -.7, D / 2, W, .7, D, C.board); box(9.3, -.7, -1.25, 18.6, .7, 2.5, C.board)
  for (let i = 0; i < 26; i++) box(.5 + i, -.5, D + .03, .6, .42, .05, C.gold)
  for (let i = 0; i < 4; i++) box(W + .03, -.5, 2 + i * 5, .05, .4, 2, C.steel)
  TRACES.length = 0
  const copper = (x0, z0, w, d, lines) => {
    const f = plane(x0 + w / 2, .01, z0 + d / 2, w, d, 0, new T.MeshLambertMaterial({ map: tex(w, d, (k, a, b) => {
      const dot = (x, y, r, c) => { k.fillStyle = c; k.beginPath(); k.arc(x, y, r, 0, 7); k.fill() }
      k.fillStyle = '#1c7a50'; k.fillRect(0, 0, a, b)
      for (let i = 0; i < a * b / 600; i++) { k.fillStyle = pick(['#1f8357', '#187048']); k.fillRect(Math.floor(R(0, a)), Math.floor(R(0, b)), Math.ceil(R(0, 5)), Math.ceil(R(0, 4))) }
      k.lineWidth = 3
      for (let i = 0; i < lines; i++) {
        let x = Math.round(R(0, a / 12)) * 12, y = Math.round(R(0, b / 12)) * 12
        const c = pick(['#2fae72', '#38c281', '#d9b14a', '#2fae72']), l = R(40, 130), s = pick([-1, 1]), way = [[x, y]]
        if (R() < .5) { way.push([x += l * s, y], [x += 14 * s, y += 14], [x, y += l * .5]) } else way.push([x, y += l * s], [x += 14, y += 14 * s])
        k.strokeStyle = c; k.beginPath(); way.forEach((p, q) => q ? k.lineTo(...p) : k.moveTo(...p)); k.stroke()
        dot(x, y, 5, '#f0cf6a'); dot(x, y, 2, '#0c3a2a')
        if (way.every(([p, q]) => p > 0 && p < a && q > 0 && q < b)) TRACES.push(way.map(([p, q]) => [x0 + p / 24, z0 + q / 24]))
      }
      if (x0 || z0) return
      // The processor's socket, and the way in from the port
      k.fillStyle = '#145c3c'; k.fillRect(9.2 * 24, 8.2 * 24, 7.6 * 24, 7.6 * 24)
      for (let i = 0; i < 18; i++) for (const y of [8.3, 15.5]) { k.fillStyle = '#f0cf6a'; k.fillRect(9.4 * 24 + i * 10, y * 24, 5, 5) }
      k.fillStyle = '#76ff5c'; for (let i = 0; i < 3; i++) { k.globalAlpha = .8 - i * .22; k.beginPath(); k.moveTo(19.1 * 24, (1.5 + i * .5) * 24); k.lineTo(20.1 * 24, (1.5 + i * .5) * 24); k.lineTo(19.6 * 24, (1.85 + i * .5) * 24); k.fill() } k.globalAlpha = 1
    }) }))
    f.rotation.x = -PI / 2
  }
  copper(0, 0, W, D, 95); copper(0, -2.5, 18.6, 2.5, 9)
  // The memory
  ;[[-1.7, .55, 0x1a4fae, C.green], [-.06, 0, 0x123f8a, C.cyan]].forEach(([z, more, c, light]) => at(RAM.x + RAM.w / 2, 0, z, 0, () => {
    box(0, 0, 0, RAM.w + .4, .3, .34, C.chip); box(0, .25, 0, RAM.w, RAM.h - .4 + more, .16, c)
    for (let i = 0; i < 10; i++) box((i - 4.5) * 1.3, 1.1, .11, 1, 1.7 + more, .1, C.chip)
    for (let i = 0; i < 40; i++) box((i - 19.5) * .32, .3, .1, .18, .3, .03, C.gold)
    box(0, RAM.h - .15 + more, 0, RAM.w, .16, .24, glow(light, 1.3))
  }))
  // The heat sink, behind the drives
  at(16.4, 0, -1.3, 0, () => { box(0, 0, 0, 3.8, .5, 2, C.steel); for (let i = 0; i < 11; i++) box(-1.75 + i * .35, .5, 0, .14, 3.3, 2, 0xb9c4d4) })
  // The task board: three columns, as src/taskBoard.ts COLUMNS splits them
  box(BOARD.x + BOARD.w / 2, BOARD.y - .1, .06, BOARD.w + .2, BOARD.h + .36, .12, C.steel)
  plane(BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h / 2, .13, BOARD.w, BOARD.h, 0, lit(tex(BOARD.w, BOARD.h, (k, a, b) => { k.fillStyle = night ? '#a9c8b8' : '#dff5e8'; k.fillRect(0, 0, a, b); k.fillStyle = '#6fa88c'; k.fillRect(a * .29, 0, 2, b); k.fillRect(a * .69, 0, 2, b) }, 30)))
  ;[[0, .29, '#ffb03c'], [.29, .4, '#54b8ff'], [.69, .31, '#3fd07f']].forEach(([a, w, c]) => box(BOARD.x + BOARD.w * (a + w / 2), BOARD.y + BOARD.h + .04, .13, BOARD.w * w - .1, .12, .04, glow(c, 1.1)))
  // The status screen
  box(TV.x + TV.w / 2, TV.y - .1, .06, TV.w + .2, TV.h + .2, .14, 0x39404f); plane(TV.x + TV.w / 2, TV.y + TV.h / 2, .14, TV.w, TV.h, 0, lit(tex(1, 1, (k, a, b) => { k.fillStyle = '#0b1220'; k.fillRect(0, 0, a, b) })))
  for (const x of [16.1, 17.2]) at(x, 0, .5, 0, () => { box(0, 0, 0, 1, RACK_H, .8, 0x1b202b); rackRows() })
  // The port everybody comes in by, in its metal plate
  box(19.9, 0, -.05, 3.3, 4.4, .2, C.steel)
  at(DOOR[0], 0, .12, 0, () => { box(0, 0, 0, 2.2, 3.7, .25, C.chip); for (let i = 0; i < 5; i++) box(-.8 + i * .4, 3.35, .15, .16, .25, .05, C.gold); box(-.43, .1, .1, .84, 3.1, .22, 0xc9d2da); box(.43, .1, .1, .84, 3.1, .22, 0xc9d2da); box(0, 3.75, .1, 1.3, .17, .2, glow(C.green, 1.3)); for (const a of [-.43, .43]) box(a, 1.9, .2, .46, .6, .05, glow(C.green, .8)); halo(0, 3.8, .3, 1.7, C.green, .5) })
  at(BELL[0], BELL[1], .2, 0, () => { box(0, .62, -.1, .12, .1, .3, C.chip); cyl(0, .1, 0, .24, .42, 0xe0a93c, .12, 12); cyl(0, .02, 0, .3, .1, 0xc98f2c, .26, 12); ball(0, 0, 0, .08, 0x8a5f1c) })
  // The fan. Its blades turn in RoomLife.tsx; these are the ones it covers
  at(FAN.x, 0, -.5, 0, () => { box(0, 0, 0, 3.1, FAN.y + FAN.r + .3, .96, 0x1b202b) })
  { const o = cyl(0, 0, 0, FAN.r, .1, 0x0c1016, FAN.r, 28); o.rotation.x = PI / 2; o.position.set(FAN.x, FAN.y, FAN.z)
    for (let i = 0; i < 7; i++) { const b = box(0, 0, 0, FAN.r * .8, .36, .06, 0x3f4a5c); b.position.set(FAN.x + Math.cos(i * .9) * FAN.r * .5, FAN.y + Math.sin(i * .9) * FAN.r * .5, FAN.z + .06); b.rotation.z = i * .9 + .4 }
    ring(FAN.x, FAN.y, FAN.z + .08, FAN.r + .02, .09, glow(C.green, 1.5)).castShadow = false
    const hub = cyl(0, 0, 0, .3, .16, glow(C.green, 1.2), .3, 16); hub.rotation.x = PI / 2; hub.position.set(FAN.x, FAN.y, FAN.z + .1) }
  // The bar: the coffee machine is a sprite, the rest is built in
  at(23.6, 0, .4, 0, () => {
    box(0, 0, 0, 4.4, 1.05, .75, C.chip); box(0, 1.05, 0, 4.5, .11, .9, C.chipTop); box(0, .72, .39, 4.2, .06, .03, glow(C.gold, 1.2)); for (let i = 0; i < 10; i++) box(-2 + i * .44, 0, .42, .16, .4, .14, C.pin)
    for (let i = 0; i < 5; i++) mug(-.55 + i * .26, 1.16, .2, pick([C.green, 0xf2ede4, 0xffd05c, C.cyan]))
    box(1.7, 1.16, 0, .5, .6, .5, 0xc9d2da); box(1.7, 1.4, .26, .3, .14, .03, C.chip); cyl(1.7, 1.76, 0, .2, .55, new T.MeshLambertMaterial({ color: 0x7fd0ff, emissive: 0x3c9fff, emissiveIntensity: .5 }), .2, 12)
  })
  // On posts at the left edge: the sign (a sprite) and the fire extinguisher
  for (const z of [SIGN.z + .3, SIGN.z + SIGN.w - .3]) box(.02, 0, z, .12, SIGN.y + .2, .16, C.gold)
  at(0, EXTINGUISHER[1], EXTINGUISHER[0] + 1.5, PI / 2, () => { box(0, -.3, .02, .5, 1.5, .08, C.white); cyl(0, .1, .28, .2, .8, 0xe0392f, .18, 12); cyl(0, .9, .28, .08, .16, 0x20263c); box(.12, 1, .3, .26, .07, .1, 0x20263c) })
  // Lights along the front edge, and in the air
  ;[C.red, C.green, 0xffd05c, C.cyan, C.green, C.red, 0xffd05c, C.cyan, C.green].forEach((c, i) => { box(3 + i * 2.6, 0, 19.75, .45, .14, .24, glow(c, 1.3)); halo(3 + i * 2.6, .2, 19.75, 1.1, c, .5) })
  halo(13, 1.6, 12, 7, 0x5cff7a, .5); lamp(13, 2, 12, C.green, 24, 10); halo(FAN.x, FAN.y, .6, 4.4, C.green, .3)
}

function lights(scene, night, tx = W / 2, tz = D / 2, reach = 24) {
  scene.add(new T.HemisphereLight(night ? 0x9fd8c8 : 0xd8ffe8, night ? 0x1c4a40 : 0x2a6a50, night ? .95 : 1.8))
  const l = new T.DirectionalLight(night ? 0xa9e8ff : 0xe8fff0, night ? .6 : 1.75)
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
    for (const [x, z] of [[4, 5], [12, 4], [21, 4], [5, 14], [13, 16], [22, 13]]) lamp(x, 4.4, z, 0xd8ffe8, night ? 4 : 5, 9)
    const pieces = PIECES.map(p => at(p.x, p.y, p.z, p.rot ? PI / 2 : 0, DRAW[p.sprite]))
    images[`rooms/office-${night ? 'night' : 'day'}`] = asGhosts(pieces, ghosts => cut(stage.draw(scene, night ? ['#020807', '#06201a'] : ['#04120f', '#0c3a2a'], ghosts), true)).url
  }
  // Furniture: each kind drawn once per way it faces, on its own small stage
  const small = new Stage(200, 220, SCALE), sprites = {}
  const kinds = new Map()
  for (const p of PIECES) kinds.set(p.sprite + (p.rot ? '-turned' : ''), [p.sprite, p.rot])
  for (const [alt, id] of Object.entries(ALTERNATES)) kinds.set(alt, [alt, PIECES.find(p => p.id === id).rot])
  for (const [name, [sprite, rot]] of kinds) {
    seed(sprite.length * 7 + 3)
    const scene = new T.Scene(), g = new T.Group(); scene.add(g); lights(scene, false, 0, 0, 5); into(g); lamp(1.5, 4.4, 2, 0xd8ffe8, 6, 9)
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
    at(0, 0, 0, PI / 2, () => { box(0, 0, .05, SIGN.w, SIGN.h, .1, C.steel); plane(0, SIGN.h / 2, .11, SIGN.w - .16, SIGN.h - .16, 0, lit(tex(SIGN.w - .16, SIGN.h - .16, (k, a, b) => { k.fillStyle = '#20263c'; k.fillRect(0, 0, a, b); k.fillStyle = '#e0b040'; k.fillRect(0, 0, a, 4); k.fillStyle = '#76ff5c'; k.fillRect(5, 11, a * .42, 3); k.fillRect(5, 18, a * .34, 3); k.fillStyle = '#8d9ac0'; k.fillRect(5, 26, a * .4, 2); k.fillRect(5, 31, a * .25, 2) }))) })
    small.look(0, 1, 0); const c = cut(small.draw(scene)); images['sprites/station/days-sign'] = c.url; sprites['days-sign'] = { w: c.w, h: c.h } }
  // The crew
  const cs = new Stage(CHAR_W, CHAR_H, SCALE)
  for (const [name, who] of Object.entries(CREW)) for (const [dir, rot] of Object.entries(DIRECTIONS)) for (const step of [null, 0, 1, 2, 3]) {
    const scene = new T.Scene(), g = new T.Group(); scene.add(g); lights(scene, false, 0, 0, 5); into(g)
    at(0, 0, 0, rot, () => robot({ ...who, step }))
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
    // Fixed to the room, in art pixels: a top-left corner, then where its right and bottom edges end
    wall: {
      board: [art(BOARD.x, BOARD.y + BOARD.h, .12), art(BOARD.x + BOARD.w, BOARD.y + BOARD.h, .12), art(BOARD.x, BOARD.y, .12)],
      tv: [art(TV.x, TV.y + TV.h, .14), art(TV.x + TV.w, TV.y + TV.h, .14), art(TV.x, TV.y, .14)],
      // The fan's middle, then the ends of its width and its height; and the copper lines
      fan: [art(FAN.x, FAN.y, FAN.z + .1), art(FAN.x + FAN.r, FAN.y, FAN.z + .1), art(FAN.x, FAN.y + FAN.r, FAN.z + .1)],
      traces: TRACES.filter(t => Math.hypot(t[0][0] - t.at(-1)[0], t[0][1] - t.at(-1)[1]) > 3).slice(0, 26).map(t => t.map(([x, z]) => art(x, 0, z))),
      sign: art(.05, SIGN.y + SIGN.h / 2, SIGN.z + SIGN.w / 2), bell: [art(BELL[0], BELL[1] + .72, .2), art(BELL[0], BELL[1] - .1, .2)], beacon: art(DOOR[0], 4.55, .2), extinguisher: [art(.28, EXTINGUISHER[1] + 1.1, EXTINGUISHER[0] + 1.5), art(.28, EXTINGUISHER[1] + .02, EXTINGUISHER[0] + 1.5)], water: [art(25.3, 2.3, .4), art(25.3, 1.76, .4)], counter: art(22.95, 1.16, .5),
    },
  }
  return { images, layout, problems }
}
