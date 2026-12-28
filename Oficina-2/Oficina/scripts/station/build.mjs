#!/usr/bin/env node
/**
 * build.mjs - draws the space station: rooms, furniture, crew and layout.
 *
 *   node scripts/station/build.mjs <dir with node_modules/three>
 *
 * Needs three (npm install three, anywhere), Playwright with a Chromium, and
 * Python with Pillow. Only whoever changes the art runs it: the pictures and
 * src/station.json it writes are in the repository.
 */
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..')
const three = path.resolve(process.argv[2] ?? root, 'node_modules/three/build')
let chromium
try { ({ chromium } = createRequire(path.join(root, 'package.json'))('playwright')) } catch { ({ chromium } = createRequire('/')('playwright')) }

const ORIGIN = 'http://station.local'
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage()
page.on('pageerror', e => console.error('page:', e.message)); page.on('console', m => m.type() === 'error' && console.error('page:', m.text().slice(0, 400)))
await page.route(`${ORIGIN}/**`, route => {
  const name = new URL(route.request().url()).pathname.slice(1)
  if (!name) return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/three/three.module.js"}}</script><script type="module" src="/station.js"></script>' })
  const file = name.startsWith('three/') ? path.join(three, name.slice(6)) : path.join(here, name)
  return fs.existsSync(file) ? route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(file) }) : route.fulfill({ status: 404, body: '' })
})
await page.goto(`${ORIGIN}/`); await page.waitForFunction(() => window.build)
const { images, layout, problems } = await page.evaluate(() => window.build())
await browser.close()

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'station-'))
for (const [name, url] of Object.entries(images)) { const f = path.join(tmp, `${name}.png`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')) }
const packed = spawnSync('python3', [path.join(here, 'pack.py'), tmp, path.join(root, 'public')], { stdio: 'inherit' })
fs.rmSync(tmp, { recursive: true, force: true })
fs.writeFileSync(path.join(root, 'src/station.json'), JSON.stringify(layout, null, 1).replace(/\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]/g, (_, l) => `[${l.replace(/\s+/g, ' ')}]`) + '\n')
for (const p of problems) console.error('layout:', p)
console.log(`${Object.keys(images).length} pictures, ${layout.furniture.length} pieces, ${layout.spots.length} spots, ${layout.waypoints.length} waypoints`)
process.exit(packed.status || (problems.length ? 1 : 0))
