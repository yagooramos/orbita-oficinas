import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('qa', { recursive: true })
const browser = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 850 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(5000)
const errors = []
const conflicts = []
const click = (name) => page.getByRole('button', { name, exact: true }).click()
try {
  await page.goto(pathToFileURL(resolve('Órbita Isométrica.html')).href)
  await click('Mundos')
  const names = await page.locator('.show-scene strong').allTextContents()
  assert.equal(names.length, 20)
  await page.setViewportSize({ width: 1550, height: 1750 })
  const print = await page.addStyleTag({
    content:
      'dialog.wide{max-width:1520px;max-height:1740px}.world-gallery{grid-template-columns:repeat(4,1fr);padding:24px;background:#111322}.choice-card .heart{display:none}',
  })
  await page.waitForTimeout(350)
  await page.locator('.world-gallery').screenshot({ path: 'qa/mundos.png' })
  await print.evaluate((e) => e.remove())
  // Tres pestañas independientes recorren los mundos a la vez.
  const queue = names.map((name, i) => [name, i])
  const visit = async () => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 850 }, reducedMotion: 'reduce' })
    const tab = await context.newPage()
    tab.setDefaultTimeout(8000)
    tab.on('pageerror', (e) => errors.push(e.message))
    const press = (name) => tab.getByRole('button', { name, exact: true }).click()
    await tab.goto(pathToFileURL(resolve('Órbita Isométrica.html')).href)
    while (queue.length) {
      const [name, i] = queue.shift()
      await press('Mundos')
      await press('Vista previa de ' + name)
      await press('Usar mundo')
      await tab.reload()
      assert.equal((await tab.locator('h1').innerText()).trim(), name)
      assert.equal(await tab.locator('.scene .actor').count(), 6)
      assert.equal(await tab.locator('.scene .hit').count(), 6)
      const result = await tab.evaluate(async () => {
        const images = [...document.querySelectorAll('.scene img')]
        await Promise.all(images.map((img) => img.decode()))
        const box = (el) => el.getBoundingClientRect()
        const tags = [...document.querySelectorAll('.scene .tag')].map(box)
        const faces = [...document.querySelectorAll('.scene .actor')].map(box)
        const cross = (a, b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom
        const problems = []
        tags.forEach((tag, a) => {
          tags.forEach((other, b) => a < b && cross(tag, other) && problems.push(['etiquetas', a, b]))
          // Los ojos quedan en la mitad central del dibujo y ningún nombre ajeno debe taparlos.
          faces.forEach((f, b) => {
            const eyes = { left: f.left + f.width * 0.3, right: f.right - f.width * 0.3, top: f.top + f.height * 0.35, bottom: f.bottom - f.height * 0.35 }
            if (a !== b && cross(tag, eyes)) problems.push(['cara', a, b])
          })
        })
        const stage = box(document.querySelector('.stage'))
        // El terreno cubre todo el ancho visible y va por detrás de la sala, con la orilla por delante.
        const scene = box(document.querySelector('.scene'))
        const [ground, front] = document.querySelectorAll('.scene .ground')
        const g = box(ground)
        if (g.left > scene.left || g.right < scene.right || g.bottom < scene.bottom) problems.push(['terreno', g.x, g.y])
        const level = (el) => Number(getComputedStyle(el).zIndex) || 0
        const hall = document.querySelector('.scene .hall')
        if (level(ground) >= level(hall) || (front && level(front) <= level(hall))) problems.push(['capas'])
        if (!getComputedStyle(hall).filter.includes('luz-')) problems.push(['luz'])
        for (const f of faces)
          if (f.left < stage.left || f.right > stage.right || f.top < stage.top || f.bottom > stage.bottom) problems.push(['fuera', f.x, f.y])
        return problems
      })
      if (result.length) conflicts.push([name, result])
      await tab.waitForTimeout(210)
      await tab.screenshot({ path: 'qa/view-' + i + '.png', animations: 'disabled' })
    }
    await context.close()
  }
  await Promise.all([visit(), visit(), visit()])
  assert.deepEqual(conflicts, [])
  assert.deepEqual(errors, [])
  console.log('20 mundos recorridos')
} finally {
  await browser.close()
}
