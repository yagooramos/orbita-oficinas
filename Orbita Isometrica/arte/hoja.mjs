// hoja.mjs - lámina de revisión: node arte/hoja.mjs <salida.png> <mundo> [mundo...]
import sharp from 'sharp'
const [out, ...ids] = process.argv.slice(2), H = 520, parts = []
const names = ['hito', 'grande', 'chico', 'luz', 'mesa', 'mesa-girada', 'silla', 'silla-girada', 'banco', 'velador']
for (const [r, id] of ids.entries()) {
  const y = r * (H + 10), room = await sharp(`public/art/pixel/scene-${id}.png`).resize(780, H, { kernel: 'nearest', fit: 'fill' }).toBuffer()
  parts.push({ input: room, left: 0, top: y }, { input: await sharp(`public/art/iso/m${id}-dia.png`).resize(780, H, { kernel: 'nearest' }).toBuffer(), left: 0, top: y })
  let x = 800, top = y, tall = 0
  for (const n of names) {
    const { data, info } = await sharp(`public/art/iso/m${id}-${n}.png`).toBuffer({ resolveWithObject: true })
    if (x + info.width * 1.5 > 1560) { x = 800; top += tall + 10; tall = 0 }
    const b = await sharp(data).resize(Math.round(info.width * 1.5), null, { kernel: 'nearest' }).toBuffer({ resolveWithObject: true })
    parts.push({ input: b.data, left: x, top }); x += b.info.width + 12; tall = Math.max(tall, b.info.height)
  }
}
await sharp({ create: { width: 1570, height: ids.length * (H + 10) + 60, channels: 4, background: '#59607a' } }).composite(parts).png().toFile(out)
