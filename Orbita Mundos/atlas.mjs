import sharp from 'sharp'
import { writeFileSync } from 'node:fs'
// Index the opaque regions of each sprite, leaving the original transparent sheets intact.
const index = {}
for (const [file, columns] of [
  ['iso-fauna0', 5], ['iso-fauna1', 5], ['stations', 4], ['variants', 2],
]) {
  const root = file.startsWith('iso-') ? 'arte-fuente/pixel/' : 'public/art/worlds/'
  const atlas = sharp(root + file + '.png')
  const {
    data,
    info: { width: w, height: h },
  } = await atlas.extractChannel('alpha').raw().toBuffer({ resolveWithObject: true })
  const parts = []
  const seen = new Uint8Array(w * h)
  for (let i = 0; i < data.length; i++) {
    if (seen[i] || data[i] < 70) continue
    let queue = [i],
      x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0
    seen[i] = 1
    for (let j = 0; j < queue.length; j++) {
      const p = queue[j],
        x = p % w,
        y = Math.floor(p / w)
      x0 = Math.min(x, x0)
      x1 = Math.max(x, x1)
      y0 = Math.min(y, y0)
      y1 = Math.max(y, y1)
      for (const n of [p - w, p - 1, p + 1, p + w])
        if (data[n] >= 70 && !seen[n]) {
          seen[n] = 1
          queue.push(n)
        }
    }
    if (queue.length > 1500) parts.push([x0, y0, x1, y1])
  }
  console.log(file, w, h, parts.length)
  const byRow = parts.sort((a, b) => a[1] + a[3] - b[1] - b[3])
  if(byRow.length !== columns * (file === 'variants' ? 2 : 4)) throw new Error('Revisar el número de sprites de '+file)
  const rects = []
  for (let i = 0; i < byRow.length; i += columns) {
    const row = byRow.slice(i, i + columns).sort((a, b) => a[0] - b[0])
    for (const [x, y, r, b] of row) {
      const left = Math.max(x-1,0), top = Math.max(y-1,0)
      rects.push([left,top,Math.min(w,r+2)-left,Math.min(h,b+2)-top])
    }
  }
  console.table(rects)
  index[file] = [w, h, rects]
}
writeFileSync('src/rects.json', JSON.stringify(index))
