import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: true })
const errors = []
const network = []
try {
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  phone.on('pageerror', (e) => errors.push(e.message))
  phone.on('request', (req) => {
    if (req.url().startsWith('http')) network.push(req.url())
  })
  const tap = (name) => phone.getByRole('button', { name, exact: true }).tap()
  await phone.clock.install()
  await phone.goto(pathToFileURL(resolve('Órbita Isométrica.html')).href)
  await phone.waitForSelector('.person')
  const animation = async (sel) =>
    phone
      .locator(sel)
      .first()
      .evaluate((e) => getComputedStyle(e).animationName)
  assert.equal(await animation('.actor.idle'), 'roam')
  assert.equal(await animation('.hit.idle'), 'roam')
  assert.equal(await animation('.weather-4 i'), 'drift')
  assert.equal(await animation('.glow-field i'), 'glow')
  await phone.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await animation('.actor.idle'), 'none')
  assert.ok(await phone.locator('.atmosphere').isHidden())
  await phone.emulateMedia({ reducedMotion: 'no-preference' })
  assert.ok(await phone.locator('.atmosphere').isVisible())
  const person = phone.locator('.person').first()
  const firstStatus = await person.innerText()
  await phone.clock.fastForward(31000)
  assert.notEqual(await person.innerText(), firstStatus)
  await tap('Modo demo')
  await tap('Pausar demo')
  assert.equal(await animation('.actor.idle'), 'none')
  const stopped = await person.innerText()
  await phone.clock.fastForward(35000)
  assert.equal(await person.innerText(), stopped)
  await tap('Demo pausada')
  await tap('Reanudar demo')
  assert.equal(await animation('.actor.idle'), 'roam')
  assert.equal(await animation('.hit.idle'), 'roam')
  await phone.locator('.person').last().tap()
  await tap('Editar perfil')
  await phone.getByLabel('Nombre', { exact: true }).fill('Mira')
  await tap('Guardar')
  await phone.reload()
  assert.match(await phone.locator('.person').last().innerText(), /Mira/)
  await tap('Mundos')
  await tap('Vista previa de Glaciar boreal')
  await tap('Usar mundo')
  assert.equal((await phone.locator('h1').innerText()).trim(), 'Glaciar boreal')
  assert.equal(await animation('.weather-3 i'), 'drift')
  await tap('Personalizar')
  await tap('Ambiente')
  await phone.getByLabel('Durante las pausas', { exact: false }).first().selectOption('2')
  await phone.getByRole('switch').first().tap()
  await tap('Guardar')
  assert.equal(await animation('.actor.idle'), 'tour')
  assert.equal(await phone.locator('.glow-field').count(), 0)
  assert.equal(await animation('.weather-3 i'), 'drift')
  await tap('Personalizar')
  await tap('Muebles')
  const before = await phone.locator('.scene .piece').count()
  await tap('Añadir Muñeco de nieve')
  await tap('Mover hacia derecha')
  await tap('Guardar')
  assert.equal(await phone.locator('.scene .piece').count(), before + 1)
  await phone.close()
  console.log('Touch and clock OK')
  // Una sala guardada con la versión anterior se recupera con habitantes de su paisaje.
  const { templates } = await import('../src/model.ts')
  const old = structuredClone(templates[1])
  old.name = 'Mi arrecife'
  ;[[6, 3], [3, 0], [20, 0], [30, 0], [16, 0], [0, 0]].forEach(([sprite, accessory], i) =>
    Object.assign(old.agents[i], { avatar: 'animal/' + sprite, accessory }),
  )
  const back = await browser.newPage()
  await back.addInitScript((v) => localStorage.setItem('orbita.iso.v3.office', v), JSON.stringify(old))
  await back.goto(pathToFileURL(resolve('Órbita Isométrica.html')).href)
  await back.getByRole('button', { name: 'Iluminación de noche' }).click()
  const stored = await back.evaluate(() => JSON.parse(localStorage.getItem('orbita.iso.v4.office')))
  assert.equal(stored.name, 'Mi arrecife')
  assert.deepEqual(stored.agents.map((a) => a.avatar), templates[1].agents.map((a) => a.avatar))
  assert.equal(await back.locator('.sea .actor').count(), 6)
  await back.close()
  assert.deepEqual(errors, [])
  assert.deepEqual(network, [])
} finally {
  await browser.close()
}
