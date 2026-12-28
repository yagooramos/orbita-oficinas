// Una IA de mentira que habla como Claude, como Codex o como un comando cualquiera, según lo que se le pida.
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
const [tipo, ...args] = process.argv.slice(2)
const di = (m) => process.stdout.write(JSON.stringify(m) + '\n')
const texto = (t) => di({ type: 'assistant', message: { content: [{ type: 'text', text: t }] } })
if (tipo === 'claude') {
  const lineas = createInterface({ input: process.stdin })
  const fin = (extra = {}) => di({ type: 'result', subtype: 'success', is_error: false, result: '', ...extra })
  lineas.on('line', (l) => {
    const m = JSON.parse(l)
    if (m.type === 'user') {
      const t = m.message.content
      di({ type: 'system', subtype: 'init', session_id: 'sesion-1' })
      if (t.startsWith('permiso')) {
        const input = { command: 'npm test && echo "hola"' }
        di({ type: 'control_request', request_id: 'p1', request: { subtype: 'can_use_tool', tool_name: 'Bash', input } })
      } else if (t === 'espera') di({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'C:/x/nota.txt' } }] } })
      else if (t === 'limite') fin({ is_error: true, result: 'Has llegado a tu límite de uso' })
      else if (t === 'muere') process.exit(3)
      else {
        texto(JSON.stringify({ t, args, cwd: process.cwd(), dentro: process.env.CLAUDECODE ?? null }))
        fin()
      }
    } else if (m.type === 'control_response') {
      texto('respuesta ' + m.response.response.behavior)
      fin()
    }
  })
  lineas.on('close', () => process.exit(0))
} else {
  let t = ''
  process.stdin.setEncoding('utf8').on('data', (x) => (t += x))
  process.stdin.on('end', () => {
    if (tipo === 'codex') {
      di({ type: 'thread.started', thread_id: 'hilo-1' })
      di({ type: 'item.completed', item: { type: 'error', message: 'aviso sin importancia', severity: 'warning' } })
      if (t.endsWith('limite')) {
        di({ type: 'turn.failed', error: { message: 'You’ve hit your usage limit.' } })
        process.exit(1)
      }
      di({ type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify({ t, args }) } })
      di({ type: 'turn.completed', usage: {} })
    } else process.stdout.write('\x1b[32m' + JSON.stringify({ t, args }) + '\x1b[0m\n')
  })
}
