/**
 * parajes.mjs - dibuja el terreno de cada paisaje y lo funde con su fondo.
 *
 *   npm run arte:parajes            los veinte
 *   npm run arte:parajes -- 0 4 8   solo algunos
 *
 * El terreno toma parte de los colores del fondo, se cubre de bruma al alejarse y se deshace en
 * una trama de píxeles al llegar al horizonte. También prepara los fondos con un píxel más fino.
 */
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..')
const three = path.join(root, 'node_modules/three/build'), out = path.join(root, 'public/art/iso')
const ORIGIN = 'http://mundos.local', TW = 1620, TH = 1000, OX = 330, OY = 120
await mkdir(out, { recursive: true })
const wanted = process.argv.slice(2).map(Number), queue = wanted.length ? [...wanted] : Array.from({ length: 20 }, (_, i) => i)
// Altura a la que empieza el terreno, longitud de la bruma y parte del color que toma del fondo.
const mezcla = { 14: [250, 150, .3], 15: [270, 130, .35], 16: [0, 0, .3], 17: [0, 0, .3], 13: [300, 90, .4], 1: [300, 170, .4], 2: [290, 170, .45] }

const lin = (v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
const srgb = (v) => Math.max(0, Math.min(255, Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - .055))))
const LIN = Float64Array.from({ length: 256 }, (_, i) => lin(i))
const lab = (r, g, b) => { r = LIN[r]; g = LIN[g]; b = LIN[b]; const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s] }
const rgb = (L, a, b) => { const l = (L + .3963 * a + .2158 * b) ** 3, m = (L - .1056 * a - .0639 * b) ** 3, s = (L - .0895 * a - 1.2915 * b) ** 3; return [srgb(4.0767 * l - 3.3077 * m + .231 * s), srgb(-1.2684 * l + 2.6098 * m - .3413 * s), srgb(-.0042 * l - .7034 * m + 1.7076 * s)] }
const B = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21]
const trama = (x, y) => (B[(y >> 1) % 8 * 8 + (x >> 1) % 8] + .5) / 64
const paso = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v) }
const guarda = (data, w, h, colours, file) => sharp(data, { raw: { width: w, height: h, channels: 4 } }).png({ palette: true, colours, dither: 0 }).toBuffer().then((b) => sharp(b).webp({ lossless: true, effort: 5 }).toFile(file))
const stats = (px, use) => { const m = [0, 0, 0], q = [0, 0, 0]; let n = 0; for (let i = 0; i < px.length; i += 4 * 7) if (use(i)) { const v = lab(px[i], px[i + 1], px[i + 2]); v.forEach((x, j) => { m[j] += x; q[j] += x * x }); n++ } return m.map((x, j) => [x / n, Math.sqrt(Math.max(1e-6, q[j] / n - (x / n) ** 2))]) }

async function funde(id, { lejos, cerca, caja }) {
  const [hor, bruma, tinte] = mezcla[id] ?? [300, 130, .38], libre = !bruma
  const fondo = path.join(root, `public/art/pixel/scene-${id}.png`)
  // El fondo se ve centrado y algo mayor que la escena: este es su encaje habitual en escritorio.
  const fw = 1200, fh = 800, fx = OX + 480 - fw / 2, fy = OY + 320 - fh / 2
  const suave = await sharp(fondo).resize(48, 32).blur(1.6).resize(fw, fh, { kernel: 'cubic' }).ensureAlpha().raw().toBuffer()
  const bajo = await sharp(fondo).extract({ left: 0, top: 96, width: 288, height: 96 }).ensureAlpha().raw().toBuffer()
  const s = stats(bajo, () => true)
  const T = await sharp(Buffer.from(lejos.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer()
  const t = stats(T, (i) => T[i + 3] > 200)
  const memo = new Map()
  const tono = (r, g, b) => { const k = (r << 16) | (g << 8) | b; let v = memo.get(k); if (!v) { const c = lab(r, g, b).map((x, j) => { const y = (x - t[j][0]) * Math.min(1.25, s[j][1] / t[j][1]) + s[j][0]; return x + (y - x) * tinte * (j ? 1 : .8) }); memo.set(k, v = rgb(...c)) } return v }
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const i = (y * TW + x) * 4; if (!T[i + 3]) continue
    const py = y - OY, px = x - OX, c = tono(T[i], T[i + 1], T[i + 2])
    // La línea del horizonte ondula y baja un poco hacia los lados.
    const h = hor + Math.sin(px / 61) * 7 + Math.sin(px / 23) * 4
    const niebla = libre ? 0 : (1 - paso(h, h + bruma, py)) * .72
    const j = (Math.max(0, Math.min(fh - 1, y - fy)) * fw + Math.max(0, Math.min(fw - 1, x - fx))) * 4
    for (let q = 0; q < 3; q++) T[i + q] = Math.round(c[q] + (suave[j + q] - c[q]) * niebla)
    const a = Math.min(libre ? 1 : paso(h - 26, h + 34, py), paso(TH, TH - 70, y), paso(0, 60, x), paso(TW, TW - 60, x))
    T[i + 3] = T[i + 3] > 120 && a > trama(x, y) ? 255 : 0
  }
  await guarda(T, TW, TH, 200, path.join(out, `paraje-${id}.webp`))
  const info = { src: `./art/iso/paraje-${id}.webp` }
  if (cerca) {
    const C = await sharp(Buffer.from(cerca.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer()
    for (let i = 0; i < C.length; i += 4) { if (C[i + 3] > 120) { const c = tono(C[i], C[i + 1], C[i + 2]); C[i] = c[0]; C[i + 1] = c[1]; C[i + 2] = c[2]; C[i + 3] = 255 } else C[i + 3] = 0 }
    await guarda(C, caja[2], caja[3], 128, path.join(out, `orilla-${id}.webp`))
    Object.assign(info, { orilla: `./art/iso/orilla-${id}.webp`, caja })
  }
  return info
}

const browser = await chromium.launch({ channel: process.env.BROWSER || 'msedge', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
async function painter() {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error('página:', e.message))
  page.on('console', (m) => m.type() === 'error' && console.error('página:', m.text().slice(0, 600)))
  await page.route(ORIGIN + '/**', (route) => {
    const name = new URL(route.request().url()).pathname.slice(1)
    if (!name) return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/three/three.module.js"}}</script><script type="module" src="/parajes.js"></script>' })
    const file = name.startsWith('three/') ? path.join(three, name.slice(6)) : path.join(here, name)
    return existsSync(file) ? route.fulfill({ contentType: 'text/javascript', body: readFileSync(file) }) : route.fulfill({ status: 404, body: '' })
  })
  await page.goto(ORIGIN + '/')
  await page.waitForFunction(() => window.paraje, null, { timeout: 15000 })
  return page
}
const file = path.join(root, 'src/parajes.json'), catalog = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {}
async function work() {
  const page = await painter()
  while (queue.length) {
    const id = queue.shift(), start = Date.now()
    try { catalog[id] = await funde(id, await page.evaluate((i) => window.paraje(i), id)); console.log('Paraje', id, 'listo en', Date.now() - start, 'ms') } catch (e) { console.error('Paraje', id, e.message.slice(0, 400)); process.exitCode = 1 }
  }
}
await Promise.all([work(), work()])
await browser.close()
await writeFile(file, JSON.stringify(Object.fromEntries(Object.entries(catalog).sort((a, b) => a[0] - b[0]))) + '\n')
