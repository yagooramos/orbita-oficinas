import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
mkdirSync('qa', { recursive: true })
const browser = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
page.on('pageerror', (e) => console.log(e))
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 200))
})
page.setDefaultTimeout(4500)
await page.goto(pathToFileURL(resolve('Órbita Isométrica.html')).href)
async function shot(name, width, height) {
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(360)
  await page.screenshot({ path: 'qa/' + name + '.png', fullPage: true, animations: 'disabled' })
}
await shot('desktop', 1440, 900)
await shot('mobile', 390, 844)
await shot('small', 1280, 720)

const click = (name) => page.getByRole('button', { name, exact: true }).click()
await click('Mundos')
await shot('gallery', 1366, 850)
await click('Vista previa de Arrecife de coral')
await shot('preview', 1366, 850)
await click('Usar mundo')
await page.reload()
await shot('reef', 1366, 850)
await click('Personalizar')
await shot('edit', 1366, 830)
await click('Muebles')
await page.getByLabel('Mueble en la sala').selectOption('desk-1')
await shot('muebles', 1366, 830)
await click('Agentes')
await shot('pets', 1366, 830)
// Collect the same sprites and labels used by the editor in a printable contact sheet.
await page.evaluate(() => {
  const cards = document.createElement('section')
  cards.id = 'cast'
  cards.style.cssText =
    'position:absolute;top:0;left:0;background:#111322;color:white;padding:28px;display:grid;grid-template-columns:repeat(8,150px);gap:10px;z-index:5000;pointer-events:none'
  document.body.append(cards)
})
for (const category of ['Tierra', 'Aves', 'Mar', 'Fantasía']) {
  await click(category)
  await page.evaluate(() => {
    for (const button of document.querySelectorAll('.world-faces button')) {
      const card = document.createElement('div')
      card.style.cssText =
        'background:#1c2035;border-radius:16px;display:grid;justify-items:center;gap:12px;padding:14px 0;font-weight:600;letter-spacing:-.3px'
      const sprite = button.querySelector('.sprite').cloneNode(true)
      sprite.style.cssText = 'width:104px'
      card.append(sprite, button.title)
      document.querySelector('#cast').append(card)
    }
  })
}
await page.locator('#cast').screenshot({ path: 'qa/personajes.png' })
await page.locator('#cast').evaluate((e) => e.remove())
for (let i = 0; i < 10; i++) await click('Añadir perfil')
await click('Guardar')
await page.reload()
await shot('sixteen', 1366, 830)
await shot('sixteen-mobile', 360, 800)
await browser.close()
