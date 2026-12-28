/**
 * fondos.mjs - afina el píxel de los paisajes para que se parezca al de la sala.
 *
 *   npm run arte:fondos
 *
 * Duplica dos veces cada fondo con Scale2x: redondea los escalones siguiendo los contornos y no
 * inventa colores intermedios, así que el dibujo sigue siendo pixel art.
 */
import sharp from 'sharp'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
function doble(px, w, h, cerca) {
  const o = new Uint32Array(w * h * 4), en = (x, y) => px[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = en(x, y), a = en(x, y - 1), b = en(x + 1, y), c = en(x - 1, y), d = en(x, y + 1), i = (y * 2 * w + x) * 2
    let q = [p, p, p, p]
    if (!cerca(a, d) && !cerca(c, b)) q = [cerca(c, a) ? a : p, cerca(a, b) ? b : p, cerca(d, c) ? c : p, cerca(b, d) ? d : p]
    o[i] = q[0]; o[i + 1] = q[1]; o[i + w * 2] = q[2]; o[i + w * 2 + 1] = q[3]
  }
  return o
}
const cerca = (a, b) => { if (a === b) return true; const r = (a >> 16) - (b >> 16), g = ((a >> 8) & 255) - ((b >> 8) & 255), z = (a & 255) - (b & 255); return 2 * r * r + 4 * g * g + 3 * z * z < 2600 }
await Promise.all(Array.from({ length: 20 }, async (_, id) => {
  const { data, info } = await sharp(path.join(root, `public/art/pixel/scene-${id}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let w = info.width, h = info.height, px = Uint32Array.from({ length: w * h }, (_, i) => (data[i * 3] << 16) | (data[i * 3 + 1] << 8) | data[i * 3 + 2])
  for (let n = 0; n < 2; n++) { px = doble(px, w, h, cerca); w *= 2; h *= 2 }
  const out = Buffer.alloc(w * h * 3); px.forEach((v, i) => { out[i * 3] = v >> 16; out[i * 3 + 1] = (v >> 8) & 255; out[i * 3 + 2] = v & 255 })
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).webp({ lossless: true, effort: 5 }).toFile(path.join(root, `public/art/iso/fondo-${id}.webp`))
}))
