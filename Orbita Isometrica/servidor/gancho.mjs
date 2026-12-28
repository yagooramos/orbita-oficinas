// El aviso de las terminales: Claude Code lo ejecuta en cada paso y él se lo cuenta a la oficina de este ordenador.
// Nunca estorba: si la oficina está cerrada o algo falla, no dice nada y la terminal sigue como siempre.
// La clave no viaja: firma cada envío, y la oficina firma sus respuestas con un número que este aviso acaba de crear.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const LIMITE_MS = 590_000
const CAMPOS = ['hook_event_name', 'session_id', 'cwd', 'tool_name', 'tool_input', 'permission_suggestions', 'permission_mode', 'agent_id', 'agent_type', 'notification_type', 'prompt', 'session_title']

async function avisar() {
  // La oficina ya sigue sus propias sesiones por dentro.
  if (process.env.ORBITA_SESION) return ''
  let texto = ''
  for await (const t of process.stdin.setEncoding('utf8')) texto += t
  const recibido = JSON.parse(texto)
  const aviso = Object.fromEntries(CAMPOS.filter((c) => c in recibido).map((c) => [c, recibido[c]]))
  const casa = dirname(fileURLToPath(import.meta.url))
  const leer = (n) => JSON.parse(readFileSync(join(casa, n), 'utf8'))
  const { puerto } = leer('abierta.json')
  const clave = leer('clave.json')
  const firmar = (t) => createHmac('sha256', clave).update(t).digest('hex')
  const numero = randomBytes(16).toString('hex')
  async function decir(valor, ms) {
    const body = JSON.stringify({ ...valor, numero })
    const hora = String(Date.now())
    const r = await fetch(`http://127.0.0.1:${puerto}/gancho`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(ms),
      headers: { 'content-type': 'application/json', 'x-orbita-hora': hora, 'x-orbita-firma': firmar(`terminal\n${hora}\n${body}`) },
      body,
    })
    if (!r.ok) throw new Error()
    const respuesta = await r.text()
    const firma = Buffer.from(r.headers.get('x-orbita-firma') ?? '')
    const buena = Buffer.from(firmar(`oficina\n${numero}\n${respuesta}`))
    if (firma.length !== buena.length || !timingSafeEqual(firma, buena)) throw new Error()
    return JSON.parse(respuesta)
  }
  const { espera } = await decir({ aviso }, 2000)
  const fin = Date.now() + LIMITE_MS
  while (espera && Date.now() < fin) {
    const r = await decir({ espera }, 30_000)
    if (r.estado !== 'pendiente') return r.salida ?? ''
  }
  return ''
}
const salida = await avisar().catch(() => '')
process.stdout.write(salida, () => process.exit(0))
