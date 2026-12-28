// Una IA de mentira que habla como Claude, como Codex o como un comando cualquiera, según lo que se le pida.
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
const [tipo, ...args] = process.argv.slice(2)
const di = (m) => process.stdout.write(JSON.stringify(m) + '\n')
if (tipo === 'claude') {
  const valor = (o) => args[args.indexOf(o) + 1]
  const id = args.includes('--session-id') ? valor('--session-id') : valor('--resume')
  let n = 0,
    modo = valor('--permission-mode'),
    corte = null,
    pendiente = null,
    avisos = {}
  const uso = (name, input) => {
    const usoId = 'uso' + ++n
    di({ type: 'assistant', message: { id: 'm' + n, content: [{ type: 'tool_use', id: usoId, name, input }] } })
    return usoId
  }
  const resultado = (tool_use_id, content, is_error = false) => di({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id, content, is_error }] } })
  // Lo que se le escribe mientras trabaja lo lee al terminar.
  const cola = []
  let ocupado = false
  const fin = (extra = {}) => {
    di({ type: 'result', subtype: 'success', is_error: false, result: '', ...extra })
    ocupado = false
    if (cola.length) atender(cola.shift())
  }
  const texto = (t) => {
    const mid = 'm' + ++n
    const ev = (event) => di({ type: 'stream_event', event })
    ev({ type: 'message_start', message: { id: mid } })
    ev({ type: 'content_block_start', content_block: { type: 'text' } })
    for (const p of t.match(/[^]{1,12}/g)) ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: p } })
    di({ type: 'assistant', message: { id: mid, content: [{ type: 'text', text: t }] } })
  }
  const pedir = (tool_name, input, extra, luego) => {
    const usoId = uso(tool_name, input)
    pendiente = { id: 'p' + ++n, luego: (r) => (resultado(usoId, r.message ?? 'hecho', r.behavior === 'deny'), luego(r)) }
    di({ type: 'control_request', request_id: pendiente.id, request: { subtype: 'can_use_tool', tool_name, input, tool_use_id: usoId, ...extra } })
  }
  // Guarda la conversación como Claude Code, para poder retomarla.
  const carpeta = join(process.env.CLAUDE_CONFIG_DIR, 'projects', process.cwd().replace(/[^a-z0-9]/gi, '-'))
  const guardar = (type, content) => {
    mkdirSync(carpeta, { recursive: true })
    appendFileSync(join(carpeta, id + '.jsonl'), JSON.stringify({ type, uuid: 'g' + Math.random(), cwd: process.cwd(), timestamp: new Date().toISOString(), message: { role: type, id: 'h' + Math.random(), content } }) + '\n')
  }
  const lineas = createInterface({ input: process.stdin })
  lineas.on('line', (l) => {
    const m = JSON.parse(l)
    if (m.type === 'control_request') {
      const r = m.request
      if (r.subtype === 'initialize') avisos = r.hooks
      if (r.subtype === 'set_permission_mode') modo = r.mode
      di({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: r.subtype === 'initialize' ? { models: [{ value: 'default', displayName: 'Opus 5' }, { value: 'haiku', displayName: 'Haiku' }] } : {} } })
      if (r.subtype === 'interrupt') {
        clearTimeout(corte)
        di({ type: 'user', message: { content: [{ type: 'text', text: '[Request interrupted by user]' }] } })
        fin({ is_error: true, terminal_reason: 'aborted' })
      }
    } else if (m.type === 'control_response') pendiente?.luego(m.response.response)
    else if (m.type === 'user') {
      if (ocupado) cola.push(m.message.content)
      else atender(m.message.content)
    }
  })
  function atender(t) {
      ocupado = true
      di({ type: 'system', subtype: 'init', session_id: id, permissionMode: modo })
      guardar('user', t)
      if (t.startsWith('permiso'))
        pedir('Bash', { command: 'npm test && echo "hola"' }, { permission_suggestions: [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }] }, (r) => (texto('respuesta ' + JSON.stringify(r)), fin(r.behavior === 'deny' ? { permission_denials: [{ tool_use_id: r.toolUseID }] } : {})))
      else if (t.startsWith('pregunta'))
        pedir('AskUserQuestion', { questions: [
          { question: '¿Qué color?', header: 'Color', multiSelect: false, options: [{ label: 'Azul', description: 'Como el mar' }, { label: 'Rojo', description: '' }] },
          { question: '¿Qué extras?', header: 'Extras', multiSelect: true, options: [{ label: 'Uno', description: '' }, { label: 'Dos', description: '' }] },
        ] }, {}, (r) => (texto('respuesta ' + JSON.stringify(r.updatedInput?.answers ?? r)), fin()))
      else if (t.startsWith('plan'))
        pedir('ExitPlanMode', { plan: '# Mi plan\n\n1. Primero\n2. Después' }, {}, (r) => {
          if (r.behavior === 'allow') di({ type: 'system', subtype: 'status', permissionMode: (modo = 'default') })
          texto('respuesta ' + r.behavior + ' ' + (r.message ?? ''))
          fin()
        })
      else if (t.startsWith('ayuda')) {
        const usoId = uso('Agent', { description: 'Mirar las pruebas', subagent_type: 'Explore' })
        const aviso = (nombre) => di({ type: 'control_request', request_id: nombre, request: { subtype: 'hook_callback', callback_id: avisos[nombre][0].hookCallbackIds[0], input: { hook_event_name: nombre, agent_id: 'ay1', agent_type: 'Explore' } } })
        aviso('SubagentStart')
        corte = setTimeout(() => (aviso('SubagentStop'), resultado(usoId, 'listo'), texto('Con ayuda'), fin()), Number(t.split(' ')[1]) || 400)
      } else if (t.startsWith('espera')) {
        uso('Read', { file_path: 'C:/x/nota.txt' })
        corte = setTimeout(() => (texto('Ya está'), fin()), Number(t.split(' ')[1]) || 60000)
      } else if (t === 'limite') {
        di({ type: 'assistant', error: 'rate_limit', message: { id: 'e', content: [{ type: 'text', text: 'Has llegado a tu límite de uso' }] } })
        fin({ is_error: true, result: 'Has llegado a tu límite de uso' })
      } else if (t === 'muere') {
        process.stderr.write('Algo muy malo\n')
        process.exitCode = 3
        lineas.close()
      } else {
        const r = JSON.stringify({ t, args, modo, cwd: process.cwd(), dentro: process.env.CLAUDECODE ?? null, marca: process.env.ORBITA_SESION })
        texto(t.startsWith('hola') ? '# Hecho\n\nHe revisado **todo**:\n\n- `src/a.ts`\n- dos\n\n```\nnpm test\n```' : r)
        guardar('assistant', [{ type: 'text', text: r }])
        fin()
      }
  }
  lineas.on('close', () => process.exit())
} else if (tipo === 'agy' && args[0] === 'models') {
  console.log('Fetching available models...\ngemini-uno\tGemini Uno\ngemini-dos\tGemini Dos')
} else if (tipo === 'agy') {
  // Gemini: habla ACP y obedece la regla de preguntar antes de escribir, si la encuentra en los ajustes.
  const { readFileSync, writeFileSync } = await import('node:fs')
  const { homedir } = await import('node:os')
  const ajustes = JSON.parse(readFileSync(join(homedir(), '.gemini', 'antigravity-cli', args[args.indexOf('--cli_dir_name') + 1], 'settings.json'), 'utf8'))
  const rpc = (m) => di({ jsonrpc: '2.0', ...m })
  const nueva = (update) => rpc({ method: 'session/update', params: { sessionId: 'g1', update } })
  let modo, prompt, alPermitir, modelo
  const habla = (text, messageId = 'step-1') => nueva({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text }, messageId })
  const fin = (stopReason = 'end_turn') => rpc({ id: prompt, result: { stopReason } })
  const pide = (toolCall, luego) => {
    const t = { toolCallId: 'c' + Math.random(), status: 'pending', ...toolCall }
    nueva({ sessionUpdate: 'tool_call', ...t })
    alPermitir = (si) => {
      if (si) luego?.()
      nueva({ sessionUpdate: 'tool_call_update', ...t, status: si ? 'completed' : 'failed', content: [] })
      if (si) habla('Hecho en [n.txt](file:///C:/n.txt)')
      fin()
    }
    rpc({ id: 'p1', method: 'session/request_permission', params: { sessionId: 'g1', toolCall: t, options: [{ optionId: 'si', kind: 'allow_once' }, { optionId: 'no', kind: 'reject_once' }] } })
  }
  const escribe = (Path, Content) => {
    if (!ajustes.permissions.ask.includes('write_file(*)')) throw new Error('sin regla')
    pide({ name: 'write_file', kind: 'edit', rawInput: { Path, Content } }, () => writeFileSync(Path, Content))
  }
  createInterface({ input: process.stdin }).on('line', (l) => {
    const m = JSON.parse(l)
    if (m.id === 'p1') return alPermitir(m.result.outcome.optionId === 'si')
    if (m.method === 'session/cancel') return fin('cancelled')
    if (m.method === 'session/set_mode') modo = m.params.modeId
    if (m.method === 'session/set_model') modelo = m.params.modelId
    if (m.method === 'session/resume' && m.params.sessionId !== 'g1') return rpc({ id: m.id, error: { code: -32603, message: 'Failed to read session' } })
    if (m.method !== 'session/prompt')
      return rpc({ id: m.id, result: m.method === 'session/new' ? { sessionId: 'g1', models: { availableModels: [{ modelId: 'gemini-uno', name: 'Gemini Uno' }] } } : {} })
    prompt = m.id
    const t = m.params.prompt[0].text
    if (t.startsWith('escribe')) escribe(join(process.cwd(), 'n.txt'), 'azul')
    else if (t.startsWith('fuera')) escribe(join(process.cwd(), '..', 'fuera.txt'), 'mal')
    else if (t.startsWith('comando')) pide({ name: 'run_command', kind: 'execute', rawInput: { CommandLine: 'npm test' } })
    else if (t.startsWith('plan')) {
      nueva({ sessionUpdate: 'tool_call', toolCallId: 'pl', name: 'write_file', kind: 'edit', status: 'completed', rawInput: { Path: 'plan.md', Content: '# Mi plan', ArtifactMetadata: { RequestFeedback: true } } })
      fin()
    } else if (t.startsWith('pregunta')) {
      nueva({ sessionUpdate: 'tool_call', toolCallId: 'pr', name: 'ask_question', status: 'pending', rawInput: { questions: [{ question: '¿Color?', options: ['Azul', 'Verde'], is_multi_select: false }] } })
      nueva({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '- [1] Azul' } })
      fin()
    } else if (!t.startsWith('espera')) {
      habla('dice ')
      habla(JSON.stringify({ t, modo, modelo }))
      fin()
    }
  })
} else {
  let t = ''
  process.stdin.setEncoding('utf8').on('data', (x) => (t += x))
  process.stdin.on('end', () => {
    if (tipo === 'codex') {
      di({ type: 'thread.started', thread_id: 'hilo-1' })
      di({ type: 'item.completed', item: { id: 'i0', type: 'error', message: 'aviso sin importancia', severity: 'warning' } })
      if (t.endsWith('limite')) {
        di({ type: 'turn.failed', error: { message: 'You’ve hit your usage limit.' } })
        process.exit(1)
      }
      if (t === 'espera') return setTimeout(() => {}, 60000)
      di({ type: 'item.started', item: { id: 'i1', type: 'command_execution', command: 'npm test', status: 'in_progress' } })
      di({ type: 'item.completed', item: { id: 'i1', type: 'command_execution', command: 'npm test', aggregated_output: 'bien', exit_code: 0, status: 'completed' } })
      di({ type: 'item.completed', item: { id: 'i2', type: 'agent_message', text: JSON.stringify({ t, args }) } })
      di({ type: 'turn.completed', usage: {} })
    } else process.stdout.write('\x1b[32m' + JSON.stringify({ t, args }) + '\x1b[0m\n')
  })
}
