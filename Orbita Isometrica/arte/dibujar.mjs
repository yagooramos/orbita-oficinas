/**
 * dibujar.mjs - genera las salas, los muebles y los animales.
 *
 *   npm run arte            todos los mundos
 *   npm run arte -- 0 4 8   solo algunos
 *
 * Usa three.js dentro de Edge (Playwright). Solo hace falta al cambiar el dibujo: los PNG
 * y src/mundos.json ya están en el repositorio.
 */
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..')
const three = path.join(root, 'node_modules/three/build'), out = path.join(root, 'public/art/iso')
const ORIGIN = 'http://mundos.local'
await mkdir(out, { recursive: true })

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
  await page.waitForFunction(() => window.listo && window.paraje, null, { timeout: 15000 })
  return page
}
const file = path.join(root, 'src/mundos.json')
const catalog = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {}
const planes = JSON.parse(await readFile(path.join(root, 'src/planes.json'), 'utf8'))
const first = await painter()
const all = await first.evaluate(() => window.listo)
const wanted = process.argv.slice(2).map(Number).filter((n) => all.includes(n))
const queue = wanted.length ? wanted : [...all]
async function work(page) {
  while (queue.length) {
    const id = queue.shift(), start = Date.now()
    const { images, sprites } = await page.evaluate(([i, plan]) => window.build(i, plan), [id, planes[id]])
    for (const [name, url] of Object.entries(images)) {
      const raw = Buffer.from(url.split(',')[1], 'base64'), room = name === 'dia' || name === 'noche'
      await sharp(raw).png({ palette: true, colours: room ? 160 : name.endsWith('sombra') ? 8 : 96, dither: 0, effort: 8 }).toFile(path.join(out, `m${id}-${name}.png`))
    }
    // Las rutas se guardan literales para que la compilación pueda incrustar cada imagen.
    for (const [name, sprite] of Object.entries(sprites)) Object.assign(sprite, { src: `./art/iso/m${id}-${name}.png`, sombraSrc: `./art/iso/m${id}-${name}-sombra.png` })
    catalog[id] = sprites
    console.log('Mundo', id, 'listo en', Date.now() - start, 'ms')
  }
}
await Promise.all([work(first), painter().then(work)])
await browser.close()
await writeFile(file, JSON.stringify(Object.fromEntries(Object.entries(catalog).sort((a, b) => a[0] - b[0]))) + '\n')
