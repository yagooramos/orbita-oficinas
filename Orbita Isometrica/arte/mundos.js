/**
 * mundos.js - las 18 bases temáticas, redibujadas en el formato de las oficinas originales.
 *
 * Unidades de suelo: x baja hacia la derecha de la pantalla, z hacia la izquierda, y sube.
 * La sala mide 26 x 20, igual que la Estación Claude y la Placa NVIDIA, y se ve con la
 * misma cámara. Cada mundo define suelo, bordes, luces y once muebles.
 */
import { T, seed, R, pick, into, at, box, cyl, ball, ring, bush, glow, mat, tex, lamp, halo, clear, lit, plane, Stage } from './lib.js'
import * as F from './formas.js'
const { PI, U, rod, rock, rocks, spike, crystal, cluster, palm, tree, acacia, branchCoral, fanCoral, tubeCoral, kelp, shell, mushroom, column, lantern, post, paper, books, shelf, flowers, grass, vine, lotus, cloud, planks, tiles, dabs, patches, slabs, frame, disc } = F
const PX = 960, PY = 640, SCALE = 28.2, W = 26, D = 20, FOOT = 7

// --- Bordes ----------------------------------------------------------------
/** Recorre las dos paredes del fondo. Dentro, +z mira a la sala */
const back = (step, fn, from = .2) => {
  for (let i = 0, p = from + step / 2; p < W; p += step, i++) at(p, 0, 0, 0, () => fn(i, p / W, 'x', W - p))
  for (let i = 0, p = from + step / 2; p < D; p += step, i++) at(0, 0, p, PI / 2, () => fn(i, p / D, 'z', D - p))
}
/** Recorre los dos cantos delanteros. Dentro, +z mira hacia fuera. `deep` es cuánto puede colgar */
const front = (step, fn) => {
  for (let i = 0, p = step / 2; p < W; p += step, i++) at(p, 0, D, 0, () => fn(i, Math.min(3, .7 + (W - p) * .5), 'x'))
  for (let i = 0, p = step / 2; p < D; p += step, i++) at(W, 0, p, PI / 2, () => fn(i, Math.min(3, .7 + (D - p) * .5), 'z'))
}
const slab = (c, edge, h = .6) => { box(W / 2, -h, D / 2, W, h - .02, D, c); box(W / 2, -.12, D + .03, W + .1, .13, .1, edge); box(W + .03, -.12, D / 2, .1, .13, D + .1, edge) }
/** Rocas que asoman por debajo, para que la base parezca una isla */
const under = (cs, s = 1) => front(1.05, (i, deep) => { const h = Math.min(deep, R(.5, 1.5) * s) - .1; rod([R(-.2, .2), -.15, -.35], [R(-.2, .2), -h, -.7], R(.6, .85), pick(cs), R(.15, .4), 6) })
const rail = (c, gold, h = 1.15, step = 2.6) => {
  back(step, () => { box(-step / 2, 0, 0, .24, h + .22, .24, c); box(-step / 2, h + .22, 0, .32, .14, .32, gold); box(0, h - .08, 0, step, .13, .15, c); box(0, h * .5, 0, step, .1, .12, c); for (const x of [-.65, 0, .65]) box(x, h * .5, 0, .09, h * .45, .09, c) }, 0)
}
const wall = (h, m, cap, t = .34) => { box(W / 2, 0, -t / 2, W + t, h, t, m); box(-t / 2, 0, D / 2, t, h, D, m); box(W / 2, h, -t / 2, W + t + .1, .14, t + .14, cap); box(-t / 2, h, D / 2, t + .14, .14, D + .06, cap) }
const brick = (cs, line, w = 26, h = 13) => { const mk = l => new T.MeshLambertMaterial({ map: tex(l, 4, (k, a, b) => tiles(k, a, b, w, h, cs, line, null, w / 2)) }); return [mk(W), mk(D)] }
/** Pared con textura en la cara que mira a la sala */
const skin = (h, [mx, mz]) => { const a = plane(W / 2, h / 2, .02, W, h, 0, mx), b = plane(.02, h / 2, D / 2, D, h, PI / 2, mz); for (const [m] of [[mx], [mz]]) { m.map.repeat.set(1, h / 4); m.map.needsUpdate = true } return [a, b] }

// --- Muebles comunes: cambian de material y de adorno --------------------------
const PANE = { x: -.78, y: 1.12, z: .12, w: .92, h: .74 }
const FRONTAL = { x: 0, y: .2, z: .5, w: 1.5, h: .46 }
function desk(o) {
  const { top, side, dark, trim, legs = 'panel' } = o
  box(0, .84, 0, 2.5, .16, 1.1, top); box(0, .8, .54, 2.5, .07, .05, glow(trim, .95))
  if (legs === 'panel') { box(0, 0, 0, 2.3, .82, .86, side); box(FRONTAL.x, FRONTAL.y - .05, .45, FRONTAL.w + .14, FRONTAL.h + .1, .04, dark) }
  if (legs === 'stone') { box(0, .1, 0, 2, .72, .84, side); for (const s of [-1, 1]) { rock(s * .98, 0, .22, .42, side); rock(s * .95, 0, -.25, .42, dark) } box(FRONTAL.x, FRONTAL.y - .05, .45, FRONTAL.w + .1, FRONTAL.h + .1, .05, dark) }
  if (legs === 'post') { box(0, .18, 0, 2, .66, .74, side); for (const x of [-1.08, 1.08]) for (const z of [-.38, .38]) box(x, 0, z, .24, .84, .24, dark); box(FRONTAL.x, FRONTAL.y - .05, .4, FRONTAL.w + .1, FRONTAL.h + .1, .05, dark) }
  box(PANE.x, 1, PANE.z, .6, .1, .16, dark)
  for (const s of [-1, 1]) box(PANE.x + s * (PANE.w / 2 + .03), 1.06, PANE.z, .06, PANE.h + .1, .08, o.frame ?? top)
  box(PANE.x, PANE.y + PANE.h, PANE.z, PANE.w + .12, .07, .08, o.frame ?? top)
  box(PANE.x, PANE.y, PANE.z - .02, PANE.w, PANE.h, .03, glow(dark, .25))
  box(-.1, 1, -.2, .74, .04, .28, dark); box(.42, 1, .1, .3, .02, .36, 0xf4ecd6)
  at(.95, 1, .05, 0, o.deco ?? (() => {}))
}
const seats = {
  chair: (c, d) => { for (const x of [-.4, .4]) for (const z of [.08, .76]) box(x, 0, z, .12, .5, .12, d); box(0, .5, .42, 1.02, .14, .84, c); box(0, .64, 0, 1.02, .95, .14, c); box(0, 1.5, 0, 1.1, .12, .2, d) },
  stump: (c, d) => { cyl(0, 0, .42, .5, .54, d, .44, 10); cyl(0, .54, .42, .44, .08, c, .44, 10); box(0, .5, 0, .84, .86, .16, d); ball(-.3, 1.36, 0, .18, 0x5bb04a); ball(.24, 1.4, 0, .22, 0x3f8f3c) },
  block: (c, d) => { box(0, 0, .42, .92, .5, .8, d); box(0, .5, .42, 1, .12, .88, c); box(0, .62, 0, 1, .8, .2, d); rock(-.28, 1.3, 0, .2, c); rock(.25, 1.28, 0, .24, d) },
  cushion: (c, d) => { box(0, 0, .42, 1.04, .32, .9, d); ball(0, .46, .42, .52, c, .34, 2); box(0, .3, -.02, 1.02, 1, .16, c); box(0, 1.3, -.02, 1.08, .08, .2, d) },
  shell: (c, d) => { cyl(0, 0, .42, .3, .44, d, .46, 10); cyl(0, .44, .42, .52, .16, c, .5, 14); for (let i = 0; i < 7; i++) { const a = PI * (.12 + i / 6 * .76); rod([0, .5, .02], [Math.cos(a) * .58, .56 + Math.sin(a) * .95, -.06], .07, i % 2 ? c : d, .15, 6) } },
}
const sofa = (c, d, c2) => { box(0, 0, .1, 4.2, .4, 1.3, d); box(0, .36, -.45, 4.2, .78, .34, d); for (const s of [-1, 1]) box(s * 2.02, 0, .1, .28, .8, 1.34, d); for (let i = 0; i < 3; i++) { box((i - 1) * 1.2, .4, .18, 1.14, .18, .98, c); box((i - 1) * 1.2, .58, -.24, 1.08, .5, .14, c2 ?? c) } }
const low = (c, d, g) => { cyl(0, 0, 0, .5, .4, d, .34, 10); cyl(0, .4, 0, .95, .12, c, .95, 20); cyl(0, .52, 0, .3, .03, glow(g, 1), .3, 12); cyl(.5, .52, .3, .1, .16, g, .12, 8); cyl(-.52, .52, -.2, .1, .16, 0xf4ecd6, .12, 8) }

// --- Los mundos ------------------------------------------------------------
const M = window.MUNDOS = {}
const wood = { top: 0xb9743c, side: 0x8a4f2a, dark: 0x4a2a1c }

M[0] = { // Copa de la ceiba
  trim: 0x9be84f, air: [0xfff4d8, 0x6f8a62], glows: [[13, 11, 0xffd36a]],
  floor: (k, a, b) => { planks(k, a, b, ['#b56a35', '#c17740', '#a9602f', '#bb7039'], '#6f3a1f', 20); for (let i = 0; i < 46; i++) { k.fillStyle = pick(['#5fae3f', '#7cc44c', '#3f8c37']); const e = R() < .5; k.fillRect(e ? R(0, a) : R(0, 26), e ? R(0, 20) : R(0, b), R(5, 16), R(3, 7)) } },
  walls: () => {
    slab(0x7a4326, 0xd89a4e)
    rail(0x8a4f28, 0xe5ad4f)
    for (const [x, z, h, r] of [[.1, .1, 3.7, 1.5], [6.6, -.3, 3.1, 1.25], [13.2, -.3, 3.3, 1.35], [19.8, -.3, 2.9, 1.2], [25.6, -.2, 2.7, 1.1], [-.3, 6.4, 3.1, 1.3], [-.3, 12.9, 3.3, 1.3], [-.2, 19.3, 2.6, 1.1]]) at(x, 0, z, 0, () => { tree(h, 0x6f4426, [0x4fae34, 0x78cf3f, 0x2f8a34, 0x9be24a], r, 12, .34); for (let i = 0; i < 3; i++) vine(R(-1, 1), h - .4, R(.2, .8), R(1, 1.9)) })
  },
  rim: () => { front(1.3, (i, deep) => { rod([-.3, -.3, -.2], [.1, -Math.min(deep, 1.4), -1], .13, 0x8a4f28); if (i % 2) vine(R(-.4, .4), -.05, .1, Math.min(deep, R(.5, 1.8))); else box(0, -.02, 0, .22, .42, .22, 0x8a4f28) }) },
  desk: { ...wood, trim: 0x9be84f, legs: 'stone', side: 0x7d4a28, deco: () => { flowers(0, 0, .16, [0xff5a4a, 0xff8a3d], 4); grass(0, -.1, .2, [0x5fbf3f, 0x86d84c], 6) } }, seat: ['stump', 0xd9a05c, 0x7d4a28], sofa: [0x6fbf4a, 0x7d4a28, 0x8fd65a], low: [0xc98a4c, 0x6f4426, 0xffc94a],
  hito: () => { for (let i = 0; i < 4; i++) box(0, i * .62, 0, 3.6 - i * .82, .62, 3.6 - i * .82, i % 2 ? 0xb9ad86 : 0xa39a78); for (let i = 0; i < 10; i++) box(0, 0, 1.95 - i * .16, .95, .25 + i * .24, .2, 0xd2c69c); box(0, 2.48, 0, .95, .8, .95, 0xb9ad86); box(0, 2.5, .46, .4, .58, .1, 0x2a2f2a); box(0, 3.28, 0, 1.15, .16, 1.15, 0xd2c69c); for (const [x, z] of [[-1.7, 1.2], [1.6, .4], [-.9, 1.5], [1.2, 1.5]]) bush(x, .3, z, .32, [0x4fae34, 0x86d84c], 4); vine(1.2, 1.7, .9, 1.2); vine(-1.1, 1.7, 1, 1) },
  grande: () => { palm(3.3, .4, false); bush(0, .2, 0, .6, [0x4fae34, 0x78cf3f], 5) },
  chico: () => { grass(0, 0, .5, [0x4fae34, 0x86d84c, 0x2f8a34], 14); for (const [x, z, h] of [[0, 0, 1.3], [-.35, .2, .95], [.35, .1, 1.1]]) { rod([x, 0, z], [x, h, z], .05, 0x3c8a3e); for (let i = 0; i < 4; i++) box(x + (i % 2 ? .12 : -.12), h - .15 - i * .17, z, .24, .13, .13, i % 2 ? 0xffa03c : 0xff4f3d) } },
  luz: () => post(1.5, 0x8a4f28, 0xffd36a, 0x5a3420),
}
M[1] = { // Concha de coral
  trim: 0xffb3d4, air: [0xf4fdff, 0x8a9ac0], glows: [[13, 11, 0x9ff2ff]],
  floor: (k, a, b) => { dabs(k, a, b, '#f0d3a0', ['#f6dfb2', '#e6c48c', '#f9e8c2', '#dfba82'], 2200, 2, 9); for (let j = 14; j < b; j += 34) { k.strokeStyle = '#dcb67e'; k.lineWidth = 2; k.beginPath(); for (let i = 0; i <= a; i += 8) k.lineTo(i, j + Math.sin(i / 26 + j) * 5); k.stroke() } for (let i = 0; i < 26; i++) { k.fillStyle = pick(['#ff9fbd', '#fff4e2', '#ff8f66']); k.fillRect(R(10, a), R(10, b), 5, 4) } },
  walls: () => {
    slab(0xd98aa8, 0xffc9dc)
    back(1.45, i => { ball(0, .1, -.1, .82, i % 2 ? 0xf3a3c0 : 0xffc2d6, .95, 2); ball(0, .55, .05, .3, 0xffe3ec, .8, 1) })
    at(1.7, 0, 1.7, PI / 4, () => shell(2.9, 0xffa9c8, 0xffd3e2))
    const cs = [0xff5f7a, 0x36c6b8, 0xff9a4a, 0xb56cf0, 0xffd15a]
    for (const [x, z, s] of [[6, .2, 0], [9.6, .1, 1], [13.6, .2, 2], [17.8, .1, 0], [21.6, .2, 1], [25, .2, 2], [.2, 6, 1], [.1, 9.6, 2], [.2, 13.4, 0], [.1, 17, 1], [.2, 19.4, 2]]) at(x, .3, z, R(-.4, .8), () => s === 0 ? branchCoral(pick(cs), R(1.9, 2.5), 5) : s === 1 ? fanCoral(pick(cs), R(1.7, 2.3)) : tubeCoral(pick(cs), R(1.3, 1.9), 7))
  },
  rim: () => { front(1.3, (i, deep) => { ball(0, -.35, -.2, .78, i % 2 ? 0xf3a3c0 : 0xffc2d6, .85, 2); if (i % 3 === 1) at(0, .02, -.1, 0, () => branchCoral(pick([0xff5f7a, 0x36c6b8, 0xff9a4a]), .8, 3)) }) },
  desk: { top: 0xffd3e2, side: 0xe88fb0, dark: 0x6b3560, trim: 0x8ff5ff, legs: 'stone', deco: () => { at(0, 0, -.05, 0, () => shell(.36, 0xffa9c8, 0xffe3ec)) } }, seat: ['shell', 0xffc2d6, 0xe07fa4], sofa: [0x7fe0dc, 0xe88fb0, 0xffe3ec], low: [0xffe3ec, 0xe07fa4, 0x7ff0ff],
  hito: () => { cyl(0, 0, 0, 1.85, .4, 0xe6c48c, 1.6, 14); at(0, .35, .1, 0, () => shell(1.85, 0xb38cf5, 0xe0ccff)); for (const a of [.4, 2.4, 4.4]) at(Math.cos(a) * 1.5, .2, Math.sin(a) * 1.4, 0, () => branchCoral(pick([0xff5f7a, 0xff9a4a]), .9, 3)) },
  grande: () => { rocks(0, 0, .5, [0xcaa27a, 0xb58b68]); branchCoral(0xff5f7a, 2.7, 6) },
  chico: () => { tubeCoral(0xb56cf0, .9, 5); for (let i = 0; i < 5; i++) { const a = i * 2 * PI / 5; rod([.55, .1, .4], [.55 + Math.cos(a) * .32, .06, .4 + Math.sin(a) * .32], .1, 0xff8a4a, .04, 5) } },
  luz: () => { rocks(0, 0, .4, [0xe6c48c, 0xd9b27a], 3); rod([0, 0, 0], [.1, 1.5, 0], .1, 0xf3a3c0, .07); ball(.1, 1.8, 0, .36, glow(0xa8fbff, 1), 1, 2) },
}
const teal = { top: 0x4f9c96, side: 0x2f6f70, dark: 0x173c48 }
M[2] = { // Santuario sumergido
  trim: 0x5ff5ff, air: [0xd6f6ff, 0x4f6a9c], glows: [[13, 11, 0x3fd8ff]],
  floor: (k, a, b) => { slabs(k, a, b, ['#38716f', '#3f7c78', '#316563', '#46857f'], '#1d454a', 60, 2.4); frame(k, a, b, 26, 9, '#d59a43'); frame(k, a, b, 26, 3, '#7a4a24'); disc(k, 13, 11, 4.4, '#d59a43', 5); disc(k, 13, 11, 3.9, '#5fe3e6', 2); for (let i = 0; i < 12; i++) { const t = i * PI / 6; k.fillStyle = '#d59a43'; k.fillRect((13 + Math.cos(t) * 4.15) * U - 4, (11 + Math.sin(t) * 4.15) * U - 4, 8, 8) } },
  walls: () => {
    slab(0x245a5e, 0xd59a43)
    const br = brick(['#2f6a6b', '#377674', '#295f61'], '#16393f', 34, 17); wall(1.5, 0x2a6163, 0x5aa39b); skin(1.5, br)
    back(4.3, (i, t, s) => { column(0, 0, R() < .25 ? 1.9 : 3.3, .3, 0x5aa39b, 0xe0a549); if (i % 2) { cyl(1.9, .82, .1, .42, .1, 0xe0a549, .42, 8).rotation.x = PI / 2; at(1.9, .5, .12, 0, () => { box(0, 0, 0, .1, .7, .06, glow(0x5ff5ff, 1.2)); box(0, .44, 0, .5, .08, .06, glow(0x5ff5ff, 1.2)) }) } }, 0)
    for (const [x, z] of [[4, .6], [11, .7], [20.6, .6], [.6, 5], [.7, 14.6]]) at(x, 0, z, 0, () => kelp(R(1.6, 2.6)))
  },
  rim: () => { front(2.6, i => { box(0, -.02, -.1, .7, .3, .5, 0x3f7c78); box(0, .02, .12, .22, .2, .06, glow(0x5ff5ff, 1.1)) }); under([0x245a5e, 0x1d4a52], .8) },
  desk: { ...teal, trim: 0x5ff5ff, legs: 'stone', frame: 0xe0a549, deco: () => { kelp(.8, [0x4fd08a, 0x36a876], 3); ball(.25, .1, .2, .09, 0xff8fb0) } }, seat: ['block', 0x5aa39b, 0x2f6f70], sofa: [0x57c7c9, 0x2a6163, 0x8ae6e0], low: [0x5aa39b, 0x245a5e, 0x5ff5ff],
  hito: () => { cyl(0, 0, 0, 1.9, .35, 0x2f6f70, 1.8, 8); cyl(0, .35, 0, 1.4, .3, 0x4f9c96, 1.3, 8); cyl(0, .65, 0, .6, .5, 0x2f6f70, .45, 8); rod([0, 1, 0], [0, 4, 0], .1, 0xe0a549); rod([-.62, 3.05, 0], [.62, 3.05, 0], .1, 0xe0a549); for (const x of [-.62, 0, .62]) { rod([x, 3.05, 0], [x, x ? 3.95 : 4.4, 0], .09, 0xe0a549); spike(x, x ? 3.9 : 4.3, 0, .18, .42, 0xffd98a) } ball(0, 2.1, 0, .34, glow(0x5ff5ff, 1.3), 1, 2); ring(0, 2.1, 0, .6, .05, glow(0x5ff5ff, 1)).rotation.x = PI / 2 },
  grande: () => { rocks(0, 0, .5, [0x2f6f70, 0x3f7c78]); kelp(3.6, undefined, 6) },
  chico: () => { cyl(0, 0, 0, .32, .2, 0xd59a43, .4, 10); ball(0, .55, 0, .46, 0xc98a45, 1.05, 2); cyl(0, .92, 0, .2, .3, 0xd59a43, .28, 10); ring(-.42, .75, 0, .16, .05, 0x9a6428); ring(.42, .75, 0, .16, .05, 0x9a6428) },
  luz: () => { cyl(0, 0, 0, .34, .2, 0x2f6f70, .3, 8); rod([0, .2, 0], [0, 1.3, 0], .09, 0xe0a549); ball(0, 1.65, 0, .38, mat(0xb58cff, { emissive: 0x9a6cff, emissiveIntensity: .9 }), .7, 2); for (let i = 0; i < 5; i++) rod([Math.cos(i * 1.25) * .24, 1.55, Math.sin(i * 1.25) * .24], [Math.cos(i * 1.25) * .3, 1.05, Math.sin(i * 1.25) * .3], .04, glow(0xd0b0ff, .9), .02) },
}
M[3] = { // Claro de musgo
  trim: 0x7ff5e2, air: [0xfff0dc, 0x6a6f8c], glows: [[13, 11, 0xffc46a], [3, 3, 0x6ff0e0]],
  floor: (k, a, b) => { dabs(k, a, b, '#6f9a36', ['#7dab3d', '#628c30', '#88b845', '#587f2c'], 4200, 2, 8); patches(k, a, b, ['rgba(70,110,40,.35)', 'rgba(150,190,70,.28)'], 24); for (let i = 0; i < 420; i++) { k.fillStyle = pick(['#a9d158', '#4a7327']); k.fillRect(R(0, a), R(0, b), 1, 5) } for (let i = 0; i < 50; i++) { k.fillStyle = pick(['#ffe27a', '#ffffff', '#ff9ac0']); k.fillRect(R(0, a), R(0, b), 4, 3) } k.strokeStyle = '#a98a56'; k.setLineDash([16, 12]); k.lineWidth = 17; k.beginPath(); k.moveTo(a, 13.4 * U); k.quadraticCurveTo(15 * U, 15 * U, 8 * U, b); k.stroke(); k.setLineDash([]) },
  walls: () => {
    slab(0x6b4a2c, 0x7fae3f)
    at(1.5, 0, 1.5, 0, () => { cyl(0, 0, 0, 1.6, 2, 0x7a4d2c, 1.1, 10); cyl(0, 2, 0, 1.02, .06, 0xc9945a, 1.02, 10); for (let i = 0; i < 7; i++) { const t = i * .9; rod([Math.cos(t), .7, Math.sin(t)], [Math.cos(t) * 2.3, .02, Math.sin(t) * 2.3], .32, 0x6b4226, .1) } bush(-.4, 1.9, -.3, .6, [0x6fae3a, 0x8cc84a], 6) })
    back(1.7, i => { rock(0, -.1, -.1, R(.6, .95), pick([0x7c8078, 0x6b7168, 0x8a8f84])); if (i % 2) bush(R(-.4, .4), .7, .05, .55, [0x5a8f34, 0x79b340, 0x467a2c], 6) }, 3.4)
    for (const [x, z, h, r, c, l] of [[7.4, .4, 2.6, 1.1, 0xf07a34, 0], [8.8, .5, 1.3, .55, 0xf59a4a, 0], [15.6, .4, 1.7, .7, 0x5fe6d8, .7], [16.7, .6, .9, .4, 0x5fe6d8, .7], [23.6, .4, 2.3, 1, 0xd8503c, 0], [.4, 7.6, 1.7, .7, 0x5fe6d8, .7], [.5, 12, 2.4, 1, 0xf07a34, 0], [.6, 13.4, 1.1, .5, 0xf59a4a, 0], [.4, 18, 1.6, .65, 0xd8503c, 0]]) at(x, 0, z, 0, () => mushroom(0, 0, h, r, c, l ? 0xd8fff8 : 0xffefd0, l))
  },
  rim: () => { front(1.05, i => { bush(0, -.05, -.05, .42, [0x5a8f34, 0x79b340, 0x8cc84a], 4); if (i % 4 === 2) at(0, .1, .1, 0, () => mushroom(0, 0, .5, .28, pick([0xf59a4a, 0x5fe6d8]), 0xffefd0, .3)) }); under([0x6b4a2c, 0x5a3d26, 0x7a5633], 1.1) },
  desk: { ...wood, top: 0x9ab84a, side: 0x7a4d2c, trim: 0xffc46a, legs: 'stone', frame: 0xc9945a, deco: () => { mushroom(0, 0, .55, .3, 0xf07a34); mushroom(.24, .24, .28, .15, 0xf59a4a, 0) } }, seat: ['stump', 0xc9945a, 0x7a4d2c], sofa: [0x8cc84a, 0x7a4d2c, 0xa9d95c], low: [0xc9945a, 0x6b4226, 0xffc46a],
  hito: () => { mushroom(0, 0, 2.7, 1.75, 0xe0523c, 0xfff0d8); box(0, 0, .62, .6, .95, .2, 0x7a4426); ball(.18, .5, .74, .06, 0xffd36a); for (const s of [-1, 1]) cyl(s * .34, 1.5, .5, .16, .05, glow(0xffd36a, 1.1), .16, 10).rotation.x = PI / 2; mushroom(-1.3, .7, .8, .45, 0xf59a4a); mushroom(1.35, .5, 1, .5, 0x5fe6d8, 0xd8fff8, .6); grass(0, .9, 1.2, [0x6fae3a, 0x8cc84a], 14) },
  grande: () => tree(2.7, 0x6b4226, [0x4f8a3c, 0x6fae3a, 0x3c7236], 1.15, 11, .26),
  chico: () => { mushroom(0, 0, .85, .42, 0x5fe6d8, 0xd8fff8, .7); mushroom(.5, .2, .5, .27, 0xf59a4a); mushroom(-.42, .25, .4, .2, 0xd8503c); grass(0, .1, .5, [0x6fae3a, 0x8cc84a], 8) },
  luz: () => { rod([0, 0, 0], [0, 1.9, 0], .1, 0x6b4226); rod([0, 1.85, 0], [.5, 2, 0], .07, 0x6b4226); lantern(.5, 1.3, 0, 1.2, 0xffd36a, 0x4a2f24) },
}
const redwood = { top: 0xb5452f, side: 0x7f2a22, dark: 0x3f1a1c }
const sakura = [0xffa9c9, 0xff8bb5, 0xffc6dc, 0xf77aa6]
M[4] = { // Terraza de cedro
  trim: 0xffb9d6, air: [0xfff2f0, 0x9a7a98], glows: [[13, 11, 0xffd9a0]],
  floor: (k, a, b) => { planks(k, a, b, ['#a9603c', '#b56a42', '#9c5636', '#ad653f'], '#6a3222', 16); frame(k, a, b, 6, 7, '#7f2f26'); k.fillStyle = '#c9bd86'; k.fillRect(8.8 * U, 7.8 * U, 8.6 * U, 6.4 * U); for (let i = 0; i < 90; i++) { k.fillStyle = pick(['#d6cb95', '#bdb07a']); k.fillRect(R(8.8, 17) * U, (7.8 + R(0, 6.3)) * U, R(8, 34), 1) } k.strokeStyle = '#3f5a3c'; k.lineWidth = 5; k.strokeRect(8.8 * U, 7.8 * U, 8.6 * U, 6.4 * U); k.fillRect(13 * U, 7.8 * U, 4, 6.4 * U); for (let i = 0; i < 150; i++) { k.fillStyle = pick(['#ffb9d6', '#ff94bb', '#ffd9e8']); k.fillRect(R(0, a), R(0, b), 4, 3) } },
  walls: () => {
    slab(0x7f3a28, 0xd9a24a); rail(0xb8372c, 0xf0bf55, 1.25, 2.6)
    for (const [x, z, h] of [[1, 1, 3.4], [9, -.4, 2.7], [22.6, -.4, 2.8], [-.4, 8.4, 2.8], [-.3, 17.2, 2.5]]) at(x, 0, z, 0, () => tree(h, 0x5f3c34, sakura, 1.5, 15, .24))
    at(16, 0, .2, 0, () => { for (const s of [-1.5, 1.5]) { rod([s * 1.06, 0, 0], [s, 3.7, 0], .2, 0xd1402f); cyl(s * 1.06, 0, 0, .28, .3, 0x2a2228) } box(0, 3, 0, 3.7, .24, .24, 0xd1402f); box(0, 3.7, 0, 4.5, .26, .36, 0xd1402f); box(0, 3.96, 0, 4.8, .15, .46, 0x2a2228); box(0, 3.26, 0, .34, .46, .2, 0xf0bf55) })
  },
  rim: () => { front(2.6, () => { box(0, -.55, .06, .34, .5, .1, 0xf0bf55); rod([1.3, -.4, -.4], [1.3, -.7, -.4], .16, 0x7f2a22) }) },
  desk: { ...redwood, top: 0xc75a3c, trim: 0xffb9d6, legs: 'post', frame: 0xf0bf55, deco: () => { box(0, 0, 0, .46, .14, .32, 0x35506a); at(0, .12, 0, 0, () => { rod([0, 0, 0], [.1, .34, 0], .05, 0x5f3c34); bush(.08, .5, 0, .28, sakura, 6) }) } }, seat: ['cushion', 0xe25a72, 0x7f2a22], sofa: [0xf4e6d0, 0x7f2a22, 0xe25a72], low: [0xb5452f, 0x5a221e, 0xffd27a],
  hito: () => { cyl(0, 0, 0, 1.95, .3, 0x8d9296, 1.85, 14); cyl(0, .3, 0, 1.6, .03, mat(0x3f9fc0, { emissive: 0x2f8fb5, emissiveIntensity: .35 }), 1.6, 20); for (let i = 0; i < 14; i++) { const t = i / 14 * 2 * PI; rock(Math.cos(t) * 1.75, .15, Math.sin(t) * 1.75, .3, pick([0x8d9296, 0x7a7f85, 0xa4a9ab])) } for (let i = 0; i < 9; i++) { const t = i / 8 * PI; box(Math.cos(t) * 1.7, .3 + Math.sin(t) * .75, 0, .5, .1, .85, 0xc7402f) } for (const s of [-.42, .42]) for (let i = 1; i < 8; i++) { const t = i / 8 * PI; box(Math.cos(t) * 1.7, .4 + Math.sin(t) * .75, s, .08, .4, .08, 0x9a2c24) } for (const [x, z, c] of [[-.6, .95, 0xff7a3c], [.5, 1.1, 0xfff0e0], [.8, -.9, 0xff7a3c]]) ball(x, .36, z, .16, c, .4) },
  grande: () => tree(2.6, 0x5f3c34, sakura, 1.25, 14, .2),
  chico: () => { box(0, 0, 0, .95, .32, .65, 0x35506a); box(0, .3, 0, .8, .06, .5, 0x4a3a2a); rod([-.2, .3, 0], [.1, .8, 0], .08, 0x5f3c34); rod([.1, .8, 0], [-.15, 1.1, 0], .06, 0x5f3c34); bush(-.15, 1.2, 0, .36, [0x3f8a4a, 0x5aa85a], 5); bush(.35, .85, 0, .26, [0x3f8a4a, 0x5aa85a], 4) },
  luz: () => { const s = 0x9a9ea0; cyl(0, 0, 0, .45, .2, s, .4, 6); cyl(0, .2, 0, .16, .75, s, .16, 8); cyl(0, .95, 0, .4, .14, s, .44, 6); cyl(0, 1.09, 0, .28, .42, glow(0xffd27a, 1.05), .28, 6); for (let i = 0; i < 6; i++) box(Math.cos(i * PI / 3) * .3, 1.09, Math.sin(i * PI / 3) * .3, .08, .42, .08, s); cyl(0, 1.5, 0, .66, .3, 0x7d8285, .14, 6); ball(0, 1.88, 0, .12, s) },
}
M[5] = { // Meseta de arcilla
  trim: 0xffd15a, air: [0xfff0d0, 0x96705c], glows: [[13, 11, 0xffa03c]],
  floor: (k, a, b) => { slabs(k, a, b, ['#cd7a45', '#d4834c', '#c4713f', '#d98c54'], '#a2562f', 84, 1.8); for (let i = 0; i < 700; i++) { k.fillStyle = pick(['#e29a62', '#b86738']); k.fillRect(R(0, a), R(0, b), R(2, 6), 2) } },
  walls: () => {
    slab(0xa4532f, 0xe59a5a)
    back(1.5, () => { const n = 1 + Math.floor(R(0, 3.3)); for (let i = 0; i < n; i++) box(R(-.1, .1), i * .62, -.15 + R(-.1, .1), 1.6 - i * .24, .64, 1.1 - i * .18, pick([0xb85f38, 0xc96f42, 0xa8532f, 0xd98250])) }, 0)
    at(1.3, 0, 1.3, 0, () => { for (let i = 0; i < 5; i++) box(R(-.15, .15), i * .72, R(-.15, .15), 2.6 - i * .35, .74, 2.4 - i * .34, pick([0xb85f38, 0xc96f42, 0xd98250])) })
    for (const [x, z, h] of [[8, .3, 3.6], [20.4, .3, 3.9], [.3, 10.6, 3.6]]) at(x, .4, z, 0, () => acacia(h))
    for (let i = 0; i < 16; i++) { const e = i % 2; grass(e ? R(3, 25) : .9, e ? .9 : R(3, 19), .5, [0xd9b34a, 0xb99a3a, 0x9aa03a], 9) }
  },
  rim: () => { front(1.35, i => { box(0, -.5, -.12, 1.36, .5 + R(0, .16), .6, pick([0xb85f38, 0xc96f42, 0xa8532f])); if (i % 3 === 0) grass(0, .05, .4, [0xd9b34a, 0x9aa03a], 8, .05) }); under([0xa4532f, 0x8f4529, 0xb85f38], 1) },
  desk: { top: 0xe0a45c, side: 0xa8632f, dark: 0x4f2a1a, trim: 0xffd15a, legs: 'post', deco: () => { cyl(0, 0, 0, .15, .3, 0xb8502f, .2, 8); grass(0, 0, .1, [0xf0c65a, 0xd9a83a], 9, .28) } }, seat: ['cushion', 0xd9503a, 0x8a4f2a], sofa: [0xf0b04a, 0x8a4f2a, 0xd9503a], low: [0xd99a55, 0x7a4426, 0xff8a3c],
  hito: () => { for (let i = 0; i < 12; i++) { const t = i / 12 * 2 * PI; rock(Math.cos(t) * 1.15, 0, Math.sin(t) * 1.15, .32, pick([0x8d7a6c, 0x77665a])) } cyl(0, 0, 0, 1, .08, 0x3a241c, 1, 14); for (let i = 0; i < 5; i++) { const t = i * 1.257; rod([Math.cos(t) * .8, .08, Math.sin(t) * .8], [Math.cos(t) * -.1, .85, Math.sin(t) * -.1], .13, 0x6b3f24) } spike(0, .2, 0, .5, 1.7, glow(0xff7a28, 1.2), 0, 0, 7); spike(.2, .2, .2, .32, 1.15, glow(0xffc23c, 1.3), .1, .1, 6); spike(-.25, .2, .12, .28, 1.2, glow(0xff9a30, 1.3), -.1, 0, 6); for (const [x, z] of [[-1.75, .5], [1.75, .2]]) { cyl(x, 0, z, .28, .55, 0xb8502f, .36, 12); cyl(x, .55, z, .36, .05, 0xf4e6c8, .36, 12) } },
  grande: () => acacia(3.1),
  chico: () => { cyl(0, 0, 0, .3, .5, 0xb8502f, .42, 10); cyl(0, .5, 0, .42, .08, 0xe0a45c, .42, 10); const c = 0x5a9a4a; cyl(0, .55, 0, .2, .95, c, .2, 8); ball(0, 1.5, 0, .2, c); rod([.1, .95, 0], [.45, 1, 0], .11, c); rod([.45, 1, 0], [.45, 1.4, 0], .11, c); ball(0, 1.72, 0, .1, 0xff7aa0) },
  luz: () => { for (let i = 0; i < 3; i++) { const t = i * 2.09; rod([Math.cos(t) * .4, 0, Math.sin(t) * .4], [0, 1.2, 0], .06, 0x7a4426) } cyl(0, 1.15, 0, .2, .22, 0x5a3422, .34, 10); spike(0, 1.32, 0, .24, .75, glow(0xff9a30, 1.3), 0, 0, 6); spike(.08, 1.32, .08, .14, .5, glow(0xffe07a, 1.3), 0, 0, 5) },
}
M[6] = { // Patio de mosaico
  trim: 0x4fe0d6, air: [0xfff8e6, 0x9a8aa6], glows: [[13, 11, 0x9ff5ee]],
  floor: (k, a, b) => { tiles(k, a, b, 24, 24, ['#ead7ab', '#f0dfb6', '#e4cf9f'], '#c9ad77', '#f8ecc9'); const q = (o, w, cs) => { for (let i = o; i < a - o; i += w) for (const y of [o, b - o - w]) { k.fillStyle = cs[(i / w | 0) % cs.length]; k.fillRect(i, y, w, w) } for (let i = o; i < b - o; i += w) for (const x of [o, a - o - w]) { k.fillStyle = cs[(i / w | 0) % cs.length]; k.fillRect(x, i, w, w) } }; q(18, 9, ['#1fa79c', '#e0a93c', '#1c7f8c', '#f7eed0']); q(27, 9, ['#1c7f8c', '#1fa79c', '#e0a93c', '#1fa79c']); for (let r = 4.6; r > 2; r -= .42) for (let i = 0; i < 40; i++) { const t = i / 40 * 2 * PI; k.fillStyle = [['#1fa79c', '#f7eed0'], ['#e0a93c', '#1c7f8c']][Math.round(r / .42) % 2][i % 2]; k.save(); k.translate((13 + Math.cos(t) * r) * U, (11 + Math.sin(t) * r) * U); k.rotate(t); k.fillRect(-4, -r * 1.7, 9, r * 3.2); k.restore() } },
  walls: () => {
    slab(0xc9a56a, 0x2fb5aa); wall(.9, 0xead7ab, 0xf7eed0)
    back(2.6, (i, t, s, rest) => { for (const x of [-1.3]) { cyl(x, .9, -.15, .16, 1.7, 0xf4e6c4, .15, 10); cyl(x, 2.55, -.15, .24, .12, 0xe0a93c, .28, 10) } for (let j = 0; j < 9; j++) { const a = j / 8 * PI; box(Math.cos(a) * 1.14, 2.6 + Math.sin(a) * .8, -.15, .36, .3, .34, j % 2 ? 0x2fb5aa : 0xf4e6c4) } box(0, 3.5, -.15, 2.62, .3, .4, 0xf4e6c4); box(0, 3.8, -.15, 2.66, .12, .5, 0x2fb5aa); box(0, 3.58, .07, 1.9, .12, .04, 0xe0a93c) }, 0)
    at(-.1, 0, -.1, 0, () => { box(0, 0, 0, 1.2, 4, 1.2, 0xf4e6c4); ball(0, 4.2, 0, .78, 0x2fb5aa, 1.05, 2); spike(0, 4.9, 0, .1, .5, 0xe0a93c) })
  },
  rim: () => { front(1.3, i => box(0, -.5, .05, .5, .34, .06, i % 2 ? 0x2fb5aa : 0xe0a93c)); under([0xc9a56a, 0xb8925a], .7) },
  desk: { top: 0xf7eed0, side: 0xe0c48c, dark: 0x155f68, trim: 0x4fe0d6, frame: 0xe0a93c, deco: () => { cyl(0, 0, 0, .1, .08, 0xe0a93c, .16, 8); ball(0, .2, 0, .17, 0xe0a93c, .8); rod([.12, .2, 0], [.36, .36, 0], .05, 0xe0a93c, .03); cyl(0, .3, 0, .05, .14, 0x2fb5aa, .02, 6) } }, seat: ['cushion', 0x2fb5aa, 0xc9973c], sofa: [0x2fb5aa, 0xe0c48c, 0xe25a72], low: [0xe0a93c, 0x155f68, 0x6ff0e6],
  hito: () => { cyl(0, 0, 0, 1.95, .55, 0xf4e6c4, 1.95, 8); cyl(0, .5, 0, 2, .12, 0x2fb5aa, 2, 8); cyl(0, .56, 0, 1.68, .08, mat(0x4fd8e6, { emissive: 0x2fb8d0, emissiveIntensity: .45 }), 1.68, 8); cyl(0, .5, 0, .3, 1.1, 0xf4e6c4, .24, 10); cyl(0, 1.6, 0, .3, .24, 0xe0a93c, .95, 12); cyl(0, 1.8, 0, .82, .07, mat(0x8ff0ff, { emissive: 0x4fd8e6, emissiveIntensity: .5 }), .82, 12); cyl(0, 1.84, 0, .13, .6, 0xe0a93c, .1, 8); for (let i = 0; i < 8; i++) { const a = i * PI / 4; rod([Math.cos(a) * .85, 1.75, Math.sin(a) * .85], [Math.cos(a) * 1.15, .62, Math.sin(a) * 1.15], .05, glow(0xc8fbff, .9), .07) } ball(0, 2.6, 0, .24, glow(0xaef6ff, .9)) },
  grande: () => { cyl(0, 0, 0, .55, .7, 0x2fb5aa, .72, 10); cyl(0, .68, 0, .74, .1, 0xe0a93c, .74, 10); at(0, .6, 0, 0, () => palm(2.6, .3)) },
  chico: () => { cyl(0, 0, 0, .24, .12, 0xe0a93c, .3, 10); ball(0, .5, 0, .42, 0x1c7f8c, 1, 2); ring(0, .52, 0, .42, .05, 0xe0a93c).rotation.x = PI / 2; cyl(0, .84, 0, .17, .32, 0xe0a93c, .27, 10); flowers(0, 0, .16, [0xff7a9c, 0xffc44a], 5, 1.05) },
  luz: () => { box(0, 0, 0, .5, .2, .5, 0xf4e6c4); rod([0, .2, 0], [0, 1.1, 0], .09, 0xe0a93c); lantern(0, 1.1, 0, 1.75, 0xffd27a, 0xb8862c); spike(0, 2.2, 0, .1, .35, 0xe0a93c) },
}
M[7] = { // Playa de nácar
  trim: 0x5fe6ff, air: [0xffffff, 0x8aa6b8], glows: [],
  floor: (k, a, b) => {
    dabs(k, a, b, '#f3dca8', ['#f8e6ba', '#ead09a', '#fcefcc', '#e2c48a'], 2600, 2, 8)
    const shore = (w, c) => { k.fillStyle = c; k.beginPath(); k.moveTo(a, 0); for (let y = 0; y <= b; y += 6) k.lineTo(a - w - Math.sin(y / 34) * 9 - Math.sin(y / 11) * 3, y); for (let x = a - w; x >= 0; x -= 6) k.lineTo(x, b - w - Math.sin(x / 38) * 9 - Math.sin(x / 13) * 3); k.lineTo(0, b); k.lineTo(a, b); k.fill() }
    shore(56, '#e0c48c'); shore(46, '#ffffff'); shore(40, '#8feaf0'); shore(28, '#4fd0e4'); shore(14, '#2fb4d8')
    for (let i = 0; i < 40; i++) { k.fillStyle = '#ffffffaa'; k.fillRect(R(0, a), b - R(3, 34), R(8, 26), 2); k.fillRect(a - R(3, 34), R(0, b), 2, R(8, 26)) }
  },
  walls: () => {
    slab(0x2f9fc4, 0x7fe6f2)
    back(1.9, i => { rock(0, -.15, -.2, R(.6, 1.05), pick([0x9a9088, 0x857c78, 0xb0a698])); if (i % 2) grass(.4, .5, .5, [0x4fae4c, 0x7ccf5a], 9) })
    for (const [x, z, h, l] of [[1.2, 1.2, 4.3, .7], [5.4, .3, 3.3, -.4], [14.6, .2, 3.5, .5], [23, .3, 3.6, -.5], [.3, 7.4, 3.5, .5], [.4, 15.6, 3.7, .5]]) at(x, 0, z, 0, () => palm(h, l))
    at(18.6, 0, .9, -.2, () => { box(0, .1, 0, .16, 2.4, .16, 0x8a5a34); for (const [y, c, s] of [[1.9, 0xff8a5a, .15], [1.4, 0x4fc9d8, -.15]]) box(s, y, .1, 1.7, .4, .08, c) })
  },
  rim: () => { front(1.6, i => { ball(0, -.4, 0, .62, i % 2 ? 0x4fc6e0 : 0x3fb4d4, .5, 2); ball(R(-.4, .4), -.12, .1, .2, 0xffffff, .4, 1) }) },
  desk: { top: 0xe0b06a, side: 0xb98446, dark: 0x5a3a24, trim: 0x5fe6ff, legs: 'post', deco: () => { ball(0, .2, 0, .2, 0x7a4a24, 1, 1); cyl(0, .32, 0, .13, .04, 0xfff6e0, .13, 8); rod([.03, .32, 0], [.14, .66, 0], .025, 0xff5a7a); flowers(.12, .22, .06, [0xff5a7a], 1) } }, seat: ['cushion', 0x4fc9d8, 0xb98446], sofa: [0xfff4dc, 0xb98446, 0xff8a5a], low: [0xe0b06a, 0x8a5a34, 0x5fe6ff],
  hito: () => { at(0, .12, 0, .35, () => { for (let i = 0; i < 7; i++) { const t = (i - 3) / 3, w = .95 * (1 - t * t * .72); box(t * 1.75, .12 + t * t * .32, 0, .62, .5, w * 2, i % 2 ? 0x9a5f34 : 0xa96c3c); box(t * 1.75, .6 + t * t * .32, 0, .64, .12, w * 2 + .12, 0xe0b06a) } box(0, .66, 0, .2, 3, .2, 0x7a4a28); for (let i = 0; i < 6; i++) box(.75 - i * .02, 1.25 + i * .36, 0, 1.35 - i * .2, .37, .07, i % 2 ? 0xff7a5a : 0xfff4e4); box(-.35, 3.45, 0, .6, .3, .05, 0x4fc9d8) }); for (const a of [.5, 1.6, 2.6]) rock(Math.cos(a) * 1.7, 0, Math.sin(a) * 1.4, .3, 0xb0a698) },
  grande: () => { palm(3.5, .5); grass(0, .1, .5, [0x4fae4c, 0x7ccf5a], 8) },
  chico: () => { box(0, 0, 0, 1.05, .5, .7, 0x9a5f34); for (const x of [-.4, .4]) box(x, 0, 0, .12, .54, .74, 0xe0a93c); at(0, .5, -.3, 0, g => { box(0, 0, .3, 1.05, .28, .7, 0xa96c3c); g.rotation.x = -.85 }); for (let i = 0; i < 9; i++) ball(R(-.38, .38), .52, R(-.18, .25), .1, pick([0xffd34a, 0xffe58a, 0x5fe6ff])) },
  luz: () => { rod([0, 0, 0], [0, 1.6, 0], .09, 0xb98446); cyl(0, 1.5, 0, .14, .36, 0x8a5a34, .2, 8); spike(0, 1.82, 0, .2, .65, glow(0xff9a30, 1.3), 0, 0, 6); spike(.05, 1.82, .06, .12, .42, glow(0xffe07a, 1.3), 0, 0, 5); rocks(0, 0, .3, [0xb0a698], 3) },
}
const lava = '#ff7a24'
M[8] = { // Roca de obsidiana
  trim: 0xff7a2c, air: [0xffd9c8, 0x7a5a78], glows: [[13, 11, 0xff6a1c], [3, 16, 0xff6a1c]],
  floor: (k, a, b) => { slabs(k, a, b, ['#46424e', '#4e4956', '#3f3b47', '#565060'], '#28242e', 74, 2.6); for (let c = 0; c < 9; c++) { let x = R(0, a), y = R(0, b), t = R(0, 6); const p = [[x, y]]; for (let i = 0; i < 9; i++) { t += R(-.8, .8); x += Math.cos(t) * 17; y += Math.sin(t) * 17; p.push([x, y]) } for (const [w, col] of [[8, '#7a2a18'], [5, '#e8501c'], [2, '#ffc24a']]) { k.strokeStyle = col; k.lineWidth = w; k.beginPath(); p.forEach(q => k.lineTo(...q)); k.stroke() } } },
  walls: () => {
    slab(0x35303c, 0xff6a24)
    back(1.25, () => { const h = R(.8, 2.6); rod([0, -.1, -.1], [R(-.2, .2), h, -.2], R(.6, .85), pick([0x3f3a46, 0x4b4552, 0x35303c]), R(.15, .4), 5); if (R() < .4) spike(R(-.3, .3), 0, .35, .22, R(.4, .9), glow(0xff6a1c, .9), 0, 0, 5) })
    at(1.4, 0, 1.4, 0, () => { cyl(0, 0, 0, 2, 2.9, 0x3f3a46, .85, 9); cyl(0, 2.86, 0, .72, .08, glow(0xffa03c, 1.3), .72, 9); for (let i = 0; i < 6; i++) { const t = .1 + i * .32; rod([Math.cos(t) * .82, 2.85, Math.sin(t) * .82], [Math.cos(t) * 1.7, R(.5, 1.4), Math.sin(t) * 1.7], .13, glow(0xff6a1c, 1.2), .08) } })
  },
  rim: () => { front(1.2, i => { rock(0, -.3, -.1, R(.5, .7), pick([0x3f3a46, 0x4b4552])); if (i % 3 === 0) rod([0, -.05, .28], [0, -.6, .32], .13, glow(0xff7a24, 1.2), .05) }); under([0x35303c, 0x2a2630], 1.1) },
  desk: { top: 0x5a5462, side: 0x3f3a46, dark: 0x1f1b26, trim: 0xff7a2c, legs: 'stone', frame: 0xff9a4a, deco: () => { spike(0, 0, 0, .16, .55, 0x35303c); spike(.18, 0, .1, .11, .36, glow(0xff7a24, 1.1)); spike(-.16, 0, .08, .1, .3, 0x4b4552) } }, seat: ['block', 0xd9502c, 0x3f3a46], sofa: [0xd9502c, 0x35303c, 0xff8a4a], low: [0x5a5462, 0x2a2630, 0xff7a2c],
  hito: () => { cyl(0, 0, 0, 1.95, 1.9, 0x3f3a46, .95, 9); cyl(0, 1.86, 0, .8, .1, glow(0xffb03c, 1.3), .8, 9); for (let i = 0; i < 7; i++) { const t = i * .9; rod([Math.cos(t) * .92, 1.88, Math.sin(t) * .92], [Math.cos(t) * 1.72, .3, Math.sin(t) * 1.72], .13, glow(0xff6a1c, 1.2), .09) } for (const [x, y, r] of [[.1, 2.5, .2], [-.3, 2.9, .14], [.35, 3.1, .12]]) ball(x, y, 0, r, glow(0xffa03c, 1.3), 1, 0) },
  grande: () => { for (const [x, z, h, r] of [[0, 0, 3.1, .42], [.5, .25, 2, .32], [-.45, .3, 1.5, .3]]) { cyl(x, 0, z, r, h, pick([0x4b4552, 0x3f3a46]), r * .92, 6); cyl(x, h, z, r * .8, .04, glow(0xff7a24, 1), r * .8, 6) } },
  chico: () => { rocks(0, 0, .6, [0x3f3a46, 0x4b4552], 5); spike(0, .1, .1, .2, .75, glow(0xff8a2c, 1.2), 0, 0, 6); spike(.3, .05, .2, .12, .45, glow(0xffc24a, 1.2), 0, 0, 5) },
  luz: () => { cyl(0, 0, 0, .4, .2, 0x35303c, .3, 6); cyl(0, .2, 0, .13, .95, 0x4b4552, .13, 6); cyl(0, 1.15, 0, .2, .3, 0x35303c, .46, 6); spike(0, 1.4, 0, .32, .85, glow(0xff7a24, 1.3), 0, 0, 6); spike(.1, 1.4, .1, .18, .55, glow(0xffd36a, 1.3), 0, 0, 5) },
}
const ice = [0xbfeaff, 0x93d4f7, 0xdff6ff, 0x6fbdf0]
M[9] = { // Témpano azul
  trim: 0xa8f5ff, air: [0xf4fcff, 0x7a9ad0], glows: [[13, 11, 0x9fe8ff]],
  floor: (k, a, b) => { slabs(k, a, b, ['#8ccdf0', '#9ad6f5', '#80c2ea', '#a8dff8'], '#5fa6d8', 88, 1.8); for (let i = 0; i < 80; i++) { k.fillStyle = pick(['#d2f1ff', '#ffffff']); k.save(); k.translate(R(0, a), R(0, b)); k.rotate(-.8); k.fillRect(0, 0, R(10, 44), 2); k.restore() } patches(k, a, b, ['rgba(255,255,255,.28)'], 16, 14, 46); disc(k, 13, 11, 3.8, '#e6f8ff', 3) },
  walls: () => {
    slab(0x5fa6dc, 0xe6f8ff)
    back(1.3, () => { const h = R(.8, 2.7); rod([0, -.1, -.15], [R(-.2, .2), h, -.25], R(.6, .8), pick(ice), .06, 5); ball(R(-.4, .4), .1, .3, R(.3, .5), 0xf6fcff, .55, 1) })
    at(1.4, 0, 1.4, 0, () => { for (const [x, z, h, r] of [[0, 0, 5, 1.1], [1.3, -.2, 3.3, .8], [-.2, 1.4, 3.5, .8]]) { rod([x, 0, z], [x + .1, h, z], r, 0x93d4f7, .05, 5); rod([x + .02, h * .55, z], [x + .1, h + .02, z], r * .47, 0xf6fcff, .05, 5) } })
  },
  rim: () => { front(.8, (i, deep) => { const h = Math.min(deep, R(.4, 1.9)); rod([0, -.1, .02], [0, -h, .02], .3, pick(ice), .03, 5); ball(0, -.02, -.05, .36, 0xf6fcff, .4, 1) }) },
  desk: { top: 0xdff6ff, side: 0x7cc4f0, dark: 0x2f5f96, trim: 0xa8f5ff, legs: 'stone', frame: 0xf6fcff, deco: () => { crystal(0, 0, 0, .12, .6, 0x6fbdf0); crystal(.16, 0, .1, .08, .38, 0xbfeaff, .3, .1); crystal(-.14, 0, .08, .08, .34, 0x93d4f7, -.3, .1) } }, seat: ['block', 0xf6fcff, 0x7cc4f0], sofa: [0xf6fcff, 0x5fa6dc, 0xffb0a0], low: [0xdff6ff, 0x5fa6dc, 0xffb86a],
  hito: () => { const c = new T.MeshLambertMaterial({ map: tex(6, 3, (k, a, b) => tiles(k, a, b, 18, 12, ['#e2f5ff', '#cfeeff', '#f4fcff'], '#93cdee', null, 9)) }); const o = ball(0, 0, 0, 1.75, c, 1, 3); o.position.y = 0; at(.95, 0, .95, PI / 4, () => { cyl(0, .02, .45, .72, 1.1, 0xcfeeff, .72, 14).rotation.x = PI / 2; const d = cyl(0, 0, 0, .5, .05, 0x24466f, .5, 14); d.rotation.x = PI / 2; d.position.set(0, .12, 1.02) }); cyl(0, 1.6, 0, .09, 1.2, 0xc9843f, .06, 6); box(.36, 2.4, 0, .62, .36, .05, 0xff6a5a) },
  grande: () => { cyl(0, 0, 0, .18, .6, 0x7a5a44, .16, 7); for (let i = 0; i < 4; i++) { cyl(0, .5 + i * .68, 0, 1.05 - i * .22, .85, 0x3f8a86, .2 - i * .04, 9); cyl(0, .98 + i * .68, 0, .62 - i * .13, .38, 0xf6fcff, .2 - i * .05, 9) } },
  chico: () => { ball(0, .4, 0, .45, 0xf6fcff, 1, 2); ball(0, 1.02, 0, .32, 0xf6fcff, 1, 2); for (const x of [-.11, .11]) box(x, 1.05, .29, .06, .1, .05, 0x24303f); rod([0, 1, .3], [0, .98, .56], .06, 0xff8a3c, .01); ring(0, .78, 0, .3, .08, 0xff5a5a).rotation.x = PI / 2; rod([.4, .55, 0], [.78, .9, 0], .04, 0x7a5a44); rod([-.4, .55, 0], [-.78, .8, 0], .04, 0x7a5a44) },
  luz: () => { crystal(0, 0, 0, .26, 1.8, 0xa8f5ff); ball(0, .1, 0, .5, 0xf6fcff, .45, 1); crystal(.3, 0, .1, .14, .8, 0x6fe0ff, .25, .1); halo },
}
const gem = [0xb56cf5, 0x9a4fe8, 0xd99aff, 0xf0a8ff, 0x7f5cf0]
M[10] = { // Geoda violeta
  trim: 0xe8a0ff, air: [0xf4e6ff, 0x6a5aa0], glows: [[13, 11, 0xc070ff], [3, 3, 0xb060ff]],
  floor: (k, a, b) => { slabs(k, a, b, ['#6f6484', '#786c8e', '#665b7a', '#81759a'], '#463c5c', 72, 2.4); for (let i = 0; i < 70; i++) { k.fillStyle = pick(['#c58cff', '#e8b8ff', '#8f62d8']); const x = R(0, a), y = R(0, b), s = R(2, 5); k.save(); k.translate(x, y); k.rotate(.78); k.fillRect(0, 0, s, s); k.restore() } disc(k, 13, 11, 3.9, '#b87cf0', 3) },
  walls: () => { slab(0x4f3f70, 0xc58cff); back(1.35, i => { rock(0, -.2, -.1, .75, pick([0x5a4a7a, 0x4f3f70])); at(0, .2, 0, 0, () => cluster(0, 0, 0, R(.65, 1.15), gem, 4)) }); at(1.3, 0, 1.3, 0, () => cluster(0, 0, 0, 2.1, gem, 8)) },
  rim: () => { front(1.5, (i, deep) => { rock(0, -.4, -.15, .7, pick([0x5a4a7a, 0x4f3f70])); if (i % 2) cluster(0, -.1, .1, .36, gem, 4); else rod([0, -.3, .1], [0, -Math.min(deep, 1.4), .1], .22, mat(pick(gem), { emissive: 0x8a4fe0, emissiveIntensity: .3 }), .02, 6) }); under([0x4f3f70, 0x43355f], 1) },
  desk: { top: 0xb58ae8, side: 0x6a4f9c, dark: 0x2f2250, trim: 0xf0b0ff, legs: 'stone', frame: 0xf0c4ff, deco: () => cluster(0, 0, 0, .26, gem, 5) }, seat: ['block', 0xd99aff, 0x6a4f9c], sofa: [0xc58cff, 0x4f3f70, 0xf0b0ff], low: [0xb58ae8, 0x43355f, 0xf0b0ff],
  hito: () => { for (let i = 0; i < 10; i++) { const t = i / 10 * 2 * PI; rock(Math.cos(t) * 1.45, -.05, Math.sin(t) * 1.45, .5, pick([0x5a4a7a, 0x6a5a8c])) } cluster(0, 0, 0, 1.75, gem, 9) },
  grande: () => { rocks(0, 0, .5, [0x5a4a7a], 3); cluster(0, 0, 0, 1.4, gem, 5) },
  chico: () => { rocks(0, 0, .4, [0x5a4a7a, 0x6a5a8c], 3); cluster(0, .05, 0, .55, [0x7fe8ff, 0xb8f4ff, 0x5fc4f0], 5) },
  luz: () => { rock(0, 0, 0, .45, 0x5a4a7a); rod([0, .2, 0], [0, 1.2, 0], .08, 0x8f7ab8); const o = ball(0, 1.6, 0, .4, mat(0xf0b0ff, { emissive: 0xd070ff, emissiveIntensity: .9 }), 1.35, 0); ring(0, 1.25, 0, .26, .05, 0xe0c0ff).rotation.x = PI / 2 },
}
M[11] = { // Nenúfar
  trim: 0x6ff5e6, air: [0xe8fff0, 0x4a6a7a], glows: [[13, 11, 0x5ff5e0], [2, 2, 0x5ff5e0]],
  floor: (k, a, b) => { dabs(k, a, b, '#4c9a2c', ['#57a932', '#448d28', '#62b43a'], 2400, 3, 12); const cx = 13 * U, cy = 11 * U; for (let i = 0; i < 26; i++) { const t = i / 26 * 2 * PI + .06; k.strokeStyle = i % 2 ? '#8ed64e' : '#3a7c22'; k.lineWidth = i % 2 ? 3 : 2; k.beginPath(); k.moveTo(cx, cy); k.quadraticCurveTo(cx + Math.cos(t) * 150, cy + Math.sin(t) * 150, cx + Math.cos(t + .16) * 460, cy + Math.sin(t + .16) * 460); k.stroke() } for (const r of [2.6, 5.2, 8, 11]) disc(k, 13, 11, r, 'rgba(140,214,78,.35)', 2); for (let i = 0; i < 46; i++) { k.fillStyle = pick(['#c9fff2', '#7ff0dc']); k.beginPath(); k.arc(R(0, a), R(0, b), R(1.5, 4), 0, 7); k.fill() } },
  walls: () => {
    slab(0x2f6a34, 0x9fe05a)
    back(1.7, i => { i % 3 === 1 ? at(0, 0, 0, 0, () => { box(0, 0, -.1, 1, 1.75, .5, 0x5f7272); box(0, 1.75, -.1, .7, .28, .5, 0x6f8483); box(0, .6, .17, .1, .7, .04, glow(0x6ff5e6, 1.2)); box(.15, 1.05, .17, .32, .1, .04, glow(0x6ff5e6, 1.2)); box(-.13, .75, .17, .28, .1, .04, glow(0x6ff5e6, 1.2)) }) : (rock(0, -.15, -.1, R(.5, .75), 0x5f7272), bush(0, .55, .05, .5, [0x3f8a36, 0x2f7434, 0x5aa83c], 6)) })
    for (const [x, z, h] of [[1, 1, 4.1], [18.5, -.2, 3.3], [-.2, 11.5, 3.4]]) at(x, 0, z, 0, () => { tree(h, 0x3f3a34, [0x2f7a54, 0x3f9466, 0x25624a], 1.4, 11, .32); for (let i = 0; i < 6; i++) vine(R(-1.4, 1.5), h - .2, R(.1, 1.1), R(1.2, 2.3), [0x4fb87a, 0x3a9a68]) })
    for (const [x, z] of [[6, .8], [12.4, .8], [22.8, .9], [.8, 6], [.8, 16.4]]) lotus(x, .2, z, 1.1)
  },
  rim: () => { front(1.3, (i, deep) => { ball(0, -.12, -.05, .5, pick([0x5aae38, 0x6cc242]), .42, 2); if (i % 3 === 0) lotus(0, .02, .1, .55); if (i % 2) vine(0, -.2, .3, Math.min(deep, R(.4, 1.4)), [0x3f8a36, 0x2f7434]) }) },
  desk: { top: 0x5f9a86, side: 0x3c6a62, dark: 0x1c3a3c, trim: 0x6ff5e6, legs: 'stone', frame: 0x9fe05a, deco: () => { cyl(0, 0, 0, .3, .04, 0x5aae38, .3, 10); lotus(0, .04, 0, .5) } }, seat: ['stump', 0x8fd65a, 0x3c6a4a], sofa: [0x6cc242, 0x2f5a4a, 0x9fe8d6], low: [0x6cc242, 0x2f5a4a, 0x6ff5e6],
  hito: () => { cyl(0, 0, 0, 1.95, .12, 0x3f9a34, 1.95, 18); cyl(0, .12, 0, 1.6, .04, mat(0x2f8f9c, { emissive: 0x2fa8b0, emissiveIntensity: .5 }), 1.6, 18); lotus(0, .2, 0, 2.6, 0x7ff4ff, 0xd8ffff); for (const a of [.6, 2.2, 4.1]) lotus(Math.cos(a) * 1.55, .14, Math.sin(a) * 1.45, .5, 0xffa0d8) },
  grande: () => { for (const [x, z, h] of [[0, 0, 2.9], [.35, .3, 2.2], [-.35, .25, 2.5], [.1, -.3, 2]]) { rod([x, 0, z], [x * 1.3, h, z], .06, 0x4f8a3c); cyl(x * 1.3, h - .6, z, .14, .55, 0x7a4a2c, .14, 8) } grass(0, 0, .5, [0x4fa83c, 0x74c94c], 16) },
  chico: () => { cyl(0, 0, 0, .72, .08, 0x5aae38, .72, 14); lotus(0, .08, 0, .85, 0xffa0d8); ball(.45, .16, .35, .14, 0x9fe05a, .8, 1) },
  luz: () => { box(0, 0, 0, .7, 1.3, .5, 0x5f7272); box(0, 1.3, 0, .48, .26, .42, 0x6f8483); box(0, .4, .26, .1, .6, .04, glow(0x6ff5e6, 1.3)); box(.12, .75, .26, .26, .09, .04, glow(0x6ff5e6, 1.3)); bush(-.3, .05, .3, .28, [0x3f8a36, 0x5aa83c], 4) },
}
const stone = { top: 0xaeb0b8, side: 0x858894, dark: 0x3f4254 }
const banner = (c, g, h = 1.9) => { box(0, 0, 0, .9, h, .06, c); box(0, h, 0, 1.1, .12, .14, g); box(0, -.02, .04, .9, .08, .04, g); box(0, h * .42, .05, .14, .7, .04, g); box(0, h * .58, .05, .46, .14, .04, g) }
M[12] = { // Ciudadela
  trim: 0xffcf5a, air: [0xfffaf0, 0x8088a6], glows: [[13, 11, 0xffd58a]],
  floor: (k, a, b) => { tiles(k, a, b, 46, 30, ['#9a9ca4', '#a3a5ac', '#90929b', '#abadb3'], '#70727e', '#b6b8be', 23); for (let i = 0; i < 40; i++) { k.fillStyle = pick(['#7f9a5a', '#8dab62']); k.fillRect(R(0, a), Math.round(R(0, b) / 30) * 30, R(5, 22), 3) } k.fillStyle = '#a92f38'; k.fillRect(17.6 * U, 0, 2.6 * U, b); k.fillStyle = '#e0a93c'; for (const x of [17.7, 19.95]) k.fillRect(x * U, 0, 3, b); k.fillStyle = '#c24048'; for (let y = 10; y < b; y += 30) k.fillRect(18.75 * U, y, 8, 8) },
  walls: () => {
    slab(0x757884, 0xc4c6cc); wall(1.7, 0x8f929c, 0xaeb0b8, .5); skin(1.7, brick(['#8f929c', '#989ba4', '#858894'], '#666975', 30, 15))
    back(1.3, i => { if (i % 1 === 0) box(0, 1.84, -.25, .72, .56, .52, 0xa3a5ad) }, 0)
    for (const [x, z, h] of [[-.2, -.2, 4.2], [25.7, -.2, 3.2], [-.2, 19.6, 3.2]]) at(x, 0, z, 0, () => { cyl(0, 0, 0, 1.05, h, 0x989ba4, 1, 12); cyl(0, h, 0, 1.15, .22, 0xb8bac2, 1.15, 12); for (let i = 0; i < 8; i++) { const t = i * PI / 4; box(Math.cos(t) * .98, h + .22, Math.sin(t) * .98, .4, .42, .4, 0xa3a5ad) } if (h > 4) { cyl(0, h + .2, 0, .85, 1.1, 0xb8343c, .05, 10) } })
    for (const p of [6, 12, 23]) at(p, .0, .08, 0, () => banner(0xb8343c, 0xe8b84a)); for (const p of [6, 13]) at(.08, 0, p, PI / 2, () => banner(0x2f55a8, 0xe8b84a))
    at(18.9, 0, .06, 0, () => { box(0, 0, 0, 2.5, 2.5, .2, 0x757884); box(0, 0, .08, 1.9, 2.2, .14, 0x7a4a28); for (const x of [-.6, 0, .6]) box(x, 0, .16, .08, 2.2, .04, 0x4a2c1a); for (const y of [.5, 1.6]) box(0, y, .18, 1.9, .12, .04, 0x3f4254) })
  },
  rim: () => { front(1.3, i => box(0, -.55, .04, .62, .3, .08, 0x9a9da6)); front(2.6, () => box(0, -.02, -.12, .62, .36, .4, 0xa3a5ad)); under([0x757884, 0x666975], .9) },
  desk: { ...stone, trim: 0xffcf5a, frame: 0xe8b84a, deco: () => { cyl(0, 0, 0, .15, .05, 0xe8b84a, .15, 8); cyl(0, .05, 0, .05, .2, 0xe8b84a, .05, 6); cyl(0, .22, 0, .08, .24, 0xe8b84a, .2, 8); box(.05, 0, .36, .5, .02, .26, 0xf0e0b8) } }, seat: ['chair', 0xb8343c, 0x7a4a28], sofa: [0xb8343c, 0x7a4a28, 0xd9545a], low: [0x9a6438, 0x5a3420, 0xffcf5a],
  hito: () => { cyl(0, 0, 0, 1.95, .28, 0x858894, 1.9, 10); cyl(0, .28, 0, 1.5, .26, 0x9a9da6, 1.45, 10); rock(0, .45, 0, 1, 0x757884, .85); rock(.4, .4, .4, .6, 0x858894); at(0, 1, 0, .5, g => { g.rotation.z = .08; box(0, 0, 0, .2, 1.6, .07, 0xe0e8f4); box(0, 1.6, 0, .95, .14, .16, 0xe8b84a); box(0, 1.74, 0, .14, .5, .14, 0x7a3a3c); ball(0, 2.34, 0, .15, 0xe8b84a) }); flowers(-.9, .9, .4, [0xffffff, 0x7aa8ff], 6, .28) },
  grande: () => { cyl(0, 0, 0, .7, .5, 0x858894, .8, 8); at(0, .4, 0, 0, () => tree(2.2, 0x6b4a2c, [0x4f8f3f, 0x6bae4a, 0x3d7836], 1, 11)) },
  chico: () => { for (const [x, z] of [[-.35, 0], [.4, .15]]) { cyl(x, 0, z, .32, .45, 0x9a6438, .38, 10); cyl(x, .45, z, .38, .45, 0x9a6438, .32, 10); for (const y of [.12, .72]) cyl(x, y, z, .38, .07, 0x4a4d58, .38, 10); cyl(x, .9, z, .3, .02, 0xb98446, .3, 10) } },
  luz: () => { cyl(0, 0, 0, .34, .14, 0x3f4254, .3, 8); rod([0, .14, 0], [0, 1.4, 0], .07, 0x3f4254); cyl(0, 1.35, 0, .16, .24, 0x3f4254, .36, 8); spike(0, 1.52, 0, .25, .75, glow(0xff9a30, 1.3), 0, 0, 6); spike(.06, 1.52, .08, .15, .5, glow(0xffe07a, 1.3), 0, 0, 5) },
}
M[13] = { // Círculo de los sabios
  trim: 0xffd36a, air: [0xfff0d8, 0x7a5a6a], glows: [[13, 11, 0xffc46a], [2.5, 2.5, 0xffc46a]],
  floor: (k, a, b) => { for (let y = 0, r = 0; y < b; y += 14, r++) for (let x = -(r % 3) * 14; x < a; x += 42) { k.fillStyle = pick(['#96502c', '#a25a33', '#8a4727', '#ab6338']); k.fillRect(x, y, 42, 14); k.fillStyle = '#5c2c1a'; k.fillRect(x, y, 42, 1); k.fillRect(x, y, 1, 14) } frame(k, a, b, 12, 5, '#e0a93c'); disc(k, 13, 11, 4.8, '#33305f'); disc(k, 13, 11, 4.6, '#e0a93c', 3); disc(k, 13, 11, 3.9, '#8f86d8', 1.5); for (let i = 0; i < 12; i++) { const t = i * PI / 6; k.fillStyle = '#ffd98a'; k.save(); k.translate((13 + Math.cos(t) * 4.25) * U, (11 + Math.sin(t) * 4.25) * U); k.rotate(.78); k.fillRect(-4, -4, 8, 8); k.restore() } for (let i = 0; i < 46; i++) { const t = R(0, 6.28), r = R(0, 3.8); k.fillStyle = '#ffe9b0'; k.fillRect((13 + Math.cos(t) * r) * U, (11 + Math.sin(t) * r) * U, 2, 2) } },
  walls: () => {
    slab(0x6b3a22, 0xe0a93c)
    back(2.6, (i) => { at(0, 0, 0, 0, () => shelf(2.5, i % 3 === 1 ? 3.7 : 2.9)); if (i % 3 === 1) { ball(0, 4.1, .1, .3, glow(0xffe0a0, .9), 1, 2) } }, .3)
    at(-.1, 0, -.1, 0, () => { box(0, 0, 0, 1.2, 4.3, 1.2, 0x7a4426); box(0, 4.3, 0, 1.5, .18, 1.5, 0xe0a93c); ball(0, 4.9, 0, .5, mat(0x6f7ae0, { emissive: 0x5f6ae0, emissiveIntensity: .7 }), 1, 2) })
    at(9.7, 0, 1, -.1, () => { for (const s of [-.35, .35]) rod([s, 0, .5], [s, 3.1, -.5], .06, 0xc58f4a); for (let i = 1; i < 8; i++) rod([-.35, i * .4, .5 - i * .13], [.35, i * .4, .5 - i * .13], .045, 0xe0b06a) })
  },
  rim: () => { front(2.6, () => { box(0, -.52, .05, .6, .36, .08, 0xe0a93c); box(1.3, -.5, .05, .12, .4, .06, 0x3f1f16) }) },
  desk: { top: 0xa85a34, side: 0x7a3a24, dark: 0x33170f, trim: 0xffd36a, frame: 0xe0a93c, deco: () => { box(0, 0, 0, .5, .1, .36, 0x2f5f8f); box(.03, .1, 0, .44, .1, .32, 0xa8342f); box(-.02, .2, 0, .46, .1, .34, 0x3f7d4a); cyl(0, .3, 0, .07, .22, 0xfff4dc, .07, 8); spike(0, .52, 0, .05, .16, glow(0xffc04a, 1.4)) } }, seat: ['chair', 0x2f6a5a, 0x7a4426], sofa: [0x2f6a5a, 0x7a4426, 0x4a8f78], low: [0xa85a34, 0x5a2c1a, 0xffd36a],
  hito: () => { cyl(0, 0, 0, 1.2, .3, 0x7a4426, 1, 10); cyl(0, .3, 0, .22, .9, 0xe0a93c, .18, 8); ball(0, 2.25, 0, .8, 0x3f8fc0, 1, 3); for (const [x, y, z, r] of [[.35, 2.5, .6, .36], [-.4, 2.1, .6, .3], [.6, 2, .3, .26]]) ball(x, y, z, r, 0x6fb45a, .9, 1); for (const [r, a, b2] of [[1.15, 1.2, .3], [1.35, .4, .6], [1.55, 1.57, 0]]) { const o = ring(0, 2.25, 0, r, .05, 0xf0bf55); o.rotation.x = a; o.rotation.y = b2 } ball(1.3, 2.9, .2, .16, glow(0xffe0a0, 1)); ball(-1.4, 1.8, .4, .13, 0xe0705a) },
  grande: () => at(0, 0, 0, 0, () => { shelf(1.7, 3); box(0, 3.14, 0, .5, .1, .4, 0x33170f); ball(0, 3.5, 0, .3, 0x6f5a4a, 1.1, 1); for (const s of [-1, 1]) { ball(s * .12, 3.56, .24, .1, 0xffe07a); spike(s * .18, 3.7, .05, .08, .2, 0x5a4638) } }),
  chico: () => { let y = 0; for (let i = 0; i < 6; i++) { const h = R(.13, .2), o = box(R(-.08, .08), y, R(-.06, .06), R(.75, .95), h, .62, [0xa8342f, 0x2f5f8f, 0xc58f34, 0x3f7d4a, 0x6b3f86, 0xa8342f][i]); o.rotation.y = R(-.25, .25); y += h } at(0, y, 0, .2, () => { for (const s of [-1, 1]) { const p = box(s * .24, .03, 0, .48, .04, .56, 0xfff4dc); p.rotation.z = s * .16 } }) },
  luz: () => { cyl(0, 0, 0, .34, .1, 0xe0a93c, .3, 8); rod([0, .1, 0], [0, 1.5, 0], .06, 0xe0a93c); for (const x of [-.42, 0, .42]) { rod([0, 1.25, 0], [x, 1.5, 0], .045, 0xe0a93c); cyl(x, 1.5, 0, .12, .05, 0xe0a93c, .14, 8); cyl(x, 1.55, 0, .08, .32, 0xfff4dc, .08, 8); spike(x, 1.87, 0, .07, .26, glow(0xffb83c, 1.4)) } },
}
M[14] = { // Hangar de neón
  trim: 0xff5ce0, air: [0xdfe4ff, 0x5a5496], glows: [[13, 11, 0xff4fd8], [22, 9, 0x3fe0ff]],
  floor: (k, a, b) => { tiles(k, a, b, 72, 72, ['#34344a', '#3a3a52', '#2f2f44'], '#1d1d2e', '#46465f'); for (const [o, c] of [[16, '#ff4fd8'], [26, '#3fe0ff']]) { frame(k, a, b, o, 7, c + '40'); frame(k, a, b, o, 2.5, c) } k.fillStyle = '#ff4fd8'; for (let i = 0; i < 6; i++) k.fillRect((3 + i * 3.6) * U, 15.4 * U, 40, 3); k.strokeStyle = '#3fe0ff'; k.lineWidth = 3; k.beginPath(); for (let i = 0; i <= 6; i++) k.lineTo((13 + Math.cos(i * PI / 3) * 4.2) * U, (11 + Math.sin(i * PI / 3) * 4.2) * U); k.stroke(); for (let i = 0; i < 12; i++) { k.fillStyle = '#22222f'; const x = Math.floor(R(1, 25)) * U, y = Math.floor(R(1, 19)) * U; for (let j = 0; j < 4; j++) k.fillRect(x, y + j * 5, 22, 2) } },
  walls: () => {
    slab(0x25253a, 0xff5ce0); wall(1.6, 0x34344c, 0x4a4a68)
    back(2.6, i => { box(0, .2, .04, 2.2, 1.1, .08, 0x25253a); box(0, .35, .1, 1.7, .1, .04, glow(i % 2 ? 0xff4fd8 : 0x3fe0ff, 1.3)); box(0, 1.05, .1, 1.7, .06, .04, glow(i % 2 ? 0x3fe0ff : 0xff4fd8, 1.2)); box(-1.3, 0, 0, .3, 2.1, .4, 0x4a4a68) }, 0)
    const sign = (w, h, c, fn) => { box(0, 0, 0, w, h, .16, 0x1d1d2e); at(0, 0, .1, 0, () => { for (const y of [.06, h - .12]) box(0, y, 0, w - .1, .06, .04, glow(c, 1.4)); for (const x of [-1, 1]) box(x * (w / 2 - .08), .06, 0, .06, h - .12, .04, glow(c, 1.4)); fn() }) }
    at(6, 1.9, -.1, 0, () => sign(3.4, 1.7, 0xff4fd8, () => { for (let i = 0; i < 4; i++) box(-1.05 + i * .7, .45, 0, .42, i % 2 ? .8 : .5, .04, glow(0x3fe0ff, 1.4)) }))
    at(14.6, 1.9, -.1, 0, () => sign(2, 2.4, 0x3fe0ff, () => { rod([-.5, .5, 0], [0, 1.8, 0], .07, glow(0xff4fd8, 1.4)); rod([0, 1.8, 0], [.5, .5, 0], .07, glow(0xff4fd8, 1.4)); rod([-.3, 1, 0], [.3, 1, 0], .06, glow(0xffe05a, 1.4)) }))
    at(21.4, 1.9, -.1, 0, () => sign(3, 1.3, 0xffe05a, () => { for (let i = 0; i < 5; i++) box(-.9 + i * .45, .3, 0, .22, .3 + (i * 7 % 5) * .1, .04, glow(0xffe05a, 1.3)) }))
    at(-.1, 1.9, 6.4, PI / 2, () => sign(3.2, 1.8, 0x3fe0ff, () => { ring(0, .9, 0, .5, .07, glow(0xff4fd8, 1.4)); box(0, .85, 0, 1.8, .1, .04, glow(0x3fe0ff, 1.4)) }))
    at(-.1, 1.9, 14.4, PI / 2, () => sign(2.6, 1.5, 0xff4fd8, () => { for (let i = 0; i < 3; i++) box(0, .35 + i * .34, 0, 1.6 - i * .4, .1, .04, glow(0x3fe0ff, 1.4)) }))
    at(0, 0, 0, 0, () => { box(0, 0, 0, 1, 4.4, 1, 0x34344c); for (let i = 0; i < 6; i++) { box(0, .5 + i * .62, .52, .7, .1, .04, glow(i % 2 ? 0xff4fd8 : 0x3fe0ff, 1.3)); box(.52, .5 + i * .62, 0, .04, .1, .7, glow(i % 2 ? 0x3fe0ff : 0xff4fd8, 1.3)) } })
  },
  rim: () => { front(2.6, i => box(0, -.48, .06, 1.7, .13, .05, glow(i % 2 ? 0x3fe0ff : 0xff4fd8, 1.3))); front(5.2, (i, d) => cyl(1, -.95, -1, .5, .5, 0x34344c, .7, 10)) },
  desk: { top: 0x55557a, side: 0x34344c, dark: 0x15152a, trim: 0xff5ce0, frame: 0x3fe0ff, deco: () => { cyl(0, 0, 0, .2, .08, 0x25253a, .2, 10); clear(ball(0, .42, 0, .24, new T.MeshLambertMaterial({ color: 0xff8cf0, emissive: 0xff5ce0, emissiveIntensity: .9 }), 1, 1)) } }, seat: ['chair', 0xc04fe0, 0x25253a], sofa: [0x8a4fe0, 0x25253a, 0xff5ce0], low: [0x34344c, 0x15152a, 0x3fe0ff],
  hito: () => { cyl(0, 0, 0, 1.95, .28, 0x25253a, 1.85, 6); cyl(0, .28, 0, 1.6, .06, glow(0xff4fd8, 1.1), 1.6, 6); cyl(0, .34, 0, 1.45, .2, 0x34344c, 1.35, 6); for (const [x, z, h, c] of [[0, 0, 2.6, 0x3fe0ff], [-.6, .25, 1.6, 0xff4fd8], [.6, .1, 1.9, 0x8a6cff], [.1, .7, 1.1, 0xffe05a], [-.35, -.55, 2, 0xff4fd8], [.55, -.55, 1.3, 0x3fe0ff]]) { box(x, .54, z, .46, h, .46, 0x1d1d2e); for (let y = 0; y < h - .3; y += .3) { box(x, .7 + y, z + .24, .32, .1, .02, glow(c, 1.3)); box(x + .24, .7 + y, z, .02, .1, .32, glow(c, 1.3)) } } },
  grande: () => { cyl(0, 0, 0, .5, .2, 0x25253a, .45, 8); rod([0, .2, 0], [0, 2.9, 0], .09, 0x4a4a68); for (const [y, x, a, c] of [[1.2, .7, 1, 0x3fe0ff], [1.8, -.7, 1, 0xff4fd8], [2.4, .55, 1, 0x3fe0ff], [2.9, 0, 1, 0xff4fd8]]) { rod([0, y - .3, 0], [x, y, 0], .06, glow(c, 1.3)); ball(x, y + .2, 0, .4, mat(c, { emissive: c, emissiveIntensity: .75 }), .8, 1) } },
  chico: () => { box(0, 0, 0, .95, .62, .75, 0x34344c); box(0, .28, .38, .95, .07, .03, glow(0x3fe0ff, 1.3)); box(.48, .28, 0, .03, .07, .75, glow(0x3fe0ff, 1.3)); box(-.12, .62, 0, .62, .46, .55, 0x4a4a68); box(-.12, .82, .28, .62, .06, .03, glow(0xff4fd8, 1.3)); box(.2, .82, 0, .03, .06, .55, glow(0xff4fd8, 1.3)) },
  luz: () => { cyl(0, 0, 0, .34, .14, 0x25253a, .3, 8); cyl(0, .14, 0, .13, 1.9, glow(0x3fe0ff, 1.25), .13, 10); for (const y of [.6, 1.2]) cyl(0, y, 0, .19, .1, 0x34344c, .19, 10); cyl(0, 2.04, 0, .2, .14, 0x25253a, .16, 10) },
}
M[15] = { // Terraza de tejas
  trim: 0xffb04a, air: [0xe8e6ff, 0x5a5a88], glows: [[13, 11, 0xff7a3c], [22, 9, 0xff9a4a]],
  floor: (k, a, b) => { planks(k, a, b, ['#6f2f33', '#7a363a', '#64292e', '#813c3e'], '#3a161c', 18); for (let i = 0; i < 34; i++) { k.fillStyle = pick(['rgba(255,150,90,.22)', 'rgba(150,170,230,.2)', 'rgba(255,190,130,.16)']); const x = R(0, a), y = R(0, b); k.beginPath(); k.ellipse(x, y, R(16, 46), R(6, 16), 0, 0, 7); k.fill() } for (let i = 0; i < 70; i++) { k.strokeStyle = 'rgba(200,215,255,.45)'; k.lineWidth = 1; k.beginPath(); k.ellipse(R(0, a), R(0, b), R(3, 7), R(2, 4), 0, 0, 7); k.stroke() } },
  walls: () => {
    slab(0x4a2226, 0x5a6494); rail(0x8f2f2c, 0xe0a549, 1.2, 2.6)
    back(5.2, () => { for (const x of [-2.6]) { box(x, 0, 0, .3, 3.3, .3, 0x8f2f2c) } box(0, 3.2, 0, 5.3, .2, .3, 0x8f2f2c); for (let j = 0; j < 10; j++) { rod([-2.35 + j * .52, 3.78, -.25], [-2.35 + j * .52, 3.38, .62], .16, j % 2 ? 0x46507c : 0x56618f, .16, 6) } box(0, 3.72, -.28, 5.4, .22, .3, 0x3a4268); paper(0, 2.35, .3, 1.15); rod([0, 3.05, .3], [0, 3.3, .3], .03, 0x3a2028) }, 0)
    at(-.1, 0, -.1, 0, () => { box(0, 0, 0, .5, 3.6, .5, 0x8f2f2c); cyl(0, 3.6, 0, 1.3, .7, 0x46507c, .15, 4).rotation.y = PI / 4; ball(0, 4.4, 0, .16, 0xe0a549) })
  },
  rim: () => { front(.52, i => { rod([0, .02, -.2], [0, -.42, .4], .15, i % 2 ? 0x46507c : 0x56618f, .15, 6); cyl(0, -.5, .42, .15, .1, 0x3a4268, .15, 6) }); front(5.2, () => { box(0, -.5, .1, .5, .3, .5, glow(0xffa03c, .9)) }) },
  desk: { top: 0x8a3a38, side: 0x5a2428, dark: 0x2a1016, trim: 0xffb04a, legs: 'post', frame: 0xe0a549, deco: () => paper(0, 0, 0, .75) }, seat: ['cushion', 0xd9583c, 0x4a2226], sofa: [0x56618f, 0x5a2428, 0xd9583c], low: [0x8a3a38, 0x3a161c, 0xffb04a],
  hito: () => { box(0, 0, 0, 3.4, .3, 3.4, 0x7d8194); for (let i = 0; i < 3; i++) { const s = 1 - i * .24, y = .3 + i * 1.35; box(0, y, 0, 1.7 * s, .85, 1.7 * s, 0x8f2f2c); for (const [x, z] of [[0, .86], [.86, 0]]) box(x * s, y + .2, z * s, x ? .04 : .7 * s, .42, x ? .7 * s : .04, glow(0xffc46a, 1.1)); cyl(0, y + .85, 0, 1.85 * s, .5, 0x46507c, .85 * s, 4).rotation.y = PI / 4; cyl(0, y + .82, 0, 1.9 * s, .08, 0xe0a549, 1.9 * s, 4).rotation.y = PI / 4 } cyl(0, 4.3, 0, .06, .8, 0xe0a549, .04, 6); ball(0, 4.55, 0, .13, 0xe0a549) },
  grande: () => { for (const [x, z, h] of [[0, 0, 3.5], [.35, .2, 2.9], [-.3, .25, 3.1], [.05, -.3, 2.6]]) { for (let s = 0; s < h; s += .55) { cyl(x, s, z, .09, .53, 0x6fae5a, .09, 7); cyl(x, s + .5, z, .11, .05, 0x4f8a44, .11, 7) } for (let i = 0; i < 6; i++) { const a = R(0, 6.28), y = R(h * .45, h); rod([x, y, z], [x + Math.cos(a) * .55, y + .12, z + Math.sin(a) * .55], .09, pick([0x7fc45f, 0x5fa84f]), .01, 4) } } },
  chico: () => { cyl(0, 0, 0, .06, 1.25, 0x7a4a34, .05, 6); const c = cyl(0, .95, 0, 1, .46, 0xd9443c, .06, 10); for (let i = 0; i < 10; i++) { const a = i * PI / 5; rod([0, 1.42, 0], [Math.cos(a) * 1, .97, Math.sin(a) * 1], .025, 0xffe0b8) } ball(0, 1.46, 0, .07, 0xe0a549); cyl(0, 0, 0, .3, .1, 0x5a6278, .3, 10) },
  luz: () => { box(0, 0, 0, .5, .14, .5, 0x3a4268); box(0, .14, 0, .13, 1.9, .13, 0x8f2f2c); box(.28, 1.95, 0, .75, .1, .1, 0x8f2f2c); paper(.55, 1.2, 0, 1.15); },
}
const marble = { top: 0xfaf4e6, side: 0xe0d6c2, dark: 0x2f6a78 }
M[16] = { // Islas flotantes
  trim: 0x5fe8e0, air: [0xffffff, 0x9a9ac4], glows: [[13, 11, 0xaff5ff]],
  floor: (k, a, b) => { tiles(k, a, b, 36, 36, ['#f0e6d0', '#f6eedc', '#e9ddc4'], '#d0c0a0', '#fffaf0'); frame(k, a, b, 14, 8, '#36b8b0'); frame(k, a, b, 22, 3, '#e8b84a'); frame(k, a, b, 8, 3, '#e8b84a'); disc(k, 13, 11, 4.5, '#36b8b0', 7); disc(k, 13, 11, 4.15, '#e8b84a', 3); for (let i = 0; i < 8; i++) { const t = i * PI / 4; k.fillStyle = i % 2 ? '#e8b84a' : '#36b8b0'; k.beginPath(); k.moveTo((13 + Math.cos(t) * 3.9) * U, (11 + Math.sin(t) * 3.9) * U); k.lineTo((13 + Math.cos(t + .16) * 2.2) * U, (11 + Math.sin(t + .16) * 2.2) * U); k.lineTo((13 + Math.cos(t - .16) * 2.2) * U, (11 + Math.sin(t - .16) * 2.2) * U); k.fill() } },
  walls: () => {
    slab(0xdccfb4, 0xe8b84a)
    back(3.25, (i, t, s) => { column(-1.6, 0, 3.3, .3, 0xfaf4e6, 0xe8b84a); box(0, .0, 0, 3.2, .4, .3, 0xf0e6d0); if (i % 3 !== 2) { box(0, 3.3, 0, 3.4, .34, .7, 0xfaf4e6); box(0, 3.4, .36, 3, .1, .03, 0x36b8b0) } else { bush(0, .5, .1, .5, [0x7fc45f, 0x9fdc74], 6) } })
    at(.1, 0, .1, 0, () => { column(0, 0, 4.4, .46, 0xfaf4e6, 0xe8b84a); crystal(0, 4.5, 0, .28, 1.1, 0x5fe8e0) })
  },
  rim: () => { front(1.05, (i, deep) => { if (i % 4 === 1) { box(0, -.5, .05, .5, .36, .06, 0x36b8b0) } cloud(0, -.62 - R(0, Math.min(.9, deep * .3)), -.1, R(.6, .95), 4) }) },
  desk: { ...marble, trim: 0x5fe8e0, frame: 0xe8b84a, deco: () => { for (const x of [-.16, .16]) cyl(x, 0, 0, .06, .34, 0xfaf4e6, .05, 6); box(0, .34, 0, .52, .08, .26, 0xe8b84a); ball(0, .55, 0, .13, glow(0x7ff5ee, 1)) } }, seat: ['cushion', 0x5fd0d8, 0xe8b84a], sofa: [0x8fdfe6, 0xf0e6d0, 0xffd98a], low: [0xfaf4e6, 0xe8b84a, 0x5fe8e0],
  hito: () => { cyl(0, 0, 0, 1.95, .24, 0xf0e6d0, 1.95, 14); cyl(0, .24, 0, 1.55, .2, 0xfaf4e6, 1.5, 14); for (let i = 0; i < 6; i++) { const a = i * PI / 3; column(Math.cos(a) * 1.35, Math.sin(a) * 1.35, 2.1, .13, 0xfaf4e6, 0xe8b84a, .4) } cyl(0, 2.5, 0, 1.65, .2, 0xfaf4e6, 1.65, 14); cyl(0, 2.7, 0, 1.55, .08, 0xe8b84a, 1.55, 14); const o = ball(0, 2.75, 0, 1.35, 0x5fc8cc, .72, 2); crystal(0, 3.6, 0, .16, .7, 0xffe08a); ball(0, 1.35, 0, .42, glow(0x9ffaf4, 1.1), 1.25, 0) },
  grande: () => { cyl(0, 0, 0, .62, .6, 0xfaf4e6, .75, 10); cyl(0, .56, 0, .78, .1, 0xe8b84a, .78, 10); for (let i = 0; i < 6; i++) ball(0, .95 + i * .42, 0, .62 - i * .085, pick([0x5aa85a, 0x6fbe66]), 1, 2) },
  chico: () => { cyl(0, 0, 0, .28, .14, 0xe8b84a, .34, 10); cyl(0, .14, 0, .2, .4, 0xfaf4e6, .42, 12); cyl(0, .54, 0, .45, .08, 0xe8b84a, .45, 12); flowers(0, 0, .3, [0xffffff, 0xffa9c9, 0xffd36a], 9, .56); bush(0, .66, 0, .32, [0x7fc45f, 0x9fdc74], 5) },
  luz: () => { cloud(0, .28, 0, .45, 4); rod([0, .3, 0], [0, 1.5, 0], .08, 0xe8b84a); ring(0, 1.95, 0, .42, .06, 0xe8b84a); ball(0, 1.95, 0, .27, glow(0xffe9a0, 1.15), 1, 2) },
}
M[19] = { // Colonia lunar
  trim: 0x5fc8ff, air: [0xf4f6ff, 0x6a6c94], glows: [[13, 11, 0x7fd0ff]],
  floor: (k, a, b) => { tiles(k, a, b, 60, 60, ['#a9adb8', '#b2b6c0', '#a1a5b0'], '#7d8190', '#c2c6ce'); for (let x = 0; x < a; x += 60) for (let y = 0; y < b; y += 60) { k.fillStyle = '#6f7382'; for (const [p, q] of [[7, 7], [51, 7], [7, 51], [51, 51]]) k.fillRect(x + p, y + q, 3, 3) } const hz = (x, y, w, h) => { k.save(); k.beginPath(); k.rect(x, y, w, h); k.clip(); k.fillStyle = '#ffb52e'; k.fillRect(x, y, w, h); k.fillStyle = '#33343f'; for (let i = -h; i < w + h; i += 22) { k.beginPath(); k.moveTo(x + i, y + h); k.lineTo(x + i + 11, y + h); k.lineTo(x + i + 11 + h, y); k.lineTo(x + i + h, y); k.fill() } k.restore() }; hz(10, 10, a - 20, 11); hz(10, b - 21, a - 20, 11); disc(k, 13, 11, 4.2, '#ffb52e', 4); disc(k, 13, 11, 3.7, '#d8dce6', 2) },
  walls: () => {
    slab(0x7d8190, 0xffb52e); wall(1.1, 0xb2b6c0, 0xd8dce6)
    back(2.6, i => { box(0, .16, .05, 2, .72, .1, 0x8d91a0); box(0, .5, .12, 1.3, .1, .03, glow(i % 2 ? 0x5fc8ff : 0xffb52e, 1.2)); box(-1.3, 0, -.05, .34, 1.5, .5, 0xd8dce6) }, 0)
    at(5.4, 1, -.2, 0, () => { box(0, 0, 0, 1.6, .4, .9, 0x8d91a0); rod([0, .4, 0], [0, 1.3, 0], .13, 0xb2b6c0); at(0, 1.6, .1, .5, g => { g.rotation.x = -.5; const o = cyl(0, 0, 0, .2, .45, 0xf0f3f8, 1.25, 16); rod([0, .3, 0], [0, 1.2, 0], .05, 0x8d91a0); ball(0, 1.25, 0, .12, glow(0xff6a5a, 1.2)) }) })
    at(14.5, .9, -.7, 0, () => { ball(0, 0, 0, 1.7, 0xe6e9f0, 1, 3); ring(0, .25, 0, 1.66, .07, 0xffb52e).rotation.x = PI / 2; for (const a of [1, 1.57, 2.14]) ball(Math.cos(a) * 1.35, .8, Math.sin(a) * 1.35, .28, glow(0x7fd0ff, 1), 1, 1) })
    at(22.4, 0, .1, 0, () => { box(0, 0, 0, 2.7, 2.7, .4, 0x8d91a0); box(0, .05, .12, 2.1, 2.35, .3, 0x4a4d5e); box(-.52, .1, .2, 1, 2.2, .24, 0xe6e9f0); box(.52, .1, .2, 1, 2.2, .24, 0xe6e9f0); box(0, 2.45, .25, 1.4, .13, .1, glow(0x5cff9d, 1.3)) })
    at(-.3, 0, 8, PI / 2, () => { for (const x of [-1.2, 0, 1.2]) { cyl(x, 0, 0, .5, 2.2, 0xe6e9f0, .5, 12); ball(x, 2.2, 0, .5, 0xe6e9f0, .6, 2); cyl(x, 1.1, 0, .53, .16, 0xffb52e, .53, 12) } })
    at(-.3, 0, 15.6, PI / 2, () => { rod([0, 0, 0], [0, 4, 0], .1, 0x8d91a0); for (const y of [2, 2.8, 3.5]) rod([-.6, y, 0], [.6, y, 0], .05, 0xb2b6c0); ball(0, 4.1, 0, .16, glow(0xff5a5a, 1.4)) })
  },
  rim: () => { front(2.6, i => { box(0, -.5, .05, 1.4, .26, .08, 0xffb52e); box(1.3, -.55, .05, .3, .5, .16, 0xd8dce6) }); under([0x8d8f9a, 0x7a7c88, 0x9c9ea8], .9) },
  desk: { top: 0xf0f3f8, side: 0xb2b6c0, dark: 0x33374a, trim: 0x5fc8ff, frame: 0xffb52e, deco: () => { ball(0, .3, 0, .24, 0xd4d6de, 1, 2); for (const [x, y, z] of [[.1, .4, .18], [-.08, .24, .2], [.14, .22, .14]]) ball(x, y, z, .07, 0xa4a6b2); cyl(0, 0, 0, .16, .08, 0xffb52e, .1, 8) } }, seat: ['chair', 0xffb52e, 0x8d91a0], sofa: [0xf0f3f8, 0x8d91a0, 0x5fa8e0], low: [0xf0f3f8, 0x8d91a0, 0x5fc8ff],
  hito: () => { for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; rod([Math.cos(a) * .8, 1, Math.sin(a) * .8], [Math.cos(a) * 1.75, .12, Math.sin(a) * 1.75], .08, 0xb2b6c0); cyl(Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75, .3, .1, 0x8d91a0, .3, 10) } cyl(0, .55, 0, .5, .4, 0x4a4d5e, .3, 10); cyl(0, .9, 0, 1.15, .85, 0xe0a93c, 1.15, 8); cyl(0, 1.75, 0, .95, .95, 0xe6e9f0, .75, 8); cyl(0, 2.7, 0, .75, .4, 0xe6e9f0, .3, 8); for (const [x, z, r] of [[.62, .62, PI / 4]]) at(x, 2.15, z, r, () => { const o = cyl(0, 0, 0, .28, .1, glow(0x5fc8ff, 1), .28, 12); o.rotation.x = PI / 2 }); rod([0, 3.1, 0], [0, 3.7, 0], .04, 0x8d91a0); ball(0, 3.75, 0, .11, glow(0xff5a5a, 1.4)); rod([.3, 3, .1], [.8, 3.4, .1], .04, 0x8d91a0); cyl(.85, 3.4, .1, .08, .14, 0xf0f3f8, .3, 10) },
  grande: () => { cyl(0, 0, 0, .75, .32, 0x8d91a0, .75, 12); cyl(0, 2.6, 0, .75, .24, 0x8d91a0, .75, 12); cyl(0, 2.55, 0, .7, .06, glow(0x8fe0ff, 1.2), .7, 12); ball(0, .35, 0, .5, 0x5b3d28, .5); at(0, .3, 0, 0, () => tree(1.45, 0x6b4a2c, [0x5cd684, 0x3fae68], .42, 8, .08)); clear(cyl(0, .32, 0, .7, 2.28, new T.MeshLambertMaterial({ color: 0xbfe8ff, transparent: true, opacity: .2, depthWrite: false }), .7, 14)) },
  chico: () => { rocks(0, .1, .5, [0x9c9ea8, 0x8d8f9a], 3); rod([0, 0, 0], [0, 1.9, 0], .045, 0xd8dce6); box(.42, 1.35, 0, .8, .5, .04, 0x5fa8e0); box(.42, 1.55, .025, .8, .1, .02, 0xf0f3f8) },
  luz: () => { cyl(0, 0, 0, .32, .12, 0x8d91a0, .28, 8); rod([0, .1, 0], [0, 1.9, 0], .07, 0xd8dce6); box(0, 1.85, .1, .9, .34, .24, 0x4a4d5e); box(0, 1.9, .23, .78, .22, .03, glow(0xe8f6ff, 1.3)) },
}

// --- Dibujo ------------------------------------------------------------------
function lights(scene, m, night, tx = W / 2, tz = D / 2, reach = 24) {
  const [sky, ground] = m.air
  scene.add(new T.HemisphereLight(night ? new T.Color(sky).lerp(new T.Color(0x7f8cf0), .6) : sky, night ? 0x38346c : ground, night ? .95 : 2.05))
  const l = new T.DirectionalLight(night ? 0xa9b6ff : new T.Color(sky).lerp(new T.Color(0xfff6e0), .5), night ? .65 : 1.75)
  l.position.set(tx + 6, 16, tz + 9); l.target.position.set(tx, 0, tz); l.castShadow = true; l.shadow.mapSize.setScalar(reach > 8 ? 4096 : 1024)
  Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 80 }); l.shadow.bias = -.002; l.shadow.normalBias = .03
  scene.add(l, l.target)
}
function cut(canvas, whole, min = 8) {
  const k = document.createElement('canvas'); k.width = canvas.width; k.height = canvas.height
  const g = k.getContext('2d', { willReadFrequently: true }); g.drawImage(canvas, 0, 0)
  if (whole) return { url: k.toDataURL(), x: 0, y: 0, w: k.width, h: k.height }
  const p = g.getImageData(0, 0, k.width, k.height).data
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1
  for (let y = 0; y < k.height; y++) for (let x = 0; x < k.width; x++) if (p[(y * k.width + x) * 4 + 3] > min) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(k, -x0, -y0)
  return { url: o.toDataURL(), x: x0, y: y0, w: o.width, h: o.height }
}
const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n
const dispose = scene => scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose() } })

let big, small
/** Dibuja un mundo: { rooms: {dia, noche}, sprites: {...} } */
window.build = id => {
  const m = M[id], images = {}, sprites = {}
  big ??= new Stage(PX, PY, SCALE); big.look(W / 2, 2.05, D / 2)
  for (const night of [false, true]) {
    seed(97 + id * 31)
    const scene = new T.Scene(), g = new T.Group(); scene.add(g); lights(scene, m, night); into(g)
    m.walls(); m.rim()
    const f = plane(W / 2, .01, D / 2, W, D, 0, new T.MeshLambertMaterial({ map: tex(W, D, m.floor) })); f.rotation.x = -PI / 2
    for (const [x, z, c] of m.glows) { halo(x, .6, z, 6, c, night ? .42 : .2); lamp(x, 2, z, c, night ? 26 : 9, 11) }
    if (night) for (const [x, z] of [[5, 5], [20, 5], [5, 15], [19, 15]]) lamp(x, 3.6, z, m.trim, 7, 9)
    images[night ? 'noche' : 'dia'] = cut(big.draw(scene, null), true).url
    dispose(scene)
  }
  const kinds = {
    mesa: [() => desk(m.desk), 0], 'mesa-girada': [() => desk(m.desk), 1],
    silla: [() => seats[m.seat[0]](m.seat[1], m.seat[2]), 0], 'silla-girada': [() => seats[m.seat[0]](m.seat[1], m.seat[2]), 1],
    hito: [m.hito, 0], grande: [m.grande, 0], chico: [m.chico, 0], luz: [m.luz, 0],
    banco: [() => sofa(...m.sofa), 0], 'banco-girado': [() => sofa(...m.sofa), 1], velador: [() => low(...m.low), 0],
  }
  small ??= new Stage(260, 260, SCALE)
  for (const [name, [fn, rot]] of Object.entries(kinds)) {
    const scene = new T.Scene(), g = new T.Group(); scene.add(g); lights(scene, m, false, 0, 0, 7); into(g); lamp(1.5, 4.4, 2, 0xfff4e4, 7, 9)
    seed(name.length * 7 + id * 13 + 5)
    at(0, 0, 0, rot ? PI / 2 : 0, fn); small.look(0, 1.9, 0)
    const c = cut(small.draw(scene)), o = small.project(0, 0, 0)
    images[name] = c.url
    const s = sprites[name] = { w: c.w, h: c.h, dx: round(c.x + c.w / 2 - o[0]), dy: round(c.y + c.h - o[1]) }
    if (name.startsWith('mesa')) {
      const quad = q => {
        const pt = (sx, sy) => { const v = new T.Vector3(q.x + sx * q.w / 2, q.y + sy * q.h, q.z + .03); if (rot) v.set(v.z, v.y, -v.x); return small.project(v.x, v.y, v.z).map((n, i) => n - (i ? c.y : c.x)) }
        const [a, b] = [pt(-1, 1), pt(1, 1)].sort((p, n) => p[0] - n[0]), lo = pt(-1, 0), hi = pt(-1, 1)
        return [a[0], a[1], b[0], b[1], lo[1] - hi[1]].map(v => round(v))
      }
      s.screens = [quad(PANE), quad(FRONTAL)]
    }
    // Su sombra, aparte: así acompaña al mueble al moverlo y nunca tapa a otro
    const hidden = []
    g.traverse(q => { if (q.isMesh) { if (q.userData.glass) q.visible = false; else { hidden.push(q); q.material = SOMBRA } } })
    const ground = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: .34 })); ground.rotation.x = -PI / 2; ground.receiveShadow = true; ground.userData.glass = true; scene.add(ground)
    const sh = cut(small.draw(scene), false, 30)
    images[name + '-sombra'] = sh.url; s.sombra = [sh.w, sh.h, round(sh.x + sh.w / 2 - o[0]), round(sh.y + sh.h - o[1])]
    dispose(scene)
  }
  return { images, sprites }
}
const SOMBRA = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
window.listo = Object.keys(M).map(Number)
