import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('qa', { recursive: true })
const browser = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 850 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(5000)
const click = (name) => page.getByRole('button', { name, exact: true }).click()
const shot = async (n) => {
  await page.waitForTimeout(210)
  await page.screenshot({ path: 'qa/' + n + '.png', animations: 'disabled' })
}
try {
  await page.goto(pathToFileURL(resolve('Órbita Mundos.html')).href)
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
  await page.setViewportSize({ width: 1366, height: 850 })
  for (let i = 0; i < names.length; i++) {
    if (i) await click('Mundos')
    await click('Vista previa de ' + names[i])
    await click('Usar mundo')
    await page.reload()
    assert.equal(await page.locator('.work').count(), 6)
    const result = await page.evaluate(() => {
      const rects = Array.from(document.querySelectorAll('.work'), (el) =>
        ['.tag', '.body-motion', '.tabletop,.legacy-desk'].map((sel) =>
          el.querySelector(sel).getBoundingClientRect(),
        ),
      )
      const conflicts = []
      for (const [a, part] of rects.entries())
        for (const [b, r] of rects.entries()) {
          if (a === b) continue
          if (
            r.some(
              (o) =>
                o.right > part[0].left &&
                o.left < part[0].right &&
                o.top < part[0].bottom &&
                o.bottom > part[0].top,
            )
          )
            conflicts.push([a, b])
        }
      return conflicts
    })
    if (result.length) console.log(names[i], result)
    assert.deepEqual(result, [])
    await shot('view-' + i)
  }
  console.log('20 mundos recorridos')
} finally {
  await browser.close()
}
