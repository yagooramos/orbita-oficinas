/**
 * animales.mjs - reduce los 40 personajes nuevos al marco de los antiguos (52 x 56, pies a 7 px)
 * y mide dónde queda la cabeza de todos los personajes para colocar bien los accesorios.
 *
 *   node arte/animales.mjs
 */
import sharp from 'sharp'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const DENS = 2, W = 52 * DENS, H = 56 * DENS, FOOT = 7 * DENS, MAXW = 45 * DENS, MAXH = 41 * DENS
const boxes = JSON.parse(readFileSync('arte/recortes.json', 'utf8'))
const heads = {}
// Primera fila opaca y centro de la parte alta, en porcentaje del marco.
async function head(input) {
  const { data, info } = await sharp(input, { density: 144 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info, solid = (x, y) => data[(y * w + x) * 4 + 3] > 120
  const count = (y) => { let n = 0; for (let x = 0; x < w; x++) n += solid(x, y); return n }
  let top = 0
  while (top < h && count(top) < w * .13) top++
  let sum = 0, n = 0
  for (let y = top; y < top + h * .2; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { sum += x; n++ }
  return [Math.round(sum / n / w * 100), Math.round(top / h * 100)]
}
let id = 0
for (const sheet of [0, 1]) for (const [left, top, width, height] of boxes['iso-fauna' + sheet][2]) {
  const cut = await sharp(`arte/iso-fauna${sheet}.png`).extract({ left, top, width, height }).png().toBuffer()
  const trimmed = await sharp(cut).trim({ background: '#0000', threshold: 20 }).png().toBuffer()
  const { data, info } = await sharp(trimmed).resize(MAXW, MAXH, { fit: 'inside', kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  for (let i = 3; i < data.length; i += 4) data[i] = data[i] > 125 ? 255 : 0
  const file = `public/art/iso/amigo-${id}.png`
  await sharp({ create: { width: W, height: H, channels: 4, background: '#0000' } })
    .composite([{ input: data, raw: info, left: Math.round((W - info.width) / 2), top: H - FOOT - info.height }])
    .png({ palette: true, colours: 48, dither: 0, effort: 8 }).toFile(file)
  heads['animal/' + id++] = await head(file)
}
for (const group of ['claude', 'nvidia']) {
  const dir = `public/art/${group}/sprites/characters/`
  for (const f of readdirSync(dir)) if (f.endsWith('-front-left.png')) heads[group + '/' + f.replace('-front-left.png', '')] = await head(dir + f)
}
for (const n of ['cat', 'bot', 'fox']) heads['extra/' + n] = await head(`public/art/extras/${n}-left.svg`)
writeFileSync('src/cabezas.json', JSON.stringify(heads) + '\n')
console.log(id, 'personajes')
