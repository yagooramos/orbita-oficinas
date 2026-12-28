/**
 * formas.js - piezas de construcción de los mundos (rocas, árboles, corales, cristales...).
 *
 * Se apoya en lib.js, el dibujante de las oficinas originales, para que todo salga con la
 * misma cámara isométrica, el mismo contorno y el mismo tamaño de píxel.
 */
import { T, R, pick, at, box, cyl, ball, ring, bush, glow, mat, tex, clear, halo } from './lib.js'
export const PI = Math.PI

/** Un cilindro entre dos puntos */
export function rod(a, b, r0, c, r1 = r0, n = 8) {
  const p = new T.Vector3(...a), q = new T.Vector3(...b), d = q.clone().sub(p), o = cyl(0, 0, 0, r0, d.length(), c, r1, n)
  o.position.copy(p).add(q).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
  return o
}
export const rock = (x, y, z, r, c, sy = .8) => { const o = ball(x, y + r * sy * .55, z, r, c, sy, 0); o.rotation.set(R(-.3, .3), R(0, 6), R(-.3, .3)); return o }
export const rocks = (x, z, r, cs, n = 4) => { for (let i = 0; i < n; i++) rock(x + R(-r, r), 0, z + R(-r, r) * .6, r * R(.35, .75), pick(cs)) }
export const spike = (x, y, z, r, h, c, tx = 0, tz = 0, n = 5) => rod([x, y, z], [x + tx * h, y + h, z + tz * h], r, c, .015, n)
export function crystal(x, y, z, r, h, c, tx = 0, tz = 0) {
  const m = mat(c, { emissive: c, emissiveIntensity: .32 }), k = .72
  rod([x, y, z], [x + tx * h * k, y + h * k, z + tz * h * k], r * .8, m, r, 6)
  rod([x + tx * h * k, y + h * k, z + tz * h * k], [x + tx * h, y + h, z + tz * h], r, m, .01, 6)
}
export const cluster = (x, y, z, s, cs, n = 6) => {
  crystal(x, y, z, .3 * s, 2.2 * s, pick(cs))
  for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + R(-.3, .3); crystal(x + Math.cos(a) * .3 * s, y, z + Math.sin(a) * .3 * s, R(.14, .24) * s, R(.8, 1.5) * s, pick(cs), Math.cos(a) * .42, Math.sin(a) * .42) }
}
export function palm(h = 3.4, lean = .5, coco = true, leaf = [0x3fae4c, 0x58c455, 0x2f8f45]) {
  let p = [0, 0, 0]
  for (let i = 1; i <= 7; i++) { const t = i / 7, q = [lean * t * t, h * t, lean * .5 * t * t]; rod(p, q, .2 - t * .05, i % 2 ? 0xa9743f : 0x94602f, .17 - t * .05); p = q }
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 2 * PI, c = pick(leaf); let q = [p[0], p[1], p[2]]
    for (let s = 1; s <= 4; s++) { const d = s * .42, n = [p[0] + Math.cos(a) * d, p[1] + .42 * Math.sin(s * .95) - s * s * .06, p[2] + Math.sin(a) * d]; const o = rod(q, n, .2 - s * .028, c, .17 - s * .032, 4); o.scale.z = .45; q = n }
  }
  if (coco) for (let i = 0; i < 3; i++) ball(p[0] + Math.cos(i * 2) * .2, p[1] - .2, p[2] + Math.sin(i * 2) * .2, .15, 0x70431f)
}
export function tree(h, trunk, leaves, r = 1, n = 9, thick = .2) {
  rod([0, 0, 0], [.08, h * .6, .05], thick * 1.3, trunk, thick)
  for (const [x, z] of [[.55, .1], [-.5, .25], [.05, -.5]]) rod([.08, h * .5, .05], [x * r, h * .82, z * r], thick * .7, trunk, thick * .4)
  bush(0, h, 0, r, leaves, n); bush(r * .55, h * .84, r * .2, r * .6, leaves, 4); bush(-r * .5, h * .86, r * .35, r * .6, leaves, 4)
}
/** Acacia: copa plana */
export function acacia(h = 3) {
  rod([0, 0, 0], [.15, h * .55, 0], .17, 0x7a4a2c, .12)
  for (const [x, y, z, r] of [[-.75, .95, .1, .8], [.7, .9, .2, .75], [.05, 1.08, -.3, .85]]) { rod([.15, h * .52, 0], [x, h * y, z], .09, 0x7a4a2c, .05); for (let i = 0; i < 4; i++) { const o = ball(x + R(-.35, .35), h * y + R(0, .12), z + R(-.3, .3), r * R(.55, .8), pick([0x7f9a35, 0x93ad3f, 0x68842c]), .32, 1); o.castShadow = true } }
}
export function branchCoral(c, h = 1.4, n = 4) {
  const grow = (p, d, l, r, k) => { const q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]; rod(p, q, r, c, r * .82, 6); if (!k) { ball(...q, r * 1.05, new T.Color(c).lerp(new T.Color(0xffffff), .35).getHex()); return } for (const s of [-1, 1]) { const a = R(0, 6); grow(q, [d[0] * .6 + Math.cos(a) * .5 * s, .85, d[2] * .6 + Math.sin(a) * .5 * s], l * .74, r * .78, k - 1) } }
  for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + .4; grow([Math.cos(a) * .12, 0, Math.sin(a) * .12], [Math.cos(a) * .45, .9, Math.sin(a) * .45], h * .36, .1 * h / 1.2, 2) }
}
export function fanCoral(c, h = 1.6) { for (let i = 0; i < 9; i++) { const a = PI * (.12 + i / 8 * .76), l = h * (.72 + .28 * Math.sin(a)); rod([0, 0, 0], [Math.cos(a) * l * .8, Math.sin(a) * l, 0], .07, c, .13, 5) } for (const k of [.45, .72]) for (let i = 0; i < 8; i++) { const p = j => { const a = PI * (.12 + j / 8 * .76); return [Math.cos(a) * h * k * .8, Math.sin(a) * h * k, .02] }; rod(p(i), p(i + 1), .05, c) } }
export function tubeCoral(c, h = 1, n = 5) { for (let i = 0; i < n; i++) { const x = R(-.4, .4), z = R(-.35, .35), l = h * R(.5, 1); cyl(x, 0, z, .13, l, c, .17, 8); cyl(x, l, z, .1, .02, 0x40203c, .1, 8) } }
export function kelp(h = 2.4, c = [0x3f9d62, 0x2c7d58, 0x5cbf68], n = 4) { for (let i = 0; i < n; i++) { let p = [R(-.35, .35), 0, R(-.3, .3)]; const f = R(0, 6), k = pick(c); for (let s = 1; s <= 7; s++) { const q = [p[0] + Math.sin(s * 1.1 + f) * .14, h * s / 7 * (1 - i * .1), p[2] + Math.cos(s + f) * .06]; const o = rod(p, q, .1, k, .08, 4); o.scale.x = 1.5; p = q } } }
/** Vieira abierta con su perla */
export function shell(s, c, c2, pearl = true) {
  const fan = (tilt, lift) => { for (let i = 0; i < 13; i++) { const a = PI * (.05 + i / 12 * .9), l = s * (.7 + .26 * Math.sin(a)), up = Math.sin(tilt), out = Math.cos(tilt), e = [Math.cos(a) * l, lift + Math.sin(a) * l * up, -.35 * s + Math.sin(a) * l * out]; rod([0, lift, -.35 * s], e, .05 * s, i % 2 ? c : c2, .125 * s, 8); ball(...e, .128 * s, i % 2 ? c : c2, 1, 1) } }
  fan(.12, .14 * s); fan(1.25, .18 * s)
  if (pearl) ball(0, .48 * s, .12 * s, .24 * s, glow(0xfff2fb, .8), 1, 2)
}
export function mushroom(x, z, h, r, cap, dots = 0xffefd0, light = 0) {
  rod([x, 0, z], [x + h * .06, h, z], r * .3, 0xf0dcb8, r * .22)
  const m = light ? mat(cap, { emissive: cap, emissiveIntensity: light }) : cap
  const o = ball(x + h * .06, h, z, r, m, .62, 2); o.position.y += r * .08; cyl(x + h * .06, h - r * .13, z, r * .9, .06, 0xffe2b5, r * .9, 14)
  if (dots) for (let i = 0; i < 9; i++) { const a = R(0, 6.28), t = R(.15, 1.1); ball(x + h * .06 + Math.cos(a) * Math.sin(t) * r * .95, h + r * .08 + Math.cos(t) * r * .6, z + Math.sin(a) * Math.sin(t) * r * .95, r * R(.09, .16), dots) }
}
export function column(x, z, h, r, c, gold = 0xe3b34a, y = 0) { cyl(x, y, z, r * 1.45, .16, c, r * 1.45, 12); cyl(x, y + .16, z, r, h - .36, c, r * .88, 12); cyl(x, y + h - .24, z, r * 1.15, .1, gold, r * 1.25, 12); box(x, y + h - .14, z, r * 2.8, .16, r * 2.8, c) }
export function lantern(x, y, z, s, c = 0xffc65a, frame = 0x4a2f24) { cyl(x, y, z, .24 * s, .07, frame, .24 * s, 6); cyl(x, y + .07, z, .19 * s, .42 * s, glow(c, 1.15), .19 * s, 6); for (let i = 0; i < 6; i++) { const a = i * PI / 3; box(x + Math.cos(a) * .2 * s, y + .07, z + Math.sin(a) * .2 * s, .04, .42 * s, .04, frame) } cyl(x, y + .07 + .42 * s, z, .3 * s, .2 * s, frame, .05, 6) }
export function post(h, c, light, frame) { cyl(0, 0, 0, .3, .14, c, .24, 8); cyl(0, .14, 0, .09, h, c, .08, 8); lantern(0, h + .1, 0, 1.15, light, frame) }
/** Farolillo de papel */
export const paper = (x, y, z, s, c = 0xff5a3c) => { cyl(x, y, z, .14 * s, .06, 0x3a2028, .14 * s, 10); ball(x, y + .32 * s, z, .3 * s, mat(c, { emissive: c, emissiveIntensity: .75 }), .95, 2); cyl(x, y + .58 * s, z, .14 * s, .06, 0x3a2028, .14 * s, 10) }
export function books(x, y, z, w, h = .42, d = .3) { let p = -w / 2; while (p < w / 2 - .06) { const b = R(.07, .14), t = h * R(.7, 1); box(x + p + b / 2, y, z, b * .92, t, d, pick([0xa8342f, 0x2f5f8f, 0x3f7d4a, 0xc58f34, 0x6b3f86, 0x7d4a2a, 0xd8c79a])); p += b } }
export function shelf(w, h, wood = 0x7a4426, gold = 0xe0a93c) { box(0, 0, 0, w, h, .5, wood); const n = Math.round(h / .72); for (let i = 0; i < n; i++) { box(0, .12 + i * h / n, .1, w - .24, h / n - .16, .36, 0x3a1d14); books(0, .14 + i * h / n, .2, w - .32, h / n - .24, .22) } box(0, h, .03, w + .14, .14, .66, wood); box(0, h + .02, .37, w + .1, .05, .04, gold) }
export function flowers(x, z, r, cs, n = 6, y = 0) { for (let i = 0; i < n; i++) { const a = x + R(-r, r), b = z + R(-r, r) * .7, h = R(.22, .5); rod([a, y, b], [a, y + h, b], .025, 0x3c8a3e); ball(a, y + h, b, .1, pick(cs)); ball(a, y + h + .05, b, .045, 0xffe07a) } }
export const grass = (x, z, r, cs, n = 9, y = 0) => { for (let i = 0; i < n; i++) spike(x + R(-r, r), y, z + R(-r, r) * .7, .05, R(.25, .6), pick(cs), R(-.35, .35), R(-.2, .2), 4) }
export const vine = (x, y, z, l, c = [0x3f9a3d, 0x56b54a, 0x2f7c35]) => { for (let i = 0; i < l * 5; i++) { ball(x + R(-.06, .06), y - i * .2, z + R(-.03, .05), R(.09, .16), pick(c)) } }
export function lotus(x, y, z, s, c = 0x7ff4ff, c2 = 0xffffff) { const m = q => mat(q, { emissive: q, emissiveIntensity: .45 }); for (const [n, r, u, k] of [[8, .55, .22, c], [7, .4, .42, c], [5, .22, .55, c2]]) for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + u; const o = rod([x, y, z], [x + Math.cos(a) * r * s, y + u * s, z + Math.sin(a) * r * s], .1 * s, m(k), .02, 5); o.scale.x = 1.25 } ball(x, y + .2 * s, z, .13 * s, glow(0xffe58a, 1.1)) }
export const cloud = (x, y, z, r, n = 5, c = 0xf2f5ff) => { for (let i = 0; i < n; i++) ball(x + R(-r, r), y + R(-.12, .16) * r, z + R(-r, r) * .5, r * R(.42, .68), mat(pick([c, 0xffffff, 0xdfe6f8]), { emissive: c, emissiveIntensity: .1 }), .72, 2) }

// ---------------------------------------------------------------------------
// Suelos: se pintan a 24 píxeles por unidad
// ---------------------------------------------------------------------------
export const U = 24
export const planks = (k, a, b, cs, line, w = 18, across = false) => { const [m, n] = across ? [a, b] : [b, a]; for (let i = 0; i < m; i += w) { let p = -R(0, 90); while (p < n) { const l = R(80, 170); k.fillStyle = pick(cs); across ? k.fillRect(i, p, w, l) : k.fillRect(p, i, l, w); for (let g = 0; g < 4; g++) { k.fillStyle = line + '44'; const q = R(1, w - 2) | 0, s = R(12, 50), o = p + R(0, l - 50); across ? k.fillRect(i + q, o, 1, s) : k.fillRect(o, i + q, s, 1) } k.fillStyle = line; across ? k.fillRect(i, p, w, 2) : k.fillRect(p, i, 2, w); p += l } k.fillStyle = line; across ? k.fillRect(i, 0, 2, n) : k.fillRect(0, i, n, 2) } }
export const tiles = (k, a, b, w, h, cs, line, shine, shift = 0) => { for (let j = 0, r = 0; j < b; j += h, r++) for (let i = -(r % 2) * shift; i < a; i += w) { k.fillStyle = pick(cs); k.fillRect(i, j, w, h); if (shine) { k.fillStyle = shine; k.fillRect(i + 2, j + 2, w - 3, 1); k.fillRect(i + 2, j + 2, 1, h - 3) } k.fillStyle = line; k.fillRect(i, j, w, 2); k.fillRect(i, j, 2, h) } }
export const dabs = (k, a, b, base, cs, n = 1200, lo = 2, hi = 10) => { k.fillStyle = base; k.fillRect(0, 0, a, b); for (let i = 0; i < n; i++) { k.fillStyle = pick(cs); const w = R(lo, hi) | 0; k.fillRect(R(0, a) | 0, R(0, b) | 0, w, Math.max(1, w * R(.3, .7) | 0)) } }
export const patches = (k, a, b, cs, n = 26, lo = 20, hi = 70) => { for (let i = 0; i < n; i++) { k.fillStyle = pick(cs); k.beginPath(); k.ellipse(R(0, a), R(0, b), R(lo, hi), R(lo, hi) * .7, R(0, 3), 0, 7); k.fill() } }
/** Losas irregulares: celdas de Voronoi */
export const slabs = (k, a, b, cs, line, cell = 62, lineW = 2.2) => {
  const cols = Math.ceil(a / cell) + 2, rows = Math.ceil(b / cell) + 2, p = [], im = k.createImageData(a, b), rgb = c => { const q = new T.Color(c).convertLinearToSRGB(); return [q.r * 255, q.g * 255, q.b * 255] }, C = cs.map(rgb), L = rgb(line)
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) p.push([(i - .5 + R(.12, .88)) * cell, (j - .5 + R(.12, .88)) * cell, C[Math.floor(R(0, C.length))]])
  for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) {
    const ci = Math.floor(x / cell + .5), cj = Math.floor(y / cell + .5); let d1 = 1e9, d2 = 1e9, c = C[0]
    for (let j = Math.max(0, cj - 1); j <= Math.min(rows - 1, cj + 2); j++) for (let i = Math.max(0, ci - 1); i <= Math.min(cols - 1, ci + 2); i++) { const q = p[j * cols + i], d = Math.hypot(x - q[0], y - q[1]); if (d < d1) { d2 = d1; d1 = d; c = q[2] } else if (d < d2) d2 = d }
    const e = d2 - d1, v = e < lineW ? L : e < lineW + 2.5 ? c.map(n => Math.min(255, n * 1.13)) : c, o = (y * a + x) * 4
    im.data[o] = v[0]; im.data[o + 1] = v[1]; im.data[o + 2] = v[2]; im.data[o + 3] = 255
  }
  k.putImageData(im, 0, 0)
}
export const frame = (k, a, b, off, w, c) => { k.strokeStyle = c; k.lineWidth = w; k.strokeRect(off, off, a - off * 2, b - off * 2) }
export const disc = (k, x, y, r, c, w = 0) => { k.beginPath(); k.arc(x * U, y * U, r * U, 0, 7); if (w) { k.strokeStyle = c; k.lineWidth = w; k.stroke() } else { k.fillStyle = c; k.fill() } }
export { halo, clear, ring }
