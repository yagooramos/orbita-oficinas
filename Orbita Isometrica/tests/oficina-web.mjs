// La oficina de verdad en el navegador, abierta como al hacer doble clic y con IAs simuladas.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const raiz = mkdtempSync(join(tmpdir(), 'orbita-web-'))
const bin = join(raiz, 'bin'),
  obra = join(raiz, 'obra', 'proyecto')
mkdirSync(bin)
mkdirSync(obra, { recursive: true })
mkdirSync('qa', { recursive: true })
const simulada = 'file:///' + resolve('tests/ia-simulada.mjs').replaceAll('\\', '/').replace(/^\//, '')
for (const n of ['claude', 'codex', 'otra']) {
  writeFileSync(join(bin, n + '.mjs'), `process.argv.splice(2, 0, '${n}')\nawait import(${JSON.stringify(simulada)})\n`)
  writeFileSync(join(bin, n + '.cmd'), `"%_prog%"  "%dp0%\\${n}.mjs" %*\r\n`)
  writeFileSync(join(bin, n), `#!/bin/sh\nexec "${process.execPath}" "${join(bin, n + '.mjs')}" "$@"\n`, { mode: 0o755 })
}
const env = { ...process.env, ORBITA_DATOS: join(raiz, 'datos'), ORBITA_SIN_NAVEGADOR: '1', ORBITA_PUERTO: '4390' }
for (const k of Object.keys(env)) if (k.toUpperCase() === 'PATH') delete env[k]
env.PATH = bin + delimiter + process.env.PATH
function abrir() {
  const hijo = spawn(process.execPath, ['servidor/oficina.mjs'], { env })
  let salida = ''
  hijo.stderr.on('data', (t) => (salida += t))
  const url = new Promise((ok, mal) => {
    hijo.stdout.on('data', (t) => {
      salida += t
      const u = salida.match(/http:\/\/127\.0\.0\.1:\d+\/entrar\?codigo=\w+/)
      if (u) ok(u[0])
    })
    hijo.on('exit', () => mal(new Error(salida)))
  })
  return { hijo, url }
}
let oficina = abrir()
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' })
try {
  const contexto = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const page = await contexto.newPage()
  page.setDefaultTimeout(8000)
  const fallos = []
  page.on('pageerror', (e) => fallos.push(e.message))
  page.on('console', (m) => m.type() === 'error' && fallos.push(m.text()))
  await page.goto(await oficina.url)
  assert.equal(new URL(page.url()).pathname, '/')
  await page.getByText('En marcha').waitFor()
  assert.equal(await page.getByText('Modo demo').count(), 0)
  assert.equal(await page.locator('.person').filter({ hasText: 'Sin preparar' }).count(), 6)

  // Preparar un agente eligiendo la carpeta en la propia sala.
  const abrirAgente = (nombre) => page.locator('.person').filter({ hasText: nombre }).click()
  const preparar = async (nombre, ia, permiso) => {
    await abrirAgente(nombre)
    await page.getByRole('radio', { name: ia }).check()
    await page.getByLabel('Carpeta de trabajo').fill(join(raiz, 'obra'))
    await page.getByRole('button', { name: 'Buscar' }).click()
    await page.getByRole('button', { name: 'proyecto' }).click()
    await page.locator('.folders .path').filter({ hasText: 'proyecto' }).waitFor()
    await page.getByRole('button', { name: 'Usar esta' }).click()
    await page.getByRole('radio', { name: new RegExp('^' + permiso) }).check()
    if (nombre === 'Nova') await page.screenshot({ path: 'qa/oficina-preparar.png' })
    await page.getByRole('button', { name: 'Preparar a ' + nombre }).click()
  }
  const escribir = async (nombre, tarea) => {
    await page.getByLabel('Tarea para ' + nombre).fill(tarea)
    await page.keyboard.press('Enter')
  }
  const cerrar = () => page.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await preparar('Nova', 'Claude', 'Cambiar archivos')
  await escribir('Nova', 'hola <b>mundo</b> **fuerte** y `código`')
  await page.locator('.bubble.agente').waitFor()
  assert.equal(await page.locator('.bubble b').count(), 0, 'el texto nunca se convierte en HTML')
  assert.equal(await page.locator('.bubble.tu strong').textContent(), 'fuerte')

  // El permiso se ve desde la sala, y el agente espera hasta que se contesta.
  await escribir('Nova', 'permiso para probar')
  await page.locator('.permission').waitFor()
  await page.screenshot({ path: 'qa/oficina-permiso.png' })
  await cerrar()
  await page.locator('.actor.waiting').waitFor()
  assert.match(await page.title(), /^\(1\) /)
  await page.screenshot({ path: 'qa/oficina-sala.png' })
  await page.getByRole('button', { name: /Nova te necesita/ }).click()
  assert.equal(await page.locator('.permission pre').textContent(), 'npm test && echo "hola"')
  await page.getByRole('button', { name: 'Permitir una vez' }).click()
  await page.getByText('respuesta allow').waitFor()
  await cerrar()
  assert.equal(await page.locator('.needs').count(), 0)

  // Codex explica su límite y otra IA se añade por comando.
  await preparar('Atlas', 'Codex', 'Solo leer')
  await escribir('Atlas', 'limite')
  await page.locator('.step.error').filter({ hasText: 'usage limit' }).waitFor()
  await cerrar()
  await page.getByText('En marcha').click()
  await page.getByRole('textbox', { name: 'Nombre' }).fill('Otra')
  await page.getByRole('textbox', { name: 'Comando' }).fill('otra {tarea}')
  await page.getByRole('button', { name: 'Añadir', exact: true }).click()
  await page.locator('.ais li').filter({ hasText: 'Otra' }).locator('.light.on').waitFor()
  await page.screenshot({ path: 'qa/oficina-ias.png' })
  await cerrar()
  await preparar('Luna', 'Otra', 'Solo leer')
  await escribir('Luna', 'hola')
  await page.locator('.bubble.agente').waitFor()
  await cerrar()

  // Un agente trabajando, y se detiene.
  await abrirAgente('Atlas')
  await page.getByRole('button', { name: 'IA, carpeta y permisos' }).click()
  await page.getByRole('radio', { name: 'Claude' }).check()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await escribir('Atlas', 'espera')
  await page.locator('.step.busy').filter({ hasText: 'Leer nota.txt' }).waitFor()
  await cerrar()
  await page.locator('.actor.working').waitFor()
  await page.locator('.event').filter({ hasText: 'Atlas' }).first().waitFor()
  await abrirAgente('Atlas')
  await page.getByRole('button', { name: 'Detener' }).click()
  await page.getByText('Tarea detenida.').waitFor()
  await cerrar()

  // Accesibilidad de las pantallas nuevas.
  await abrirAgente('Nova')
  await page.evaluate(readFileSync('node_modules/axe-core/axe.min.js', 'utf8'))
  const revisar = async (donde) => {
    const { violations } = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }))
    assert.deepEqual(violations.map((v) => donde + ': ' + v.id + ' ' + v.nodes[0].html.slice(0, 140)), [])
  }
  await revisar('conversación')
  await page.getByRole('button', { name: 'IA, carpeta y permisos' }).click()
  await revisar('ajustes')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Volver' }).click()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.screenshot({ path: 'qa/oficina-movil.png' })
  await cerrar()
  await page.setViewportSize({ width: 1440, height: 900 })

  // La sala se guarda en la oficina, no en el navegador.
  await page.getByRole('button', { name: 'Iluminación de noche' }).click()
  await page.waitForFunction(() => fetch('/api/estado').then((r) => r.json()).then((e) => e.guardado.office?.night === true))
  assert.equal(await page.evaluate(() => localStorage.length), 0)
  assert.deepEqual(fallos, [])

  // Una segunda vez no abre otra oficina: lleva a la misma.
  const otra = abrir()
  assert.equal(new URL(await otra.url).port, new URL(page.url()).port)
  // Al cerrarla se avisa, y al volver a abrirla sigue todo.
  oficina.hijo.kill()
  await page.getByText('Cerrada', { exact: true }).waitFor()
  oficina = abrir()
  await page.goto(await oficina.url)
  await page.locator('.stage.night').first().waitFor()
  await abrirAgente('Nova')
  await page.getByText('respuesta allow').waitFor()

  // Sin haberla abierto no se ve nada.
  const ajeno = await (await browser.newContext()).newPage()
  await ajeno.goto(new URL('/', page.url()).href)
  await ajeno.getByText('cerrada con llave').waitFor()
  console.log('Oficina real: OK')
} finally {
  await browser.close()
  oficina.hijo.kill()
  await new Promise((r) => setTimeout(r, 300))
  rmSync(raiz, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
}
