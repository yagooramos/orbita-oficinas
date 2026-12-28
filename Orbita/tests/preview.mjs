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
await page.goto(pathToFileURL(resolve('Órbita.html')).href)
async function shot(name, width, height) {
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(360)
  await page.screenshot({ path: 'qa/' + name + '.png', fullPage: true, animations: 'disabled' })
}
await shot('desktop', 1440, 900)
await shot('mobile', 390, 844)
await shot('small', 1280, 720)
await page.getByText('Plantillas', { exact: true }).click()
await shot('gallery', 1280, 800)
await page.getByRole('button', { name: 'Jardín lunar' }).click()
await page.waitForSelector('.notice.active', { state: 'hidden' })
await shot('garden', 1366, 800)
await page.getByText('Plantillas', { exact: true }).click()
await page.getByRole('button', { name: 'Núcleo NVIDIA' }).click()
await page.waitForSelector('.notice.active', { state: 'hidden' })
await shot('nvidia', 1366, 800)
await page.getByText('Personalizar', { exact: true }).click()
await shot('edit', 1366, 850)
await shot('editmobile', 375, 775)
await browser.close()
