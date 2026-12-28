// La oficina de verdad en el navegador, abierta como al hacer doble clic y con IAs simuladas.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { call, say, startMockNvidia } from './nvidia-simulada.mjs'

const raiz = mkdtempSync(join(tmpdir(), 'orbita-web-'))
const bin = join(raiz, 'bin'),
  obra = join(raiz, 'obra')
mkdirSync(bin)
for (const c of ['tienda', 'movil', 'datos']) mkdirSync(join(obra, c), { recursive: true })
mkdirSync('qa', { recursive: true })
const simulada = 'file:///' + resolve('tests/ia-simulada.mjs').replaceAll('\\', '/').replace(/^\//, '')
for (const n of ['claude', 'codex', 'agy', 'otra']) {
  writeFileSync(join(bin, n + '.mjs'), `process.argv.splice(2, 0, '${n}')\nawait import(${JSON.stringify(simulada)})\n`)
  writeFileSync(join(bin, n + '.cmd'), `"%_prog%"  "%dp0%\\${n}.mjs" %*\r\n`)
  writeFileSync(join(bin, n), `#!/bin/sh\nexec "${process.execPath}" "${join(bin, n + '.mjs')}" "$@"\n`, { mode: 0o755 })
}
const nvidia = await startMockNvidia(
  (body) => (body.messages.at(-1).role === 'tool' ? say('Archivo escrito.') : call([['Write', { file_path: 'nota.txt', content: 'azul' }]])),
  { models: [{ id: 'nvidia/nemotron-3-ultra-550b-a55b' }, { id: 'qwen/qwen3.5-397b-a17b' }] },
)
const env = {
  ...process.env,
  ORBITA_DATOS: join(raiz, 'datos'),
  ORBITA_SIN_NAVEGADOR: '1',
  ORBITA_PUERTO: '4390',
  ORBITA_NVIDIA_URL: nvidia.url,
  CLAUDE_CONFIG_DIR: join(raiz, 'claude'),
}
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
let page
try {
  const contexto = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  page = await contexto.newPage()
  page.setDefaultTimeout(5000)
  const fallos = []
  page.on('pageerror', (e) => fallos.push(e.message))
  // Un 400 es la oficina diciendo que no: preguntar si confías en una carpeta empieza así.
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('status of 400') && fallos.push(m.text()))
  const boton = (name, dentro = page) => dentro.getByRole('button', { name, exact: true })
  const charla = page.locator('.talk')
  const persona = (carpeta) => page.locator('.hit').filter({ hasText: carpeta })
  const cerrarCharla = () => boton('Cerrar conversación').click()

  // Se abre vacía: solo muebles.
  await page.goto(await oficina.url)
  assert.equal(new URL(page.url()).pathname, '/')
  await page.getByText('En marcha').waitFor()
  await page.getByText('No hay nadie en la oficina').waitFor()
  assert.equal(await page.locator('.actor').count(), 0)

  // Nueva sesión: elegir la carpeta, confiar en ella la primera vez y verlo entrar por la puerta.
  await boton('Nueva sesión', page.locator('.top')).click()
  await page.getByLabel('Carpeta del proyecto').fill(obra)
  await boton('Buscar').click()
  await boton('tienda').click()
  await page.locator('.folders .path').filter({ hasText: 'tienda' }).waitFor()
  await boton('Usar esta').click()
  await page.getByLabel('Tarea').fill('hola <b>mundo</b> **fuerte** y `código`')
  // Cerrar la ventana no pierde lo escrito.
  await boton('Cerrar').click()
  await boton('Nueva sesión', page.locator('.top')).click()
  assert.match(await page.getByLabel('Tarea').inputValue(), /^hola <b>/)
  await page.screenshot({ path: 'qa/oficina-nueva.png' })
  await boton('Empezar').click()
  await page.getByText('¿Confías en esta carpeta?').waitFor()
  await boton('Confío, empezar').click()
  await page.locator('.actor.arriving').waitFor()
  assert.equal(await page.locator('.actor.arriving').evaluate((e) => getComputedStyle(e).animationName), 'arrive')
  await page.locator('.actor.arriving').waitFor({ state: 'detached' })
  await charla.locator('.bubble.agente').waitFor()
  assert.equal(await charla.locator('.bubble b').count(), 0, 'el texto nunca se convierte en HTML')
  assert.equal(await charla.locator('.bubble.tu strong').textContent(), 'fuerte')
  assert.match(await persona('tienda').textContent(), /tienda/)

  // El permiso: globo sobre la cabeza, una línea abajo a la derecha y se contesta sin abrir la conversación.
  const escribir = async (t) => {
    await page.getByLabel('Mensaje').fill(t)
    await page.keyboard.press('Enter')
  }
  await escribir('permiso para probar')
  await charla.locator('.permission').waitFor()
  assert.equal(await page.locator('.needs').count(), 0, 'no se repite lo que ya se ve en la conversación')
  assert.equal(await page.locator('.sign').textContent(), '!')
  assert.match(await page.title(), /^\(1\) /)
  await cerrarCharla()
  await page.locator('.needs').filter({ hasText: 'tienda quiere ejecutar un comando' }).click()
  const tarjeta = page.locator('.requests .permission')
  assert.equal(await tarjeta.locator('pre').textContent(), 'npm test && echo "hola"')
  await tarjeta.getByLabel('Motivo, si lo deniegas').fill('ahora no')
  await boton('Plegar').click()
  await page.locator('.needs').click()
  assert.equal(await tarjeta.getByLabel('Motivo, si lo deniegas').inputValue(), 'ahora no')
  await page.screenshot({ path: 'qa/oficina-permiso.png' })
  await boton('Denegar').click()
  await tarjeta.waitFor({ state: 'detached' })
  await persona('tienda').click()
  await charla.locator('.tool.denied summary').click()
  await charla.locator('.tool.denied').getByText('ahora no').waitFor()
  await escribir('permiso otra vez')
  await boton('Permitir').click()
  await charla.getByText('"behavior":"allow"').waitFor()

  // Un segundo agente, con preguntas de una y de varias respuestas.
  const nueva = async (carpeta, tarea, ia) => {
    await boton('Nueva sesión', page.locator('.top')).click()
    if (ia) await page.getByRole('radio', { name: ia }).check()
    await page.getByLabel('Carpeta del proyecto').fill(join(obra, carpeta))
    await page.getByLabel('Tarea').fill(tarea)
    await boton('Empezar').click()
    await page.getByText('¿Confías en esta carpeta?').or(charla.getByRole('heading', { name: carpeta })).first().waitFor()
    if (await boton('Confío, empezar').count()) await boton('Confío, empezar').click()
    await charla.getByRole('heading', { name: carpeta }).waitFor()
  }
  await nueva('movil', 'pregunta algo')
  assert.equal(await persona('movil').locator('.sign').textContent(), '?')
  assert.equal(await boton('Responder').isDisabled(), true)
  await page.getByRole('radio', { name: 'Azul' }).check()
  await page.getByRole('checkbox', { name: 'Uno' }).check()
  await page.getByLabel('Otra respuesta: ¿Qué extras?').fill('tres')
  await boton('Responder').click()
  await charla.getByText('{"¿Qué color?":"Azul","¿Qué extras?":"Uno, tres"}').waitFor()

  // Un plan se aprueba o se devuelve con un comentario.
  await page.getByLabel('Cuánto hace sin preguntar').selectOption('Planificar')
  await escribir('plan nuevo')
  await charla.locator('.plan').getByText('Primero').waitFor()
  assert.equal(await persona('movil').locator('.sign').textContent(), '? plan')
  await page.getByLabel('Qué cambiar del plan').fill('más corto')
  await boton('Seguir planificando').click()
  await charla.getByText('respuesta deny').waitFor()
  await escribir('plan mejor')
  await boton('Aprobar').click()
  await charla.getByText('respuesta allow').waitFor()
  await page.waitForFunction(() => document.querySelector('.composer select').value === 'ask')

  // Codex explica su límite. Otra IA se añade por comando.
  await nueva('datos', 'limite', 'Codex')
  await charla.locator('.step.error').filter({ hasText: 'usage limit' }).waitFor()
  await page.getByText('En marcha').click()
  assert.equal(await page.getByRole('switch', { name: /Ver mis sesiones de la terminal/ }).getAttribute('aria-checked'), 'false')
  await page.getByRole('textbox', { name: 'Nombre' }).fill('Otra')
  await page.getByRole('textbox', { name: 'Comando' }).fill('otra {tarea}')
  await boton('Añadir').click()
  await page.locator('.ais li').filter({ hasText: 'Otra' }).locator('.light.on').waitFor()
  // Quitar una IA pide confirmación, la esconde de la nueva sesión y se puede deshacer.
  await boton('Quitar Gemini').click()
  await page.getByText('¿Quitar Gemini?').waitFor()
  await page.screenshot({ path: 'qa/oficina-ias.png' })
  await page.locator('.leave').getByRole('button', { name: 'No' }).click()
  await boton('Quitar Gemini').click()
  await boton('Quitar').click()
  await boton('Volver a poner Gemini').waitFor()
  assert.equal(await page.locator('.ais li').filter({ hasText: 'Gemini' }).count(), 0)
  await boton('Cerrar').click()
  await boton('Nueva sesión', page.locator('.top')).click()
  assert.equal(await page.getByRole('radio', { name: 'Gemini' }).count(), 0)
  await boton('Añadir otra IA').click()
  await boton('Volver a poner Gemini').click()
  await page.locator('.ais li').filter({ hasText: 'Gemini' }).locator('.light.on').waitFor()
  // Conectar la terminal escribe en los ajustes de prueba, y desconectar los deja como estaban.
  const ajustes = join(raiz, 'claude', 'settings.json')
  await page.getByRole('switch', { name: /Ver mis sesiones/ }).click()
  await page.locator('[role=switch][aria-checked=true]').filter({ hasText: 'Ver mis sesiones' }).waitFor()
  assert.match(readFileSync(ajustes, 'utf8'), /gancho\.mjs/)
  await page.getByRole('switch', { name: /Ver mis sesiones/ }).click()
  await page.locator('[role=switch][aria-checked=false]').filter({ hasText: 'Ver mis sesiones' }).waitFor()
  assert.ok(!existsSync(ajustes) || !readFileSync(ajustes, 'utf8').includes('gancho.mjs'))
  await boton('Cerrar').click()

  // Dos en la misma carpeta: se avisa. Trae un ayudante, se le habla mientras trabaja y se para.
  await nueva('tienda', 'ayuda 60000', 'Claude')
  await charla.getByText('Hay otra sesión trabajando en esta carpeta').waitFor()
  await boton('Entendido').click()
  await page.locator('.helper').waitFor()
  await charla.getByText('Le ayuda Explore: Mirar las pruebas').waitFor()
  await escribir('luego esto')
  await charla.locator('.bubble.queued').getByText('luego esto').waitFor()
  assert.equal(await page.locator('.actor').count(), 4)
  await page.waitForTimeout(2700)
  await page.screenshot({ path: 'qa/oficina-sala.png' })
  await boton('Parar').click()
  await charla.getByText('Lo has parado.').waitFor()
  await charla.locator('.bubble.queued').waitFor({ state: 'detached' })

  // Ampliar la conversación tapa la sala; volver la deja como estaba.
  await boton('Ampliar sobre la sala').click()
  assert.ok(await page.locator('.scene').isHidden())
  await page.screenshot({ path: 'qa/oficina-ampliada.png' })
  await boton('Volver a la columna').click()
  assert.ok(await page.locator('.scene').isVisible())

  // Accesibilidad de las pantallas nuevas, con un permiso a la vista.
  await escribir('permiso más')
  await charla.locator('.permission').waitFor()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(readFileSync('node_modules/axe-core/axe.min.js', 'utf8'))
  const revisar = async (donde) => {
    const { violations } = await page.evaluate(() =>
      axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }),
    )
    assert.deepEqual(violations.map((v) => donde + ': ' + v.id + ' ' + v.nodes[0].html.slice(0, 160)), [])
  }
  await revisar('conversación')
  await cerrarCharla()
  await page.locator('.needs').click()
  await revisar('sala con la petición abierta')
  await boton('Plegar').click()
  await boton('Nueva sesión', page.locator('.top')).click()
  await page.getByRole('radio', { name: 'NVIDIA' }).check()
  await page.getByLabel('Clave de NVIDIA').waitFor()
  assert.equal(await boton('Empezar').isDisabled(), true)
  await revisar('nueva sesión')
  await page.getByLabel('Clave de NVIDIA').fill('nvapi-' + 'prueba'.repeat(8))
  await boton('Comprobar y guardar').click()
  await page.getByLabel('Clave de NVIDIA').waitFor({ state: 'detached' })
  await page.screenshot({ path: 'qa/oficina-nvidia.png' })
  await page.getByRole('tab', { name: 'Conversaciones recientes' }).click()
  await page.getByText('No hay conversaciones.').waitFor()
  await boton('Cerrar').click()

  // Gemini pide permiso, y los enlaces a archivos se leen por su nombre.
  await nueva('datos', 'escribe', 'Gemini')
  await charla.getByText('Quiere escribir un archivo').waitFor()
  await boton('Permitir').click()
  await charla.locator('.bubble.agente code').getByText('n.txt', { exact: true }).waitFor()
  await boton('Parar').waitFor({ state: 'detached' })
  await boton('Despedir').click()
  await page.waitForFunction(() => document.querySelectorAll('.actor').length === 4)
  // Un modelo de NVIDIA trabaja igual: entra, pide permiso y escribe.
  await nueva('datos', 'escribe una nota', 'NVIDIA')
  await charla.getByText('Quiere escribir un archivo').waitFor()
  await boton('Permitir').click()
  await charla.getByText('Archivo escrito.').waitFor()
  assert.equal(readFileSync(join(obra, 'datos', 'nota.txt'), 'utf8'), 'azul')
  await boton('Parar').waitFor({ state: 'detached' })
  await boton('Despedir').click()
  await page.waitForFunction(() => document.querySelectorAll('.actor').length === 4)

  // En el móvil, la conversación ocupa la pantalla.
  await page.setViewportSize({ width: 390, height: 844 })
  const cabe = async () => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const fuera = await page.evaluate(() => [...document.querySelectorAll('.composer *, .permission *, .actions *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length)
    assert.equal(fuera, 0)
  }
  await cabe()
  await page.screenshot({ path: 'qa/oficina-movil.png' })
  await page.locator('.person').last().click()
  await charla.waitFor()
  await cabe()
  await page.screenshot({ path: 'qa/oficina-movil-charla.png' })
  await cerrarCharla()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  // Personalizar enseña el equipo al completo, y al volver sigue cada uno en su sitio.
  await boton('Personalizar').click()
  assert.equal(await page.locator('.actor').count(), 6)
  await boton('Cancelar').click()
  assert.equal(await page.locator('.actor').count(), 4)

  // Despedir: confirma si está trabajando, y se va andando.
  await persona('datos').click()
  await charla.getByRole('heading', { name: 'datos' }).waitFor()
  await boton('Despedir').click()
  await page.locator('.actor.leaving').waitFor()
  await charla.waitFor({ state: 'detached' })
  await page.waitForFunction(() => document.querySelectorAll('.actor').length === 3)
  await persona('movil').click()
  await escribir('espera')
  await charla.locator('.step.busy').filter({ hasText: 'Leyendo nota.txt' }).waitFor()
  await page.locator('.actor.working').waitFor()
  await boton('Despedir').click()
  await page.getByText('Está trabajando. ¿Despedirlo?').waitFor()
  await charla.locator('.composer .primary').click()
  await charla.waitFor({ state: 'detached' })

  // La sala se guarda en la oficina, no en el navegador.
  await boton('Iluminación de noche').click()
  await page.waitForFunction(() => fetch('/api/estado').then((r) => r.json()).then((e) => e.guardado.office?.night === true))
  assert.equal(await page.evaluate(async () => (await (await fetch('/api/estado')).json()).guardado.office.agents.length), 6)
  assert.equal(await page.evaluate(() => localStorage.length), 0)
  assert.deepEqual(fallos, [])

  // Una segunda vez no abre otra oficina: lleva a la misma.
  const otra = abrir()
  assert.equal(new URL(await otra.url).port, new URL(page.url()).port)
  // Al cerrarla se avisa, y al volver a abrirla se retoma donde estaba.
  oficina.hijo.kill()
  await page.getByText('Cerrada', { exact: true }).waitFor()
  oficina = abrir()
  await page.goto(await oficina.url)
  await page.locator('.stage.night').first().waitFor()
  await boton('Nueva sesión', page.locator('.top')).click()
  await page.getByRole('tab', { name: 'Conversaciones recientes' }).click()
  await page.locator('.recent li').filter({ hasText: 'hola' }).waitFor()
  await page.evaluate(readFileSync('node_modules/axe-core/axe.min.js', 'utf8'))
  await revisar('recientes')
  await page.screenshot({ path: 'qa/oficina-recientes.png' })
  await page.locator('.recent li').filter({ hasText: 'hola' }).getByRole('button').click()
  await charla.locator('.bubble.tu strong').getByText('fuerte').waitFor()
  await page.locator('.actor').waitFor()

  // Sin haberla abierto no se ve nada.
  const ajeno = await (await browser.newContext()).newPage()
  await ajeno.goto(new URL('/', page.url()).href)
  await ajeno.getByText('cerrada con llave').waitFor()
  console.log('Oficina real: OK')
} catch (e) {
  await page?.screenshot({ path: 'qa/fallo.png' }).catch(() => {})
  throw e
} finally {
  await browser.close()
  nvidia.close()
  oficina.hijo.kill()
  await new Promise((r) => setTimeout(r, 300))
  rmSync(raiz, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
}
