/**
 * parajes.js - el terreno que rodea y sostiene la sala en cada paisaje.
 *
 * Usa las mismas unidades y la misma cámara que las salas: el suelo de la sala ocupa x 0..26,
 * z 0..20 e y = 0. El terreno queda más abajo, a la altura G. Depende del fondo y no de la base,
 * así cualquier sala se apoya en cualquier paisaje. Se dibuja en dos capas: el terreno completo,
 * que va detrás de la sala, y lo que crece pegado al borde delantero, que va por delante.
 */
import { T, seed, R, pick, into, at, box, cyl, ball, ring, bush, glow, mat, tex, lamp, clear, plane, Stage } from './lib.js'
import * as F from './formas.js'
import { M, W, D, SCALE, FOOT, lights, cut, dispose } from './mundos.js'
const { PI, rod, rock, rocks, spike, crystal, cluster, palm, tree, acacia, branchCoral, fanCoral, tubeCoral, kelp, mushroom, column, lantern, post, paper, books, shelf, flowers, grass, vine, lotus, cloud } = F

// --- Lienzo ----------------------------------------------------------------
export const TW = 1620, TH = 1000, OX = 330, OY = 120
const X0 = -18, Z0 = -21, LADO = 80, Q = 20
let G = -1.15, horizonte = 300, lejos, cerca
const enPantalla = (x, z) => [480 + (x - 13 - (z - 10)) * .7071 * SCALE, 320 + (x - 13 + z - 10) * .35355 * SCALE + (2.05 - G) * .866 * SCALE]
/** Distancia al borde de la sala y altura que puede tener algo ahí sin taparla */
function hueco(x, z) {
  const dx = Math.max(-x, 0, x - W), dz = Math.max(-z, 0, z - D), delante = (x > 0 && z > D) || (z > 0 && x > W)
  return { d: Math.hypot(dx, dz), alto: delante ? .41 * (Math.max(0, x - W) + Math.max(0, z - D)) - G : 7 - G }
}
let puestos = []
/** Reparte `n` cosas por la parte visible del terreno, separadas entre sí */
function siembra(n, gap, fn, { min = 1, max = 60, sube = 0 } = {}) {
  for (let i = 0, t = 0; i < n && t < n * 60; t++) {
    const x = R(X0, X0 + LADO), z = R(Z0, Z0 + LADO), [px, py] = enPantalla(x, z), { d, alto } = hueco(x, z)
    if (d < Math.max(min, gap * .6) || d > max || px < -330 || px > 1290 || py < horizonte + sube || py > 900) continue
    if (puestos.some(q => Math.hypot(q[0] - x, q[1] - z) < (q[2] + gap) / 2)) continue
    puestos.push([x, z, gap]); at(x, G, z, R(0, 6.28), () => fn(alto, i, d)); i++
  }
}
/** Lo mismo, pero en un punto concreto de la pantalla (píxeles de la escena de 960 × 640) */
function aqui(px, py, gap, fn, rot = 0) {
  const u = (px - 480) / (.7071 * SCALE), v = (py - 320 - (2.05 - G) * .866 * SCALE) / (.35355 * SCALE), x = 13 + (u + v) / 2, z = 10 + (v - u) / 2
  puestos.push([x, z, gap]); at(x, G, z, rot, () => fn(hueco(x, z).alto))
}
/** Recorre los dos cantos delanteros por fuera, a ras de terreno */
function orilla(paso, fn, fuera = .45) {
  into(cerca)
  for (let i = 0, p = paso / 2 - .3; p < W + .6; p += paso, i++) if (Math.abs(p - 8) > 2.1 || !escalon) at(p + R(-.2, .2), G, D + fuera + R(-.15, .25), 0, () => fn(i))
  for (let i = 0, p = paso / 2 - .3; p < D; p += paso, i++) at(W + fuera + R(-.15, .25), G, p + R(-.2, .2), PI / 2, () => fn(i))
  into(lejos)
}
let escalon = false
/** Peldaños desde la sala hasta el terreno */
function escalera(c, canto, ancho = 3) {
  escalon = true; into(cerca)
  at(8, G, D, 0, () => { for (let i = 0; i < 3; i++) { const h = -G * (1 - (i + 1) / 4); box(0, 0, .42 + i * .62, ancho, h, .64, c); box(0, h - .07, .72 + i * .62, ancho + .06, .1, .08, canto) } })
  into(lejos)
}

// --- Pintura del terreno -----------------------------------------------------
const cx = x => (x - X0) * Q, cz = z => (z - Z0) * Q
/** Contorno irregular de la sala, a `d` unidades de distancia */
function contorno(k, d, ola = .3, f = 0) {
  const p = [], w = a => d + Math.sin(a * 1.7 + f) * ola + Math.sin(a * .73 + f * 2) * ola
  for (let a = -d; a <= W + d; a += .5) p.push([a, -w(a)])
  for (let a = -d; a <= D + d; a += .5) p.push([W + w(a + 40), a])
  for (let a = W + d; a >= -d; a -= .5) p.push([a, D + w(a + 80)])
  for (let a = D + d; a >= -d; a -= .5) p.push([-w(a + 120), a])
  k.beginPath(); p.forEach(([x, z]) => k.lineTo(cx(x), cz(z))); k.closePath()
}
const cerco = (k, d, c, ola, f) => { k.fillStyle = c; contorno(k, d, ola, f); k.fill() }
function mancha(k, x, z, r, c, f = R(0, 9), chato = 1) {
  k.fillStyle = c; k.beginPath()
  for (let a = 0; a < 6.28; a += .16) { const q = r * (1 + Math.sin(a * 3 + f) * .12 + Math.sin(a * 5 + f * 2) * .08); k.lineTo(cx(x + Math.cos(a) * q), cz(z + Math.sin(a) * q * chato)) }
  k.closePath(); k.fill()
}
/** Trazos cortos paralelos a la pantalla: ondas del agua, arena o reflejos */
function trazos(k, n, cs, lo = 5, hi = 26, grosor = 2) {
  for (let i = 0; i < n; i++) { const x = R(0, LADO * Q), y = R(0, LADO * Q), l = R(lo, hi) * .7; k.strokeStyle = pick(cs); k.lineWidth = R(1, grosor); k.beginPath(); k.moveTo(x, y); k.lineTo(x + l, y - l); k.stroke() }
}
const motas = (k, n, cs, lo = 2, hi = 7) => { for (let i = 0; i < n; i++) { k.fillStyle = pick(cs); const w = R(lo, hi); k.fillRect(R(0, LADO * Q) | 0, R(0, LADO * Q) | 0, w | 0, Math.max(1, w * .6 | 0)) } }
const nubes = (k, n, cs, lo, hi) => { for (let i = 0; i < n; i++) mancha(k, R(X0, X0 + LADO), R(Z0, Z0 + LADO), R(lo, hi), pick(cs)) }
/** Oscurece el terreno junto a la sala para que se vea apoyada */
const apoyo = (k, c = '8,10,30', a = .075) => { for (let i = 0; i < 9; i++) cerco(k, 2.3 - i * .27, `rgba(${c},${a})`, .1, i) }
const agua = (k, fondo, cs, n = 5200) => { k.fillStyle = fondo; k.fillRect(0, 0, LADO * Q, LADO * Q); nubes(k, 60, cs.map(c => c + '38'), 2, 7); trazos(k, n, cs) }
const espuma = (k, cs, d = .9) => cs.forEach((c, i) => cerco(k, d - i * .28, c, .16, i * 2))
/** Sendero que baja desde los peldaños */
function sendero(k, cs, ancho = 2.6) {
  k.lineCap = 'round'; k.lineJoin = 'round'
  cs.forEach((c, i) => { k.strokeStyle = c; k.lineWidth = (ancho - i * .45) * Q; k.beginPath(); k.moveTo(cx(8), cz(D)); k.bezierCurveTo(cx(8), cz(27), cx(13), cz(28), cx(10), cz(36)); k.bezierCurveTo(cx(8), cz(42), cx(16), cz(46), cx(18), cz(58)); k.stroke() })
}
function suelo(pinta, brillo = 0) {
  const t = tex(LADO, LADO, k => { k.imageSmoothingEnabled = false; pinta(k) }, Q), o = plane(X0 + LADO / 2, G, Z0 + LADO / 2, LADO, LADO, 0, new T.MeshLambertMaterial({ map: t, ...(brillo ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: brillo } : {}) }))
  o.rotation.x = -PI / 2; return o
}
/** Lo que sostiene la sala, entre el terreno y su canto */
const cimiento = (c, mete = .25) => box(W / 2, G, D / 2, W - mete, -G - .3, D - mete, c)
const tablones = (c, n = 9) => { for (let i = 0; i <= n; i++) { cyl(i * W / n, G, D - .2, .22, -G, c, .22, 8); cyl(W - .2, G, i * D / n, .22, -G, c, .22, 8) } }
const islote = (r, h, cs, techo) => { cyl(0, 0, 0, r, h, pick(cs), r * .9, 9); if (techo) cyl(0, h, 0, r * .92, .14, techo, r * .86, 9) }
const nenufar = (r, c) => { const o = cyl(0, 0, 0, r, .06, c, r, 14); o.castShadow = false }
/** Caja con ventanas encendidas */
function edificio(w, d, h, { pared, luces, techo, paso = [1.1, 1.3], raya }) {
  const cara = a => { const t = tex(a, h, (k, x, y) => { k.fillStyle = pared; k.fillRect(0, 0, x, y); for (let j = 9; j < y - 12; j += paso[1] * 20) for (let i = 7; i < x - 9; i += paso[0] * 20) { k.fillStyle = R() < .62 ? pick(luces) : '#0b1024'; k.fillRect(i, j, 11, 13) } if (raya) { k.fillStyle = raya; k.fillRect(0, 0, x, 3) } }, 20); return new T.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .75 }) }
  const o = new T.Mesh(new T.BoxGeometry(w, h, d), [cara(d), cara(d), mat(techo), mat(techo), cara(w), cara(w)])
  o.position.y = h / 2; o.castShadow = o.receiveShadow = true; at(0, 0, 0, 0, g => g.add(o))
}
function tejado(w, d, h, alto = 1.5) {
  edificio(w, d, h, { pared: '#43262b', luces: ['#ffb14f', '#ff8f3a', '#ffd071'], techo: 0x39405f, paso: [1.5, 1.8] })
  const l = Math.hypot(d / 2 + .5, alto), t = tex(w + 1, l, (k, a, b) => { for (let i = 0; i < a; i += 7) { k.fillStyle = pick(['#46507c', '#505b8a', '#3d466e']); k.fillRect(i, 0, 6, b); k.fillStyle = '#262c4a'; k.fillRect(i + 6, 0, 1, b) } for (let j = 0; j < b; j += 10) { k.fillStyle = '#2a305060'; k.fillRect(0, j, a, 2) } }, 20)
  for (const s of [-1, 1]) at(0, h + alto / 2, s * (d / 2 + .5) / 2, 0, g => { const o = box(0, -.09, 0, w + 1, .18, l, new T.MeshLambertMaterial({ map: t })); g.rotation.x = s * Math.atan2(alto, d / 2 + .5) })
  box(0, h + alto - .05, 0, w + 1.2, .24, .34, 0x2c3352); for (const s of [-1, 1]) for (const i of [-.3, .3]) paper(i * w, h - .75, s * (d / 2 + .4), .8, 0xff6a3c)
}
const arbolito = (alto, tronco, hojas) => { const h = Math.min(alto * .62, R(2.2, 3.6)); if (h > .9) tree(h, tronco, hojas, h * .42, 9, .2); else bush(0, .3, 0, .6, hojas, 6) }
const luzCerca = (c, n = 5) => { for (let i = 0; i < n; i++) lamp(4 + i * 6, .4, D + 2.5, c, 7, 7); for (let i = 0; i < n - 1; i++) lamp(W + 2.5, .4, 3 + i * 5, c, 7, 7) }

// --- Los veinte parajes --------------------------------------------------------
const S = {}
const hojaSelva = [0x2f8a34, 0x4fae34, 0x247a3c, 0x78cf3f]
S[0] = () => { // Río de la jungla
  escalera(0x8a4f28, 0xd89a4e)
  suelo(k => { agua(k, '#178a86', ['#2bb5a4', '#0f6f74', '#4fd6bd', '#137a7c']); nubes(k, 9, ['#2f7d3a'], 3, 6); for (const [x, z, r] of [[-7, 25, 9], [43, -7, 9], [36, 27, 7], [2, 41, 8]]) { mancha(k, x, z, r + .9, '#7fe6cf', r); mancha(k, x, z, r + .3, '#6b4a2a', r); mancha(k, x, z, r, '#3b8a35', r); for (let i = 0; i < 60; i++) mancha(k, x + R(-r, r) * .7, z + R(-r, r) * .7, R(.2, .7), pick(['#4fa53c', '#2f7432', '#67bb45'])) } espuma(k, ['#57d3bf', '#bff5e6', '#0f5f62']); sendero(k, ['#5a3a22', '#a9713c'], 2.4); apoyo(k) })
  cimiento(0x3a2a1c, 1.2); tablones(0x6b4226)
  siembra(14, 5, a => arbolito(a, 0x5f3c22, hojaSelva), { min: 5 }); siembra(18, 2.6, a => { const h = Math.min(a * .7, 2.6); h > 1.2 ? palm(h, .4, false) : grass(0, 0, .7, hojaSelva, 14) }, { min: 2.4 })
  siembra(30, 1.7, () => { rocks(0, 0, .8, [0x6f7a6a, 0x5c675c, 0x7f8a72], 3); bush(.3, .3, .1, .4, hojaSelva, 4) }); siembra(39, 1.4, () => { nenufar(R(.4, .8), pick([0x4fae3c, 0x67c24a])); if (R() < .4) lotus(0, .05, 0, .5, 0xff8fb5) }); siembra(39, 1.2, () => { grass(0, 0, .5, hojaSelva, 12); flowers(0, 0, .4, [0xff5a3c, 0xffa03c], 3) })
  orilla(1.15, i => { i % 3 === 0 ? bush(0, .45, 0, .62, hojaSelva, 7) : i % 3 === 1 ? (grass(0, 0, .55, hojaSelva, 13), flowers(0, 0, .3, [0xff4f3d, 0xffa03c], 3, .5)) : (rock(0, 0, 0, .55, 0x6f7a6a), vine(.2, 1.1, -.2, .9)) })
}
const corales = [0xff5f7a, 0xff9a4a, 0xb56cf0, 0xffd15a, 0xff7ac0, 0x36c6b8]
S[1] = () => { // Lecho del arrecife
  suelo(k => { k.fillStyle = '#d9c391'; k.fillRect(0, 0, 1600, 1600); nubes(k, 60, ['#e6d3a230', '#b9a98448', '#8fb8a840'], 2, 6); trazos(k, 3000, ['#c4ac7a', '#efdeb0', '#a9a184'], 8, 40, 3); motas(k, 700, ['#fff3d6', '#ff9fbd', '#a88f66']); nubes(k, 12, ['#4f8f94'], 1.5, 3.6); apoyo(k, '20,50,80') }, .12)
  cimiento(0xb98a78)
  siembra(16, 4, a => { rocks(0, 0, 1.5, [0x5a7f8c, 0x4a6a80, 0x6f8f94], 6); at(0, .5, 0, 0, () => branchCoral(pick(corales), Math.min(a * .6, R(1.8, 3)), 6)) }, { min: 2.6 }); siembra(24, 2.4, (a, i) => { const h = Math.min(a * .7, R(1.2, 2.2)); i % 2 ? fanCoral(pick(corales), h) : tubeCoral(pick(corales), h * .8, 7) }, { min: 1.8 })
  siembra(21, 2, a => kelp(Math.min(a * .8, 3.4), [0x3f9d62, 0x2c8d68, 0x5cbf68], 5)); siembra(36, 1.2, () => { const c = pick([0xff8a4a, 0xff6a8a, 0xffd15a]); for (let i = 0; i < 5; i++) rod([0, .08, 0], [Math.cos(i * 1.257) * .42, .05, Math.sin(i * 1.257) * .42], .12, c, .05, 5) }); siembra(30, 1.3, () => rocks(0, 0, .6, [0x7f9a9c, 0xcaa27a, 0x5a7f8c], 4))
  orilla(1.05, i => { i % 4 === 0 ? branchCoral(pick(corales), 1.15, 5) : i % 4 === 1 ? rocks(0, 0, .6, [0x6f8f94, 0xcaa27a], 4) : i % 4 === 2 ? kelp(1.4, undefined, 4) : tubeCoral(pick(corales), .9, 6) })
}
S[2] = () => { // Ruinas del abismo
  const luz = c => mat(c, { emissive: c, emissiveIntensity: .75 }), piedra = [0x24487a, 0x1c3a68, 0x2f5688]
  suelo(k => { F.slabs(k, 1600, 1600, ['#183a63', '#1c426c', '#15335a', '#204a74'], '#0c1f40', 74, 3); nubes(k, 44, ['#0d244880', '#2a5c8850'], 1.5, 6); trazos(k, 900, ['#2f74a8', '#3fc6e0'], 3, 12); apoyo(k) }, .25)
  cimiento(0x142e52); escalera(0x2f6f70, 0xd59a43)
  siembra(18, 4, a => { const h = Math.min(a * .75, R(1.4, 4)); column(0, 0, h, .5, 0x2f5f90, 0x4f8fc0); if (R() < .5) at(1.4, .3, .4, 0, () => { rod([-1, .2, 0], [1.2, .3, .5], .42, 0x2f5f90) }) }, { min: 3 }); siembra(24, 2.6, () => rocks(0, 0, 1.1, piedra, 6), { min: 1.6 })
  siembra(30, 1.9, a => branchCoral(luz(pick([0x3fd8f0, 0x5fb0ff, 0x4ff0d8])), Math.min(a * .7, R(1.1, 2.2)), 5)); siembra(18, 2, a => kelp(Math.min(a * .8, 3), [0x1f6a80, 0x2a8a8c, 0x1c5a78], 5)); siembra(21, 1.6, () => { for (let i = 0; i < 4; i++) ball(R(-.5, .5), R(.15, .3), R(-.4, .4), R(.1, .2), glow(pick([0xb58cff, 0x5ff5ff]), 1)) })
  orilla(1.2, i => { i % 3 === 0 ? branchCoral(luz(0x3fd8f0), 1.1, 4) : i % 3 === 1 ? rocks(0, 0, .65, piedra, 5) : kelp(1.4, [0x1f6a80, 0x2a8a8c], 4) }); luzCerca(0x3fc8ff)
}
const musgo = [0x4f7f34, 0x3f6a34, 0x6a9a3a, 0x35603a]
S[3] = () => { // Sotobosque
  escalera(0x7a4d2c, 0xc9945a)
  suelo(k => { k.fillStyle = '#3f6233'; k.fillRect(0, 0, 1600, 1600); nubes(k, 90, ['#4d763a', '#355530', '#5a8440', '#3a4f48'], 1, 4); motas(k, 5000, ['#6a9a45', '#2f4a2c', '#86b050', '#4a6a5a'], 2, 6); motas(k, 260, ['#ffd98a', '#ff9ac0', '#9ff5e2'], 3, 5); sendero(k, ['#4a3a2a', '#9a7a4c', '#b8955e'], 2.7); apoyo(k) })
  cimiento(0x4a3424)
  siembra(15, 5, a => { const h = Math.min(a * .62, R(2.8, 4.4)); h > 1.4 ? tree(h, 0x4a3530, [0x3a5f3c, 0x4a7a40, 0x35505a], h * .42, 10, .34) : bush(0, .4, 0, .9, musgo, 8) }, { min: 4 }); siembra(12, 3.4, a => { const h = Math.min(a * .62, R(1.2, 3.4)); mushroom(0, 0, h, h * .5, pick([0xf07a34, 0xf59a4a, 0xd8503c, 0xffb04a]), 0xffefd0, .25); mushroom(h * .5, .5, h * .45, h * .24, 0xf59a4a) }, { min: 2 })
  siembra(14, 2.6, () => { for (let i = 0; i < 5; i++) { const t = i * 1.3; rod([0, .7, 0], [Math.cos(t) * 2, -.1, Math.sin(t) * 2], .3, 0x4f3a2c, .1) } cyl(0, 0, 0, .8, .9, 0x5a4230, .65, 9); cyl(0, .9, 0, .62, .05, 0xb98a56, .62, 9) }, { min: 2 })
  siembra(45, 1.3, () => { bush(0, .2, 0, .5, musgo, 5); grass(.2, .2, .5, musgo, 8) }); siembra(33, 1.1, () => { for (let i = 0; i < 3; i++) mushroom(R(-.4, .4), R(-.4, .4), R(.3, .6), R(.16, .28), pick([0x5fe6d8, 0xf59a4a]), 0xffffff, .6) })
  orilla(1.05, i => { i % 4 === 0 ? mushroom(0, 0, 1, .5, pick([0xf59a4a, 0x5fe6d8]), 0xffefd0, .4) : i % 4 === 2 ? rocks(0, 0, .6, [0x6b7168, 0x5a6058], 4) : 0; bush(R(-.3, .3), .3, .1, .55, musgo, 6); grass(.2, .3, .5, musgo, 8) }); luzCerca(0xffb060, 4)
}
const florRosa = [0xffa9c9, 0xff8bb5, 0xffc6dc, 0xf77aa6]
S[4] = () => { // Jardín del estanque
  escalera(0x8d9296, 0xb4b9bb)
  suelo(k => { agua(k, '#7f79ad', ['#9a90c4', '#6a6a9e', '#c0a4cc', '#746fa6'], 4600); for (const [x, z, r] of [[-6, 25, 10], [6, 32, 9], [33, 27, 8], [20, 44, 13], [44, -6, 10]]) { mancha(k, x, z, r + .5, '#d3c3da', r); mancha(k, x, z, r, '#6d8a4e', r); for (let i = 0; i < 90; i++) mancha(k, x + R(-r, r) * .72, z + R(-r, r) * .72, R(.2, .8), pick(['#7c9a55', '#5d7a48', '#8aa85e'])) } cerco(k, 3, '#64814a', .5); cerco(k, 2.4, '#c9bd98', .2); trazos(k, 0, []); sendero(k, ['#64814a', '#c9bd98', '#d8cda9'], 3); for (let i = 0; i < 600; i++) { k.fillStyle = pick(['#ffb9d6', '#ff94bb', '#ffd9e8']); k.fillRect(R(0, 1600), R(0, 1600), 4, 3) } apoyo(k, '40,20,50') })
  cimiento(0x6f6a72)
  siembra(14, 5, a => arbolito(a * 1.1, 0x5f3c34, florRosa), { min: 4 }); siembra(14, 4, a => { const k = Math.min(1, a / 2.4); cyl(0, 0, 0, .45 * k, .2, 0x9a9ea0, .4 * k, 6); cyl(0, .2, 0, .18 * k, .8 * k, 0x9a9ea0, .18 * k, 8); cyl(0, 1 * k, 0, .3 * k, .45 * k, glow(0xffd27a, 1), .3 * k, 6); cyl(0, 1.45 * k, 0, .7 * k, .32 * k, 0x7d8285, .14 * k, 6) }, { min: 2.4 })
  siembra(33, 2, () => { rocks(0, 0, .9, [0x8d8f9c, 0x767a8c, 0xa4a6b0], 4); bush(.5, .2, .2, .4, [0x5f8a4a, 0x7aa055], 4) }); siembra(30, 1.4, () => { bush(0, .3, 0, .6, R() < .5 ? florRosa : [0x5f8a4a, 0x7aa055, 0x4a7345], 7) }); siembra(24, 1.3, () => { nenufar(R(.4, .7), 0x6f9a5a); if (R() < .5) lotus(0, .04, 0, .45, 0xffb0cc) })
  orilla(1.1, i => { i % 3 === 0 ? rocks(0, 0, .65, [0x8d8f9c, 0x767a8c, 0xa4a6b0], 5) : i % 3 === 1 ? bush(0, .35, 0, .6, florRosa, 7) : (bush(0, .25, 0, .5, [0x5f8a4a, 0x7aa055], 6), grass(0, .2, .5, [0x7aa055, 0x8ab860], 9)) })
}
const paja = [0xd9a83a, 0xc48f2e, 0xe8bf52, 0xa8772a]
S[5] = () => { // Pradera seca
  escalera(0xb8683f, 0xe59a5a)
  suelo(k => { k.fillStyle = '#c4852f'; k.fillRect(0, 0, 1600, 1600); nubes(k, 80, ['#d39a3c', '#b0702a', '#dca848', '#a8642c'], 1, 5); trazos(k, 5200, ['#e8b850', '#9a5f26', '#f2ca62', '#b97a2e'], 3, 13, 2); sendero(k, ['#a85f30', '#cd7a45', '#d98c54'], 3); cerco(k, 1.4, '#c06f3c', .4); apoyo(k, '60,20,20') })
  cimiento(0x9a4d2c)
  siembra(5, 9, a => { const h = Math.min(a * .75, R(3, 4.6)); h > 1.6 ? acacia(h) : grass(0, 0, .8, paja, 18) }, { min: 5 }); siembra(18, 3, () => rocks(0, 0, 1.2, [0x8a4a34, 0x76402f, 0xa0593a], 6), { min: 2 }); siembra(10, 3.4, a => { const h = Math.min(a * .7, R(1.4, 2.6)); for (let i = 0; i < 3; i++) spike(R(-.4, .4), 0, R(-.3, .3), .55, h * R(.6, 1), pick([0xb0623a, 0x9a5030]), 0, 0, 7) }, { min: 2.4 })
  siembra(170, 1, a => { for (let i = 0; i < 2; i++) grass(R(-.4, .4), R(-.4, .4), .6, paja, 14) }, { min: .9 }); siembra(18, 1.6, () => bush(0, .3, 0, .6, [0x9a8a35, 0x7f7a30, 0xb09a3c], 6))
  orilla(.8, i => { grass(0, 0, .55, paja, 16); if (i % 3 === 0) rocks(0, 0, .6, [0x8a4a34, 0xa0593a], 4) })
}
S[6] = () => { // Dunas y oasis
  escalera(0xe0c48c, 0x2fb5aa)
  suelo(k => { k.fillStyle = '#e0ac62'; k.fillRect(0, 0, 1600, 1600); for (let i = 0; i < 60; i++) { k.strokeStyle = pick(['#eec078', '#cf9850', '#f4cd8a']); k.lineWidth = R(3, 12); k.beginPath(); const z = R(-20, 60), f = R(0, 6); for (let x = X0; x < 62; x += 1) k.lineTo(cx(x), cz(z - x * .8 + 14 + Math.sin(x * .3 + f) * 1.3)); k.stroke() } trazos(k, 1500, ['#f4cd8a', '#c68c48'], 4, 16); for (const [x, z, r] of [[24, 34, 11], [40, 22, 8], [6, 40, 6]]) { mancha(k, x, z, r + 1.6, '#8aa04e', r); mancha(k, x, z, r + .8, '#c89a58', r); mancha(k, x, z, r + .2, '#a6f0e4', r); mancha(k, x, z, r - .3, '#2fa7ac', r); for (let i = 0; i < 90; i++) { const a = R(0, 6.28), q = R(0, r - 1); k.strokeStyle = pick(['#5fd0cc', '#1f8a98', '#8fe8de']); k.lineWidth = 2; const X = cx(x + Math.cos(a) * q), Y = cz(z + Math.sin(a) * q), l = R(4, 13); k.beginPath(); k.moveTo(X, Y); k.lineTo(X + l, Y - l); k.stroke() } } sendero(k, ['#c89a58', '#ead7ab'], 2.4); apoyo(k, '70,30,50') })
  cimiento(0xb8925a)
  siembra(9, 4.4, (a, i) => { const h = Math.min(2, a * .5), c = [0xc2417a, 0x1fa79c, 0xe0a93c][i % 3]; for (let j = 0; j < 4; j++) for (const s of [-1, 1]) rod([-1.35 + j * .9, h, 0], [-1.35 + j * .9, .15, s * 1.5], .47, j % 2 ? 0xf7eed0 : c, .47, 4); box(0, h - .02, 0, 3.4, .1, .1, 0x6a4026); box(.2, 0, 1.75, 2.2, .05, 1, c) }, { min: 4 }); siembra(8, 4, a => { const h = Math.min(a * .75, R(2.4, 4.2)); h > 1.2 ? palm(h, .5) : grass(0, 0, .7, [0x6f9a3c, 0x8ab04a], 12); rocks(0, .3, .5, [0xb07a5a, 0x9a6a58], 3) }, { min: 3 }); siembra(24, 2.2, () => rocks(0, 0, 1, [0xb07a5a, 0x9a6a58, 0xc8946a], 5)); siembra(33, 1.3, () => grass(0, 0, .6, [0x6f9a3c, 0x8ab04a, 0xa8b850], 12)); siembra(9, 2.6, () => { cyl(0, 0, 0, .3, .2, 0xb8502f, .5, 10); ball(0, .55, 0, .55, 0xc0603a, .95, 2); cyl(0, .95, 0, .24, .3, 0xb8502f, .34, 10) }, { min: 1.6 })
  orilla(1.2, i => { i % 3 === 0 ? rocks(0, 0, .65, [0xb07a5a, 0xc8946a], 5) : i % 3 === 1 ? grass(0, 0, .6, [0x6f9a3c, 0x8ab04a, 0xa8b850], 14) : (cyl(0, 0, 0, .3, .25, 0xc0603a, .42, 10), bush(0, .5, 0, .45, [0x5f9a3c, 0x7fb04a], 6)) })
}
S[7] = () => { // Bajío y mar abierto
  escalera(0xb98446, 0xe0b06a)
  suelo(k => { agua(k, '#17a3cf', ['#35c3e2', '#0f86bd', '#6fe0ee', '#1492c6'], 6500); const isla = [[-7, 26, 8], [38, 25, 7], [43, -8, 7]]; for (const [d, c] of [[5.4, '#35c3dc'], [4.3, '#6fe0e4'], [3.4, '#ffffff'], [3, '#e0c48c'], [2.6, '#f3dca8']]) { cerco(k, d, c, .55); for (const [x, z, r] of isla) mancha(k, x, z, r - 2.6 + d, c, r) } for (let i = 0; i < 500; i++) { k.fillStyle = pick(['#fff4cf', '#e0c48c', '#ff9f8a']); const a = R(-3, W + 3); k.fillRect(R() < .5 ? cx(a) : cx(W + R(0, 2)), R() < .5 ? cz(D + R(0, 2)) : cz(a), 3, 2) } sendero(k, ['#e0c48c00', '#ead09a00'], 2); apoyo(k, '40,60,90', .05) })
  cimiento(0xd8bc84)
  siembra(6, 6, a => { const h = Math.min(a * .75, R(2.6, 4.4)); rocks(0, 0, 1, [0x9a9088, 0x857c78], 4); if (h > 1.4) palm(h, .6); grass(0, .2, .7, [0x4fae4c, 0x7ccf5a], 10) }, { min: 4.4 }); siembra(27, 2.4, () => { rocks(0, 0, 1, [0x7f8a94, 0x6a7580, 0x9a9088], 5); for (let i = 0; i < 6; i++) ball(Math.cos(i) * 1.1, .02, Math.sin(i) * 1.1, .22, 0xffffff, .4) }, { min: 4 }); siembra(8, 4, a => { cyl(0, -.1, 0, .5, .7, 0xe8503c, .32, 10); cyl(0, .6, 0, .32, .2, 0xffffff, .2, 10); ball(0, .95, 0, .12, glow(0xffe07a, 1)) }, { min: 6 })
  orilla(1.2, i => { i % 4 === 0 ? rocks(0, 0, .6, [0x9a9088, 0xb0a698], 4) : i % 4 === 1 ? (grass(0, 0, .5, [0x4fae4c, 0x7ccf5a], 12), flowers(0, 0, .3, [0xff4f5a, 0xff7a5a], 3, .3)) : i % 4 === 2 ? (() => { for (let j = 0; j < 5; j++) rod([0, .1, 0], [Math.cos(j * 1.257) * .42, .06, Math.sin(j * 1.257) * .42], .12, 0xff8a4a, .05, 5) })() : bush(0, .3, 0, .5, [0x3f9e4c, 0x6cc25a], 6) })
}
const basalto = [0x3a3048, 0x2e263c, 0x4a3d56]
S[8] = () => { // Costra de lava
  escalera(0x4b4552, 0xff7a24)
  suelo(k => { k.fillStyle = '#ffb03a'; k.fillRect(0, 0, 1600, 1600); nubes(k, 60, ['#ff7a1c', '#ffd35a', '#ff5a14'], 1, 4); const t = document.createElement('canvas'); t.width = t.height = 1600; const h = t.getContext('2d', { willReadFrequently: true }); F.slabs(h, 1600, 1600, ['#352c42', '#3e334b', '#2c2438', '#463a52'], '#ff00ff', 92, 6); const im = h.getImageData(0, 0, 1600, 1600), p = im.data; for (let i = 0; i < p.length; i += 4) if (p[i] > 200 && p[i + 1] < 40 && p[i + 2] > 200) p[i + 3] = 0; h.putImageData(im, 0, 0); k.drawImage(t, 0, 0); for (const [x, z, r] of [[21, 33, 7], [38, 14, 5], [-6, 30, 5]]) { mancha(k, x, z, r + .8, '#7a2418', r); mancha(k, x, z, r, '#ff6a1c', r); mancha(k, x, z, r * .75, '#ffa52e', r); mancha(k, x, z, r * .4, '#ffe07a', r) } motas(k, 2200, ['#52455f', '#282034']); sendero(k, ['#282034', '#4b4058'], 2.4); apoyo(k, '10,0,15') }, .5)
  cimiento(0x241d30)
  siembra(24, 3, a => { const h = Math.min(a * .75, R(1.4, 4)); for (let i = 0; i < 4; i++) rod([R(-.6, .6), 0, R(-.5, .5)], [R(-.8, .8), h * R(.5, 1), R(-.6, .6)], R(.45, .8), pick(basalto), .16, 5) }, { min: 2.4 }); siembra(33, 1.8, () => { rocks(0, 0, .9, basalto, 5); if (R() < .5) spike(0, .1, 0, .3, .8, glow(0xff6a1c, 1), 0, 0, 5) })
  orilla(1.05, i => { rocks(0, 0, .65, basalto, 4); if (i % 3 === 0) rod([-.4, .06, .5], [.5, .06, .7], .14, glow(0xff8a2c, 1.2), .08); if (i % 4 === 1) spike(0, 0, 0, .35, 1.25, pick(basalto), 0, 0, 5) }); luzCerca(0xff6a1c, 6)
}
const hielo = [0x93d4f7, 0xbfeaff, 0x6fbdf0, 0xdff6ff]
S[9] = () => { // Banquisa
  escalera(0xbfeaff, 0xf6fcff)
  suelo(k => { agua(k, '#1f6f9c', ['#3a9abf', '#17567f', '#66d0c8', '#2a7fae'], 5200); const p = [[-7, 26, 9], [8, 35, 7], [33, 27, 7], [43, -7, 9], [22, 40, 5]]; for (let i = 0; i < 26; i++) p.push([R(-14, 50), R(-14, 50), R(.8, 2.6)]); for (const [x, z, r] of p) { mancha(k, x + .35, z + .35, r + .25, '#17567f', r); mancha(k, x, z, r + .15, '#7fd0ee', r); mancha(k, x, z, r, '#e8f7ff', r); mancha(k, x - r * .1, z - r * .1, r * .7, '#f9fdff', r) } cerco(k, 2.6, '#7fd0ee', .5); cerco(k, 2.3, '#e8f7ff', .5); sendero(k, ['#e8f7ff', '#cfeafa'], 3); apoyo(k, '20,60,120', .05) })
  cimiento(0x5fa6dc)
  siembra(20, 3.2, a => { const h = Math.min(a * .8, R(1.6, 4.2)); for (let i = 0; i < 5; i++) crystal(R(-.7, .7), 0, R(-.6, .6), R(.3, .55), h * R(.5, 1), pick(hielo), R(-.1, .1), R(-.1, .1)) }, { min: 2.6 }); siembra(8, 3.4, a => { const r = Math.min(1.5, a * .5); ball(0, 0, 0, r, 0xeaf7ff, 1, 2); for (let i = 1; i < 4; i++) ring(0, r * i * .24, 0, r * Math.sqrt(1 - (i * .24) ** 2), .035, 0x93c8ea).rotation.x = PI / 2; at(0, 0, 0, .7, () => { rod([0, .3, r * .6], [0, .3, r * 1.35], .5, 0xdff1fc, .5, 12); cyl(0, 0, 0, .01, .01, 0xffffff); rod([0, .3, r * 1.34], [0, .3, r * 1.36], .34, 0x24466f, .34, 12) }); rod([r * .8, 0, -.4], [r * .8, 2.1, -.4], .04, 0xc99a68); box(r * .8 + .35, 1.75, -.4, .7, .35, .03, 0xc8403c) }, { min: 2.6 })
  siembra(39, 1.7, () => { for (let i = 0; i < 3; i++) ball(R(-.6, .6), .05, R(-.5, .5), R(.4, .8), 0xf0faff, .5, 2) })
  orilla(1, i => { ball(0, .2, 0, R(.6, .8), 0xf0faff, .7, 2); if (i % 3 === 0) cluster(.2, .2, .1, .5, hielo, 4) })
}
const amatista = [0xb27aff, 0xd99aff, 0x8f5cf0, 0xf0b0ff], cueva = [0x3f2f66, 0x4d3a78, 0x33265a]
S[10] = () => { // Lago de la cueva
  escalera(0x5a4a7a, 0xf0b0ff)
  suelo(k => { F.slabs(k, 1600, 1600, ['#3f2f66', '#493874', '#38295c', '#54407f'], '#241a42', 80, 3); for (const [x, z, r] of [[22, 36, 11], [40, 20, 7], [-7, 34, 7]]) { mancha(k, x, z, r + .7, '#6a4fa0', r); mancha(k, x, z, r, '#2a4fb0', r); mancha(k, x, z, r * .8, '#3568c8', r); for (let i = 0; i < 90; i++) { const a = R(0, 6.28), q = R(0, r - .8), X = cx(x + Math.cos(a) * q), Y = cz(z + Math.sin(a) * q), l = R(4, 14); k.strokeStyle = pick(['#6fa0f0', '#b890ff', '#4fd0f0']); k.lineWidth = 2; k.beginPath(); k.moveTo(X, Y); k.lineTo(X + l, Y - l); k.stroke() } } motas(k, 1600, ['#7a5cb0', '#2c2050', '#c090ff']); apoyo(k) }, .18)
  cimiento(0x2c2050)
  siembra(24, 3.2, a => { cluster(0, 0, 0, Math.min(a * .4, R(.8, 1.7)), amatista, 7); rocks(0, .3, .8, cueva, 4) }, { min: 2.4 }); siembra(21, 2.6, a => { const h = Math.min(a * .75, R(1.4, 3.6)); spike(0, 0, 0, .7, h, pick(cueva), 0, 0, 7); spike(.7, 0, .3, .45, h * .5, pick(cueva), 0, 0, 7) }, { min: 2 }); siembra(33, 1.5, () => { rocks(0, 0, .8, cueva, 4); if (R() < .5) cluster(0, .1, 0, .35, [0x7fb0ff, 0x5fe0ff], 4) })
  orilla(1.1, i => { rocks(0, 0, .65, cueva, 4); if (i % 2) cluster(0, .15, .2, .48, i % 4 === 1 ? amatista : [0x7fb0ff, 0x5fe0ff], 5) }); luzCerca(0xa060ff, 5)
}
const cienaga = [0x1f6a5a, 0x2f8a6a, 0x3fa070, 0x2a5a50]
S[11] = () => { // Agua del pantano
  suelo(k => { agua(k, '#0f4a5c', ['#1c6f78', '#0b3a4c', '#2f9a92', '#135866'], 5200); for (const [x, z, r] of [[-7, 26, 7], [43, -6, 8], [36, 28, 5]]) { mancha(k, x, z, r + .5, '#2f8a80', r); mancha(k, x, z, r, '#1f4a3c', r); mancha(k, x, z, r * .8, '#2a6048', r) } trazos(k, 200, ['#8ff5e6', '#c8fff2'], 3, 9); espuma(k, ['#2f9a92', '#7ff0dc', '#0b3a4c']); apoyo(k) }, .18)
  cimiento(0x1c3a34)
  siembra(12, 5, a => { const h = Math.min(a * .62, R(2.8, 4.6)); if (h < 1.3) return grass(0, 0, .7, cienaga, 12); for (let i = 0; i < 6; i++) { const t = i * 1.05; rod([Math.cos(t) * .2, h * .35, Math.sin(t) * .2], [Math.cos(t) * 1.7, -.1, Math.sin(t) * 1.7], .2, 0x2f3a38, .1) } rod([0, h * .3, 0], [R(-.3, .3), h * .75, 0], .32, 0x2f3a38, .2); for (let i = 0; i < 3; i++) { const y = h * (.42 + i * .14), c = pick([0x6ff5e6, 0xff9fd8, 0xc8ff7a]); cyl(R(-.15, .15), y, .1, .5 - i * .1, .1, glow(c, .7), .62 - i * .12, 10) } }, { min: 4 })
  siembra(66, 1.7, (a, i) => { nenufar(R(.6, 1.2), pick([0x2f9a5a, 0x3fae5c, 0x258050])); if (i % 3 === 0) lotus(0, .05, 0, R(.6, 1), 0x7ff4ff) }); siembra(27, 1.7, a => { const h = Math.min(a, 2.1); for (let i = 0; i < 6; i++) { const x = R(-.4, .4), z = R(-.4, .4), q = h * R(.6, 1); rod([x, 0, z], [x, q, z], .04, 0x3fa070); cyl(x, q - .35, z, .08, .35, 0x7a5030) } })
  orilla(1.15, i => { i % 3 === 0 ? (nenufar(.85, 0x3fae5c), lotus(0, .05, 0, .8)) : i % 3 === 1 ? grass(0, 0, .5, [0x3fa070, 0x5fc080, 0x2f8a6a], 14) : rocks(0, 0, .6, [0x3a5a58, 0x2f4a4c], 4) }); luzCerca(0x4ff0d8, 5)
}
const prado = [0x5f9a3c, 0x7ab048, 0x4a8038, 0x93c054]
S[12] = () => { // Ladera del castillo
  escalera(0x8f929c, 0xc4c6cc)
  suelo(k => { k.fillStyle = '#6a8f42'; k.fillRect(0, 0, 1600, 1600); nubes(k, 90, ['#789f4a', '#5a7d3c', '#86ab54', '#6a8250'], 1, 4.5); motas(k, 5200, ['#8ab858', '#4a6a34', '#a4cc68'], 2, 6); motas(k, 420, ['#ffffff', '#ffd45a', '#c08af0', '#ff9ab8'], 3, 5); k.lineCap = 'round'; for (const [c, w] of [['#4f7048', 5.2], ['#d8e6f0', 4.4], ['#6f9ac8', 4]]) { k.strokeStyle = c; k.lineWidth = w * Q; k.beginPath(); k.moveTo(cx(62), cz(4)); k.bezierCurveTo(cx(44), cz(8), cx(40), cz(20), cx(36), cz(27)); k.bezierCurveTo(cx(30), cz(38), cx(34), cz(46), cx(24), cz(60)); k.stroke() } sendero(k, ['#5a6a3c', '#a89a7c', '#c0b190'], 3); for (let i = 0; i < 0; i++); apoyo(k, '20,20,50') })
  cimiento(0x6a6d78)
  siembra(11, 4.6, (a, i) => { const h = Math.min(2.2, a * .55), c = [0x24468f, 0xb8343c, 0xe8b84a][i % 3]; for (let j = 0; j < 10; j++) { const t = j * PI / 5, p = r => [Math.cos(t) * r, 0, Math.sin(t) * r]; const o = box(Math.cos(t) * 1.15, 0, Math.sin(t) * 1.15, .78, h * .5, .06, j % 2 ? 0xf4ecd8 : c); o.rotation.y = PI / 2 - t; rod([p(1.3)[0], h * .5, p(1.3)[2]], [0, h * 1.15, 0], .42, j % 2 ? 0xf4ecd8 : c, .03, 4) } rod([0, h, 0], [0, h * 1.5, 0], .04, 0x6b4a2c); box(.3, h * 1.35, 0, .55, .26, .03, c) }, { min: 3 }); siembra(12, 2.6, () => { for (const [x, y] of [[-.45, .42], [.45, .42], [0, 1.1]]) rod([x, y, -.5], [x, y, .5], .42, 0xe0b848, .42, 12) }); siembra(24, 2.8, () => rocks(0, 0, 1.2, [0x8a8590, 0x757280, 0x9c96a0], 6)); siembra(6, 5, a => { const h = Math.min(2, a * .5); edificio(2.6, 2.2, h, { pared: '#e0cfa8', luces: ['#ffc85a', '#6a4a3a'], techo: 0xa8483a, paso: [1.1, 1.4] }); for (const s of [-1, 1]) at(0, h + .5, s * .65, 0, g => { box(0, -.08, 0, 3.1, .16, 1.75, 0xb8503c); g.rotation.x = s * .7 }) }, { min: 6 })
  siembra(60, 1.2, () => { grass(0, 0, .5, prado, 11); flowers(0, 0, .5, [0xffffff, 0xffd45a, 0xc08af0, 0xff8aa8], 4) }); siembra(24, 1.6, () => bush(0, .35, 0, .7, prado, 7))
  orilla(1, i => { i % 3 === 0 ? rocks(0, 0, .65, [0x8a8590, 0x9c96a0], 5) : i % 3 === 1 ? bush(0, .35, 0, .6, prado, 7) : 0; grass(.2, .3, .5, prado, 10); flowers(-.2, .3, .4, [0xffffff, 0xffd45a, 0xc08af0], 3) })
}
S[13] = () => { // Gran sala de la biblioteca
  escalera(0x8a4a2a, 0xe0a93c, 4.4)
  suelo(k => { F.tiles(k, 1600, 1600, 50, 50, ['#7a4a2c', '#865432', '#6e4028', '#90603a'], '#3f2318', '#b98248'); trazos(k, 1600, ['#ffcf7a55', '#c98a4a66', '#3f231844'], 10, 50, 3); k.lineCap = 'butt'; for (const [c, w] of [['#d9a441', 5], ['#7a2030', 4.5], ['#93293a', 3.8]]) { k.fillStyle = c; k.fillRect(cx(8 - w / 2), cz(D), w * Q, 40 * Q) } for (let z = D + 1; z < 58; z += 2.2) { k.fillStyle = '#d9a441'; k.save(); k.translate(cx(8), cz(z)); k.rotate(.785); k.fillRect(-7, -7, 14, 14); k.restore() } apoyo(k, '20,5,10') }, .1)
  cimiento(0x4a2618, 0)
  siembra(18, 4.6, a => { const h = Math.min(a * .85, R(2.4, 4.8)); at(0, 0, 0, 0, g => { g.parent.rotation.y = pick([0, PI / 2]); h > 1.3 ? shelf(3.6, h) : books(0, 0, 0, 1.4, .5, .4) }) }, { min: 3 }); siembra(21, 2.4, a => { const h = Math.min(a * .8, 2.4); cyl(0, 0, 0, .4, .14, 0xe0a93c, .3, 10); cyl(0, .1, 0, .07, h, 0xe0a93c, .07, 8); for (const [x, z] of [[0, 0], [-.4, 0], [.4, 0]]) { if (x) rod([0, h * .8, 0], [x, h * .95, z], .05, 0xe0a93c); cyl(x, h, z, .09, .26, 0xfff4dc, .09, 8); spike(x, h + .26, z, .08, .26, glow(0xffb04a, 1.4)) } })
  siembra(45, 1.5, () => { let y = 0; for (let i = 0, n = 2 + R(0, 4) | 0; i < n; i++) { at(0, y, 0, R(-.4, .4), () => box(0, 0, 0, .95, .2, .66, pick([0xa8342f, 0x2f5f8f, 0x3f7d4a, 0xc58f34, 0x6b3f86]))); y += .2 } })
  orilla(1.35, i => { if (i % 3 === 2) { cyl(0, 0, 0, .16, .6, 0xfff4dc, .16, 8); spike(0, .6, 0, .1, .32, glow(0xffb04a, 1.4)); cyl(.3, 0, .15, .13, .35, 0xfff4dc, .13, 8); spike(.3, .35, .15, .08, .28, glow(0xffb04a, 1.4)) } else { let y = 0; for (let j = 0; j < 2 + i % 3; j++) { at(0, y, 0, R(-.4, .4), () => box(0, 0, 0, 1, .22, .7, pick([0xa8342f, 0x2f5f8f, 0x3f7d4a, 0xc58f34, 0x6b3f86]))); y += .22 } } }); luzCerca(0xffa850, 5)
}
const neon = [0x3fe0ff, 0xff4fd8, 0x9a6cff]
S[14] = () => { // Azoteas de la ciudad
  G = -8; const luces = ['#3fd8f0', '#2a90c8', '#ff5cc8', '#8ff0ff'], pared = ['#141c3c', '#1a2246', '#101630']
  suelo(k => { agua(k, '#0a1638', ['#123060', '#0c1c48', '#1c5088'], 3000); trazos(k, 1500, ['#3fd8f0', '#ff4fc8', '#2a7fd0'], 4, 22, 3); apoyo(k) }, .6)
  at(W / 2, G, D / 2, 0, () => edificio(W - .5, D - .5, -G - .3, { pared: '#161d40', luces, techo: 0x20264a, raya: '#ff5ce0' }))
  siembra(66, 5, (a, i, d) => { const h = Math.min(a * .9, R(3, 10.5)), w = R(3, 5), b = R(3, 5); at(0, 0, 0, 0, g => { g.parent.rotation.y = 0; edificio(w, b, h, { pared: pick(pared), luces, techo: 0x1c2346, raya: pick(['#3fe0ff', '#ff4fd8']) }); at(0, h, 0, 0, () => { for (const s of [-1, 1]) { box(0, 0, s * (b / 2 - .08), w, .16, .1, glow(pick(neon), 1.1)); box(s * (w / 2 - .08), 0, 0, .1, .16, b, glow(pick(neon), 1.1)) } i % 3 === 0 ? (box(.5, 0, .3, 1.2, .7, .9, 0x2c3560), cyl(.5, .7, .3, .35, .06, 0x141a34, .35, 10)) : i % 3 === 1 ? (rod([0, 0, 0], [0, 2, 0], .05, 0x4a5488), ball(0, 2, 0, .12, glow(0xff5a7a, 1.4))) : (cyl(-.4, 0, 0, .55, .9, 0x2c3560, .55, 10), box(.9, 0, -.5, .8, 1.1, .1, glow(pick(neon), 1))) }) }) }, { min: 3.2, sube: -30 })
  into(cerca); at(8, -.35, D, 0, () => { box(0, 0, 2.6, 2.4, .2, 5.2, 0x343c68); for (const s of [-1.2, 1.2]) box(s, .2, 2.6, .08, .1, 5.2, glow(0x3fe0ff, 1.2)) }); into(lejos)
}
S[15] = () => { // Barrio bajo la lluvia
  G = -6
  suelo(k => { agua(k, '#2a2c4c', ['#3a3f66', '#22243f', '#4a4f78'], 3000); trazos(k, 1500, ['#ff9a4a', '#e8683c', '#ffc46a'], 4, 20, 3); apoyo(k) }, .35)
  at(W / 2, G, D / 2, 0, () => edificio(W - .9, D - .9, -G - .4, { pared: '#4a2a2e', luces: ['#ffb14f', '#ff8f3a', '#ffd071'], techo: 0x39405f, paso: [1.9, 2.3] }))
  siembra(51, 6.4, (a, i) => { const h = Math.min(a * .68, R(2.2, 6)); at(0, 0, 0, 0, g => { g.parent.rotation.y = i % 2 * PI / 2; tejado(R(4.5, 6.4), R(3.6, 4.8), h, 1.5) }) }, { min: 4, sube: -20 }); siembra(14, 2.6, a => { const h = Math.min(a * .6, 3.4); if (h < 1.2) return; for (const s of [-1, 1]) cyl(s * .9, 0, 0, .08, h, 0x4a2a2e, .08, 6); for (let i = 0; i < 4; i++) ball(-.6 + i * .4, h - .2 - Math.sin((i + .5) / 4 * PI) * .3, 0, .2, glow(i % 2 ? 0xff8f4a : 0xe8503c, 1.1), 1.15, 1) }, { min: 2.6 })
  into(cerca); at(8, -.35, D, 0, () => { for (let i = 0; i < 9; i++) box(0, 0, .3 + i * .58, 2.4, .16, .5, i % 2 ? 0x8a3f34 : 0x7a342c); for (const s of [-1.2, 1.2]) for (let i = 0; i < 4; i++) { box(s, 0, .4 + i * 1.5, .16, .9, .16, 0x9a3a30); box(s, .7, 1.1 + i * 1.5, .12, .1, 1.5, 0x9a3a30) } }); into(lejos)
}
const nublado = 0xf6e6f6
S[16] = () => { // Isla en el cielo
  G = -1; horizonte = 240
  const roca = [0x9a7f86, 0x84707c, 0xb0949a]
  for (let i = 0; i < 9; i++) { const t = i / 9, k = 1 - t ** 1.3; box(W / 2 + R(-.5, .5), -.7 - (i + 1) * .95, D / 2 + R(-.5, .5), W * k * .96, 1, D * k * .96, pick(roca)) }
  for (let i = 0; i < 26; i++) { const e = R() < .55, p = R(.5, e ? W : D); at(e ? p : W, -1.2, e ? D : p, 0, () => { spike(0, 0, 0, R(.6, 1.1), -R(1.4, 3.4), pick(roca), 0, 0, 6) }) }
  G = -9; siembra(9, 9, a => { G = -9; at(0, R(1, 4), 0, 0, () => { cyl(0, 0, 0, 1.9, .5, 0x7fae4c, 1.9, 9); spike(0, .1, 0, 1.8, -3, pick(roca), 0, 0, 8); if (R() < .45) { const c = pick([0xf8708a, 0x7fb8e8, 0xffc94a]); box(0, 1.2, 0, .5, .4, .5, 0xb98446); for (const q of [-.22, .22]) rod([q, 1.6, 0], [q * 2, 2.3, 0], .02, 0x8a5a34); for (let i = 0; i < 8; i++) { const t = i * PI / 4; rod([Math.cos(t) * .3, 2.2, Math.sin(t) * .3], [Math.cos(t) * .85, 3.1, Math.sin(t) * .85], .16, i % 2 ? c : 0xfffaf2, .36, 5); rod([Math.cos(t) * .85, 3.1, Math.sin(t) * .85], [Math.cos(t) * .2, 3.9, Math.sin(t) * .2], .36, i % 2 ? c : 0xfffaf2, .14, 5) } ball(0, 3.05, 0, .85, 0xfffaf2) } else for (const s of [-1, 0, 1]) column(s * .8, 0, 1.6, .14, 0xfaf4e6, 0xe8b84a, .5) }) }, { min: 7 })
  G = -8; siembra(96, 3.6, a => { cloud(0, 0, 0, R(1.6, 3.2), 8, pick([nublado, 0xffffff, 0xe6d6f0])) }, { min: 1.6, sube: 90 })
  into(cerca); for (const [x, z] of [[2, D], [15, D], [W, 14], [W, 3], [22, D + 1]]) at(x, -1.6, z + .8, 0, () => cloud(0, 0, 0, 1.3, 7, nublado)); into(lejos)
}
S[17] = () => { // Estructura orbital
  G = -9; horizonte = 200
  const chapa = [0x4a5080, 0x3c4270, 0x5a6194]
  box(W / 2, -1.6, D / 2, W - 1, 1.3, D - 1, 0x3a406c); box(W / 2, -2.6, D / 2, W - 5, 1.2, D - 5, 0x2f3560); cyl(W / 2, -5.4, D / 2, 3, 3, 0x3c4270, 5.6, 14); cyl(W / 2, -5.5, D / 2, 2.4, .2, glow(0x6f8cff, 1.2), 2.4, 14)
  for (let i = 0; i < 12; i++) { box(1.6 + i * 2.1, -1.25, D - .46, 1, .5, .1, glow(i % 3 ? 0x7fa0ff : 0xffb04a, 1)); if (i < 9) box(W - .46, -1.25, 1.6 + i * 2.1, .1, .5, 1, glow(i % 3 ? 0x7fa0ff : 0xffb04a, 1)) }
  const panel = n => { rod([0, 0, 0], [0, 0, 11.5], .16, 0xaab0d8); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { box(s * 1.75, .1, 2.6 + i * 2.5, 3, .1, 2.2, 0x2f4fb0); for (let j = 0; j < 3; j++) box(s * 1.75, .2, 1.9 + i * 2.5 + j * .7, 3, .02, .06, 0x8fb0ff); box(s * 1.75 - .02, .2, 2.6 + i * 2.5, .06, .02, 2.2, 0x8fb0ff) } }
  at(18, -1.4, D, 0, () => panel(4)); at(W, -1.4, 7, PI / 2, () => panel(4))
  at(5.5, -1.3, D, 0, () => { box(0, -.1, 2.2, 1.6, .9, 4.4, 0x5a6194); cyl(0, -.5, 6.4, 2.6, .5, 0x4a5080, 2.6, 16); cyl(0, 0, 6.4, 2.1, .06, 0x6a72a8, 2.1, 16); ring(0, .06, 6.4, 1.6, .08, glow(0xffb04a, 1.2)).rotation.x = PI / 2; for (let i = 0; i < 8; i++) ball(Math.cos(i * .785) * 2.35, .1, 6.4 + Math.sin(i * .785) * 2.35, .13, glow(0x6fd0ff, 1.4)) })
  siembra(39, 4, () => { at(0, R(0, 7), 0, 0, () => { const r = R(.4, 1.5); rock(0, 0, 0, r, pick([0x6a5f8c, 0x544a78, 0x7f749c])); rock(r * .6, .2, .2, r * .6, 0x5f5484) }) }, { min: 5 })
}
S[18] = () => { // Placa base
  suelo(k => { k.fillStyle = '#0f4a2c'; k.fillRect(0, 0, 1600, 1600); nubes(k, 40, ['#12553233', '#0b3a2455'], 2, 6); for (let i = 0; i < 300; i++) { let x = Math.round(R(X0, 62)), z = Math.round(R(Z0, 59)); k.strokeStyle = pick(['#1f8a4a', '#1f8a4a', '#d9a83a', '#36c46a']); k.lineWidth = pick([3, 4, 6]); k.beginPath(); k.moveTo(cx(x), cz(z)); for (let j = 0; j < 3; j++) { const l = Math.round(R(2, 7)) * pick([-1, 1]); j % 2 ? x += l : z += l; k.lineTo(cx(x), cz(z)) } k.stroke(); k.fillStyle = '#e8c05a'; k.beginPath(); k.arc(cx(x), cz(z), 7, 0, 7); k.fill(); k.fillStyle = '#0b2a1a'; k.beginPath(); k.arc(cx(x), cz(z), 3, 0, 7); k.fill() } for (let i = 0; i < 16; i++) { k.fillStyle = '#d9a83a'; k.fillRect(cx(1 + i * 1.6), cz(D), 8, R(4, 16) * Q); k.fillRect(cx(W), cz(1 + i * 1.2), R(4, 16) * Q, 8) } apoyo(k, '0,20,10') }, .22)
  cimiento(0x123a26)
  siembra(24, 4.6, a => { at(0, 0, 0, 0, g => { g.parent.rotation.y = pick([0, PI / 2]); const h = Math.min(a * .6, R(.5, 1.1)); box(0, .15, 0, 3.4, h, 2.6, 0x1c2430); box(0, .15 + h, 0, 2.4, .04, 1.6, 0x2c3644); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) box(-1.4 + i * .56, 0, s * 1.45, .22, .3, .5, 0xd9b45a); box(-1.1, .19 + h, -.6, .3, .03, .3, glow(0x7cff5a, 1.1)) }) }, { min: 2.6 })
  siembra(30, 2, a => { const h = Math.min(a * .7, R(1, 2.6)); cyl(0, 0, 0, .62, h, 0x3a4a58, .62, 14); cyl(0, h, 0, .56, .05, 0xc8d4dc, .56, 14); cyl(0, .1, 0, .65, .2, 0x7cd04a, .65, 14) }, { min: 1.8 }); siembra(15, 3, a => { const h = Math.min(a * .7, 1.8); for (let i = 0; i < 7; i++) box(-1.1 + i * .36, 0, 0, .14, h, 1.8, 0x8a98a4) }, { min: 2.6 }); siembra(45, 1.2, () => { box(0, .06, 0, .8, .32, .42, pick([0xd8c49a, 0x2f3a48, 0x3f6fb0])); for (const s of [-1, 1]) box(s * .42, .02, 0, .14, .36, .46, 0xd8dce0) })
  orilla(1.3, i => { i % 3 === 0 ? (cyl(0, 0, 0, .4, 1, 0x3a4a58, .4, 12), cyl(0, 1, 0, .36, .05, 0xc8d4dc, .36, 12)) : i % 3 === 1 ? (box(0, 0, 0, 1, .4, .6, 0x1c2430), box(0, .4, 0, .3, .04, .2, glow(0x7cff5a, 1.2))) : box(0, 0, .1, .5, .28, .8, 0xd9b45a) }); luzCerca(0x5cff7a, 4)
}
const regolito = [0x8d8f9f, 0x7a7c8c, 0xa0a2b0]
S[19] = () => { // Mar lunar
  escalera(0xb2b6c0, 0xffb52e)
  suelo(k => { k.fillStyle = '#7d7f92'; k.fillRect(0, 0, 1600, 1600); nubes(k, 80, ['#8a8c9e', '#707286', '#95979f'], 1, 5); motas(k, 4200, ['#9c9eae', '#64667a', '#aeb0bc'], 2, 7); for (let i = 0; i < 30; i++) { const x = R(X0, 60), z = R(Z0, 57), r = R(.8, 3.6), f = R(0, 6); mancha(k, x - .16 * r, z - .16 * r, r * 1.12, '#b4b6c4', f); mancha(k, x, z, r, '#54566c', f); mancha(k, x + .16 * r, z + .16 * r, r * .8, '#6c6e84', f) } k.setLineDash([7, 5]); for (const o of [-.7, .7]) { k.strokeStyle = '#5a5c72'; k.lineWidth = 8; k.beginPath(); k.moveTo(cx(8 + o), cz(D)); k.bezierCurveTo(cx(8 + o), cz(28), cx(16 + o), cz(30), cx(14 + o), cz(40)); k.lineTo(cx(20 + o), cz(58)); k.stroke() } k.setLineDash([]); apoyo(k) })
  cimiento(0x5f6172)
  siembra(30, 2.6, a => rocks(0, 0, Math.min(1.5, a * .5), regolito, 6), { min: 1.8 }); siembra(8, 5, a => { const r = Math.min(2, a * .6); ball(0, .1, 0, r, 0xd8dce6, .95, 2); cyl(0, 0, 0, r * 1.1, .3, 0xffb52e, r * 1.1, 16); box(0, 0, r, .8, .9, .5, 0x9a9eac); box(0, .15, r + .27, .5, .55, .04, glow(0x8fe0ff, 1.1)) }, { min: 5 }); siembra(10, 3.4, a => { const h = Math.min(a * .7, 1.8); rod([0, 0, 0], [0, h, 0], .08, 0xb2b6c0); at(0, h, 0, 0, g => { box(0, 0, 0, 2.4, .08, 1.4, 0x2f4fa0); for (let i = -1; i < 2; i++) box(i * .7, .08, 0, .05, .02, 1.4, 0xa0c0ff); g.rotation.x = .5 }) }, { min: 2.6 })
  siembra(10, 3, a => { const h = Math.min(a * .8, 3); rod([0, 0, 0], [0, h, 0], .06, 0xd8dce6); ball(0, h, 0, .13, glow(0xff6a5a, 1.4)); cyl(.3, h * .7, 0, .1, .2, 0xf0f3f8, .45, 10) }, { min: 3 }); siembra(36, 1.2, () => rocks(0, 0, .5, regolito, 4))
  orilla(1.1, i => { rocks(0, 0, .62, regolito, 5); if (i % 5 === 2) { rod([0, 0, 0], [0, 1.1, 0], .05, 0xd8dce6); ball(0, 1.15, 0, .12, glow(0xffb52e, 1.4)) } })
}

let lienzo
/** Dibuja un paraje: { lejos, cerca } con la posición de cada capa en la escena */
window.paraje = id => {
  G = -1.15; horizonte = 300; puestos = []; escalon = false; seed(411 + id * 57)
  lienzo ??= new Stage(TW, TH, SCALE)
  lienzo.look(W / 2, 2.05, D / 2)
  const vh = TH / SCALE, baja = (TH / 2 - OY - 320) / SCALE
  lienzo.cam.top = vh / 2 - baja; lienzo.cam.bottom = -vh / 2 - baja; lienzo.cam.updateProjectionMatrix()
  const scene = new T.Scene(); lejos = new T.Group(); cerca = new T.Group(); scene.add(lejos, cerca)
  lights(scene, M[id] ?? { air: id === 17 ? [0xdfe0ff, 0x4a4a90] : [0xe0ffe4, 0x3a6a5a] }, false, W / 2, D / 2, 44)
  into(lejos); S[id]()
  const out = {}
  const todo = cut(lienzo.draw(scene), true)
  out.lejos = todo.url
  lejos.visible = false
  let hay = false; cerca.traverse(o => { hay ||= o.isMesh })
  if (hay) { const c = cut(lienzo.draw(scene)); out.cerca = c.url; out.caja = [c.x - OX, c.y - OY, c.w, c.h] }
  dispose(scene)
  return out
}
