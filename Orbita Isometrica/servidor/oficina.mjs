// Abre la oficina: arranca el programa local, o usa el que ya esté abierto, y muestra la sala.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { almacen } from './almacen.mjs'
import { crearServidor } from './servidor.mjs'

const pagina = join(import.meta.dirname ?? '', '..', 'Órbita Isométrica.html')
if (Number(process.versions.node.split('.')[0]) < 22) salir('Hace falta Node.js 22 o posterior. Descárgalo en https://nodejs.org')
if (!existsSync(pagina)) salir('Falta «Órbita Isométrica.html». Vuelve a descargar la carpeta completa.')

function salir(motivo) {
  console.error('\n  ' + motivo + '\n')
  process.exit(1)
}
function mostrar(puerto, codigo) {
  const url = `http://127.0.0.1:${puerto}/entrar?codigo=${codigo}`
  if (process.env.ORBITA_SIN_NAVEGADOR) return console.log(url)
  const [programa, ...args] =
    process.platform === 'win32'
      ? [join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), 'url.dll,FileProtocolHandler', url]
      : [process.platform === 'darwin' ? 'open' : 'xdg-open', url]
  spawn(programa, args, { detached: true, stdio: 'ignore' })
    .on('error', () => console.log('  Abre esta dirección en tu navegador antes de un minuto:\n  ' + url))
    .unref()
}

const datos = almacen()
const anterior = datos.leer('abierta.json', null)
if (anterior?.puerto) {
  try {
    const r = await fetch(`http://127.0.0.1:${anterior.puerto}/codigo`, {
      method: 'POST',
      headers: { 'x-orbita-clave': datos.leer('clave.json', '') },
      signal: AbortSignal.timeout(2000),
    })
    if (r.ok) {
      mostrar(anterior.puerto, await r.text())
      console.log('\n  La oficina ya estaba abierta. Puedes cerrar esta ventana.\n')
      process.exit(0)
    }
  } catch {}
}

const { servidor, sala, codigo } = crearServidor({ datos, pagina })
const primero = Number(process.env.ORBITA_PUERTO) || 4317
let puerto = primero
servidor.on('error', (e) => {
  if (e.code !== 'EADDRINUSE' || ++puerto > primero + 20) salir('No se ha podido abrir la oficina: ' + e.message)
  servidor.listen(puerto, '127.0.0.1')
})
servidor.listen(puerto, '127.0.0.1', () => {
  datos.escribir('abierta.json', { puerto })
  const listas = sala.estado().ias.filter((i) => i.lista).map((i) => i.nombre)
  console.log('\n  Órbita está abierta. Deja esta ventana abierta mientras trabajan tus agentes.')
  console.log('  Para cerrar la oficina, cierra esta ventana.\n')
  console.log('  IAs encontradas: ' + (listas.join(', ') || 'ninguna. Instala Claude Code o Codex, pega tu clave de NVIDIA o añade la tuya desde la sala.') + '\n')
  mostrar(puerto, codigo())
})
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'])
  process.on(s, () => {
    sala.cerrar()
    setTimeout(() => process.exit(0), 600)
  })
