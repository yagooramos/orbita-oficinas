import { layouts, furniture, characters, seats, type Origin, type Piece, type Facing } from './art.ts'
import { extraCharacters, extraFurniture } from './extras.ts'

export const items = { ...furniture, ...extraFurniture }
export const avatars = { ...characters, ...extraCharacters }
export const skies = { orbita: 'Galaxia', aurora: 'Aurora', ocaso: 'Ocaso', vacio: 'Vacío' }
export type Sky = keyof typeof skies
export type Point = { x: number; y: number; z: number }
export type Agent = Point & {
  id: string
  name: string
  role: string
  provider: Origin
  avatar: string
  tone: number
  face: Facing
  desk?: string
}
export type Design = {
  name: string
  base: Origin
  sky: Sky
  night: boolean
  hue: number
  pieces: Piece[]
  agents: Agent[]
  photo?: string
}
export type Preferences = { contrast: boolean; still: boolean; names: boolean; large: boolean }
export const defaults: Preferences = { contrast: false, still: false, names: true, large: false }
export const providerName = { claude: 'Claude', nvidia: 'NVIDIA' }
export const states = { working: 'Trabajando', waiting: 'En espera', idle: 'En pausa' }
export type Status = keyof typeof states
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
export const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
export const limit = 100
export const maxAgents = 16

// Keep the initial offset between the operator and the console when a desk is moved.
export function atDesk(a: Agent, p?: Piece): Agent {
  if (!p || !items[p.key].screens) return { ...a, desk: undefined }
  const turned = p.key.endsWith('-turned')
  const point = floor(p.x + (turned ? -2.41 : 2.41), p.y - 5.94)
  return {
    ...a,
    ...point,
    desk: p.id,
    face: turned ? 'front-right' : 'front-left',
    z: Math.max(0, p.z - 0.5),
  }
}
export function openDesks(d: Design, agentId?: string) {
  return d.pieces.filter(
    (p) => items[p.key].screens && !d.agents.some((a) => a.id !== agentId && a.desk === p.id),
  )
}

const starter: [string, string, Origin, string, string][] = [
  ['Nova', 'Desarrollo web', 'claude', 'claude/builder', 'spot-13'],
  ['Atlas', 'Análisis de datos', 'nvidia', 'nvidia/nemotron', 'spot-4'],
  ['Luna', 'Diseño de interfaces', 'claude', 'extra/cat', 'spot-1'],
  ['Pixel', 'Pruebas de software', 'nvidia', 'nvidia/kimi', 'spot-6'],
  ['Milo', 'Documentación', 'claude', 'claude/operator', 'spot-16'],
  ['Echo', 'Investigación', 'nvidia', 'nvidia/glm', 'deck-11'],
]
const crew = starter.map(([name, role, provider, avatar, target], i): Agent => {
  const seat = seats.find((s) => s.id === target)!
  const z = (layouts.claude.find((p) => p.id === seat.desk)?.z ?? 46) - 0.5
  return {
    id: 'a' + i,
    name,
    role,
    provider,
    avatar,
    tone: 0,
    face: seat.face,
    x: seat.x,
    y: seat.y,
    z,
    desk: seat.desk,
  }
})
const layoutsMixed = layouts.claude
  .filter(
    (p) =>
      ![
        'desk-8',
        'desk-9',
        'desk-12',
        'desk-15',
        'chair-8',
        'chair-9',
        'chair-12',
        'chair-15',
        'desk-3',
        'chair-3',
        'desk-11',
        'chair-11',
        'desk-7',
        'chair-7',
        'stool-2',
        'crates',
      ].includes(p.id),
  )
  .map((p) => {
    if (['desk-4', 'desk-5', 'chair-4', 'chair-5', 'desk-6', 'chair-6', 'desk-2', 'chair-2'].includes(p.id))
      return layouts.nvidia.find((q) => q.id === p.id)!
    const variants: Record<string, string> = {
      'plant-1': 'extra/plant',
      'plant-2': 'extra/cherry',
      'plant-3': 'extra/plant',
      'plant-5': 'extra/plant',
      coffee: 'claude/coffee-on',
      'sleep-pod': 'extra/arcade',
    }
    return { ...p, key: variants[p.id] || p.key }
  })
const deco = (key: string, x: number, y: number, z: number): Piece => ({
  id: 'new-' + x,
  key: 'extra/' + key,
  x,
  y,
  z,
})
const station = [
  ...layoutsMixed,
  deco('plant', 11, 54, 23),
  deco('cherry', 48, 33, 1),
  deco('plant', 60, 39, 2),
]
const garden = [
  ...station.filter(
    (p) =>
      ![
        'filing-1',
        'plant-4',
        'ship-it-poster',
        'robot',
        'printer-1',
        'holo-table',
        'sleep-pod',
        'new-48',
      ].includes(p.id) && !/^(desk|chair)-(2|5|10|14|17)$/.test(p.id),
  ),
  deco('cherry', 71, 49, 15),
  deco('plant', 65, 55, 26),
  deco('cherry', 58, 88, 52),
  deco('cherry', 36, 76, 45),
  deco('plant', 80, 53, 28),
  deco('lamp', 63, 83, 48),
  deco('rug', 45, 66, 0),
  deco('sleep', 46, 62, 34),
  deco('aquarium', 31, 43, 6),
  deco('lamp', 24, 52, 21),
  deco('plant', 20, 61, 24),
  deco('cherry', 52, 36, 3),
]
export const templates: Design[] = [
  {
    name: 'Estación Aurora',
    base: 'claude',
    sky: 'orbita',
    night: false,
    hue: 0,
    agents: crew,
    pieces: station,
  },
  {
    name: 'Núcleo NVIDIA',
    base: 'nvidia',
    sky: 'aurora',
    night: false,
    hue: 0,
    agents: crew,
    pieces: layouts.nvidia,
  },
  { name: 'Jardín lunar', base: 'claude', sky: 'ocaso', night: true, hue: 75, agents: crew, pieces: garden },
  {
    name: 'Base Claude',
    base: 'claude',
    sky: 'vacio',
    night: false,
    hue: 0,
    agents: crew,
    pieces: layouts.claude,
  },
]
// Template changes keep local profiles. Only positions belonging to an original seat reset.
export function withTeam(template: Design, agents: Agent[]): Design {
  return {
    ...template,
    agents: agents.map((a) => {
      const seat = template.agents.find((s) => s.id === a.id)
      return seat
        ? { ...a, x: seat.x, y: seat.y, z: seat.z, desk: seat.desk, face: seat.face }
        : { ...a, desk: undefined }
    }),
  }
}
export function activity(index: number, step: number) {
  const tasks = [
    ['Compilando la interfaz', 'Revisando componentes', 'Preparando la versión web'],
    ['Procesando métricas', 'Calculando tendencias', 'Validando los datos'],
    ['Diseñando iconos', 'Ajustando la paleta', 'Revisando el contraste'],
    ['Ejecutando pruebas', 'Validando el formulario', 'Revisando errores'],
    ['Editando la guía', 'Preparando ejemplos', 'Revisando la traducción'],
    ['Comparando fuentes', 'Leyendo referencias', 'Resumiendo resultados'],
  ][index % 6]
  // Over twelve steps each member spends two waiting, two on break and eight
  // working. Stagger the rotations so four of every six are always working.
  const phase = ((step % 12) + 12) % 12
  const waiting = (4 + Math.floor(phase / 2)) % 6
  const idle = (5 + Math.ceil(phase / 2)) % 6
  const state: Status = index % 6 === waiting ? 'waiting' : index % 6 === idle ? 'idle' : 'working'
  return {
    state,
    task:
      state === 'waiting'
        ? 'Esperando revisión'
        : state === 'idle'
          ? 'Pausa para el café'
          : tasks[(((Math.floor(step / 2) + index) % 3) + 3) % 3],
  }
}
export function history(agents: Agent[], step: number) {
  if (!agents.length) return []
  const actions = [
    'Actualizó el proyecto',
    'Compartió sus avances',
    'Completó una tarea',
    'Revisó los cambios',
    'Anotó una mejora',
  ]
  const order = [2, 3, 4, 1, 5, 0].filter((n) => n < agents.length)
  for (let i = 6; i < agents.length; i++) order.push(i)
  return Array.from({ length: 24 }, (_, i) => {
    const at = step - i
    const n = order[((-at % order.length) + order.length) % order.length]
    const state = activity(n, at).state
    const action = actions[((at % actions.length) + actions.length) % actions.length]
    const label = state === 'waiting' ? 'Pidió una revisión' : state === 'idle' ? 'Inició una pausa' : action
    return { agent: agents[n], label, state, age: i * 30 }
  })
}

// Clamp movement to floor coordinates. The room projects X and Z along its two diagonals.
export function floor(x: number, y: number) {
  const u = (x - 43.77) / 2.0771,
    v = (y - 23.09) / 1.5578
  const a = clamp((v + u) / 2, 1.1, 25.1),
    b = clamp((v - u) / 2, 1.25, 19.5)
  return { x: +(43.77 + (a - b) * 2.0771).toFixed(2), y: +(23.09 + (a + b) * 1.5578).toFixed(2) }
}
export function move(d: Design, id: string, dx: number, dy: number): Design {
  const piece = d.pieces.find((p) => p.id === id)
  const ids = new Set([id])
  const match = piece && /^(desk|chair)-(\d+)$/.exec(id)
  if (match) {
    ids.add('desk-' + match[2])
    ids.add('chair-' + match[2])
  }
  const group: Point[] = [
    ...d.pieces.filter((p) => ids.has(p.id)),
    ...d.agents.filter((a) => a.id === id || (a.desk && ids.has(a.desk))),
  ]
  if (!group.length) return d
  // The floor clamps its two diagonal axes independently. Apply each
  // member's limits to the same displacement so the entire group still fits.
  for (const p of group) {
    const target = floor(p.x + dx, p.y + dy)
    dx = target.x - p.x
    dy = target.y - p.y
  }
  // Keep the seat behind the agent and the console in front, even at the edges.
  const depths = group.map((p) => p.z)
  const dz = clamp(
    Math.round(dy),
    Math.min(0, 1 - Math.min(...depths)),
    Math.max(0, 90 - Math.max(...depths)),
  )
  const shift = <T extends Point>(p: T): T => ({
    ...p,
    x: +(p.x + dx).toFixed(2),
    y: +(p.y + dy).toFixed(2),
    z: p.z + dz,
  })
  return {
    ...d,
    pieces: d.pieces.map((p) => (ids.has(p.id) ? shift(p) : p)),
    agents: d.agents.map((a) =>
      a.id === id ? { ...shift(a), desk: undefined } : a.desk && ids.has(a.desk) ? shift(a) : a,
    ),
  }
}

function requireValid(value: unknown): asserts value {
  if (!value) throw new Error('El archivo no contiene un diseño de Órbita válido.')
}
function number(v: unknown, lo: number, hi: number) {
  requireValid(typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi)
  return v
}
function str(v: unknown, max: number) {
  requireValid(typeof v === 'string' && v.trim().length && v.length <= max)
  return v.trim()
}
function origin(v: unknown): Origin {
  requireValid(v === 'claude' || v === 'nvidia')
  return v
}
export function designFrom(raw: unknown): Design {
  requireValid(raw && typeof raw === 'object')
  const d = raw as Design
  requireValid(
    Array.isArray(d.pieces) &&
      d.pieces.length <= limit &&
      Array.isArray(d.agents) &&
      d.agents.length > 0 &&
      d.agents.length <= maxAgents,
  )
  requireValid(Object.hasOwn(skies, d.sky) && typeof d.sky === 'string' && typeof d.night === 'boolean')
  requireValid(
    d.photo === undefined ||
      (typeof d.photo === 'string' &&
        d.photo.length < 1100000 &&
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.photo)),
  )
  const ids = new Set<string>()
  const point = (p: Piece | Agent) => {
    const id = str(p.id, 60)
    requireValid(/^[\w-]+$/.test(id) && !ids.has(id))
    ids.add(id)
    return { id, x: number(p.x, 0, 100), y: number(p.y, 0, 100), z: number(p.z, 0, 100) }
  }
  const pieces = d.pieces.map((p) => {
    requireValid(p && typeof p.key === 'string' && Object.hasOwn(items, p.key))
    return { ...point(p), key: p.key }
  })
  const agents = d.agents.map((a): Agent => {
    requireValid(
      a &&
        typeof a.avatar === 'string' &&
        Object.hasOwn(avatars, a.avatar) &&
        (a.face === 'front-left' || a.face === 'front-right'),
    )
    const desk = pieces.find((p) => p.id === a.desk && items[p.key].screens?.length)?.id
    return {
      ...point(a),
      name: str(a.name, 22),
      role: str(a.role, 50),
      provider: origin(a.provider),
      face: a.face,
      avatar: a.avatar,
      tone: number(a.tone, 0, 360),
      desk,
    }
  })
  return {
    name: str(d.name, 36),
    base: origin(d.base),
    sky: d.sky,
    hue: number(d.hue, -180, 180),
    night: d.night,
    pieces,
    agents,
    photo: d.photo,
  }
}
export function parseExport(text: string) {
  const file = JSON.parse(text)
  requireValid(file.orbita === 1)
  return designFrom(file.design)
}
export const exportText = (design: Design) => JSON.stringify({ orbita: 1, design }, null, 2)
