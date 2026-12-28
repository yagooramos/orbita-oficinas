import { characters, type Origin, type Facing } from './art.ts'
import { extraCharacters } from './extras.ts'

export const labels = [
  'Gatito',
  'Corgi',
  'Zorro',
  'Panda',
  'Capibara',
  'Tigre',
  'Panda rojo',
  'Koala',
  'Conejo',
  'Mapache',
  'Nutria',
  'León',
  'Elefante',
  'Jirafa',
  'Mono',
  'Pingüino',
  'Búho',
  'Guacamayo',
  'Patito',
  'Tucán',
  'Ajolote',
  'Pulpo',
  'Tortuga marina',
  'Tiburón',
  'Foca',
  'Pez payaso',
  'Cangrejo',
  'Delfín',
  'Medusa',
  'Orca',
  'Dragón',
  'Unicornio',
  'Fénix',
  'Murciélago',
  'Grifo',
  'Rana',
  'Salamandra',
  'Abeja',
  'Yeti',
  'Duende seta',
]
export const categories = ['Tierra', 'Mar', 'Aves', 'Fantasía', 'Órbita', 'Claude', 'NVIDIA']
export const accessories = [
  'Sin accesorio',
  'Corona',
  'Lazo',
  'Brote',
  'Auriculares',
  'Halo',
  'Sombrero',
  'Flor',
]
export type Avatar = { label: string; group: number; sprite?: number; left?: string; right?: string }
export const avatars: Record<string, Avatar> = {}
labels.forEach((label, i) => {
  avatars['animal/' + i] = {
    label,
    group: i < 15 || i === 35 || i === 36 || i === 37 ? 0 : i < 20 ? 2 : i < 30 ? 1 : 3,
    sprite: i,
  }
})
for (const [key, data] of Object.entries({ ...extraCharacters, ...characters })) {
  avatars[key] = { ...data, group: key.startsWith('extra') ? 4 : key.startsWith('claude') ? 5 : 6 }
}

export type Agent = {
  id: string
  name: string
  role: string
  provider: Origin
  avatar: string
  tone: number
  face: Facing
  accessory: number
}
export type Preferences = { contrast: boolean; still: boolean; names: boolean; large: boolean }
export const defaults: Preferences = { contrast: false, still: false, names: true, large: false }
export const providerName = { claude: 'Claude', nvidia: 'NVIDIA' }
export const states = { working: 'Trabajando', waiting: 'En espera', idle: 'En pausa' }
export type Status = keyof typeof states
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
export const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
export const maxAgents = 16
export const bases = [
  'Copa de la ceiba',
  'Concha de coral',
  'Santuario sumergido',
  'Claro de musgo',
  'Terraza de cedro',
  'Meseta de arcilla',
  'Patio de mosaico',
  'Playa de nácar',
  'Roca de obsidiana',
  'Témpano azul',
  'Geoda violeta',
  'Ciudadela',
  'Círculo de los sabios',
  'Hangar',
  'Estación Claude',
  'Placa NVIDIA',
]
export const climates = [
  'Automático',
  'Despejado',
  'Lluvia',
  'Nieve',
  'Hojas',
  'Pétalos',
  'Burbujas',
  'Ceniza',
  'Polvo de estrellas',
]
export const breaks = ['Alternar', 'Descansar en el puesto', 'Pasear']
export const worldInfo: [string, number, number, string, string][] = [
  ['Jungla esmeralda', 0, 4, '#ffec8c', 'Naturaleza'],
  ['Arrecife de coral', 1, 6, '#a5efff', 'Océano'],
  ['Abismo de medusas', 2, 6, '#ad9bff', 'Océano'],
  ['Bosque encantado', 3, 4, '#ffe389', 'Fantasía'],
  ['Jardín japonés', 4, 5, '#ffdfec', 'Naturaleza'],
  ['Sabana dorada', 5, 1, '#ffeda1', 'Naturaleza'],
  ['Oasis de las dunas', 6, 1, '#f8eca8', 'Naturaleza'],
  ['Isla tropical', 7, 1, '#d7faff', 'Océano'],
  ['Volcán de ceniza', 8, 7, '#ff8b38', 'Naturaleza'],
  ['Glaciar boreal', 9, 3, '#b3fff7', 'Naturaleza'],
  ['Cueva de cristales', 10, 8, '#e5adff', 'Fantasía'],
  ['Pantano bioluminiscente', 2, 1, '#70fff4', 'Fantasía'],
  ['Castillo de la colina', 11, 4, '#ffe8ac', 'Fantasía'],
  ['Biblioteca mágica', 12, 8, '#ffcd79', 'Fantasía'],
  ['Ciudad de neón', 13, 1, '#fca6ff', 'Futuro'],
  ['Tejados bajo la lluvia', 4, 2, '#ffd9a1', 'Naturaleza'],
  ['Islas flotantes', 11, 8, '#ffecb9', 'Fantasía'],
  ['Estación Aurora', 14, 8, '#aaaaff', 'Futuro'],
  ['Núcleo NVIDIA', 15, 1, '#8eff99', 'Futuro'],
  ['Colonia lunar', 13, 8, '#bae7ff', 'Futuro'],
]
export type Design = {
  name: string
  sky: number
  base: number
  hue: number
  night: boolean
  climate: number
  effects: boolean
  animate: boolean
  rest: number
  agents: Agent[]
  photo?: string
}
const starter: [string, string, number, number][] = [
  ['Nova', 'Desarrollo web', 6, 3],
  ['Atlas', 'Análisis de datos', 3, 0],
  ['Luna', 'Diseño de interfaces', 20, 0],
  ['Pixel', 'Pruebas de software', 30, 0],
  ['Milo', 'Documentación', 16, 0],
  ['Echo', 'Investigación', 0, 0],
]
const crew = starter.map(
  ([name, role, sprite, accessory], i): Agent => ({
    id: 'a' + i,
    name,
    role,
    provider: i % 2 ? 'nvidia' : 'claude',
    avatar: 'animal/' + sprite,
    accessory,
    tone: 0,
    face: i % 3 === 0 ? 'front-right' : 'front-left',
  }),
)
export const templates: Design[] = worldInfo.map(([name, base], sky) => ({
  name,
  sky,
  base,
  night: false,
  hue: 0,
  agents: crew,
  climate: 0,
  effects: true,
  animate: true,
  rest: 0,
}))
export function withTeam(template: Design, current: Design): Design {
  return {
    ...template,
    agents: current.agents,
    animate: current.animate,
    rest: current.rest,
    effects: current.effects,
    climate: current.climate,
  }
}
// Four bases have a second architectural variant in another landscape.
export function skin(d: Design) {
  if (d.base === 2 && d.sky === 11) return 18
  if (d.base === 4 && d.sky === 15) return 19
  if (d.base === 11 && d.sky === 16) return 14
  if (d.base === 13 && d.sky === 19) return 15
  return d.base >= 14 ? d.base + 2 : d.base
}
export function swap(d: Design, from: number, to: number) {
  if (from === to || !d.agents[from] || !d.agents[to]) return d
  const agents = [...d.agents]
  ;[agents[from], agents[to]] = [agents[to], agents[from]]
  return { ...d, agents }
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
  const idx = (v: number, max: number) => {
    requireValid(Number.isInteger(v))
    return number(v, 0, max - 1)
  }
  const bool = (v: boolean) => {
    requireValid(typeof v === 'boolean')
    return v
  }
  requireValid(Array.isArray(d.agents) && d.agents.length > 0 && d.agents.length <= maxAgents)
  requireValid(
    d.photo === undefined ||
      (typeof d.photo === 'string' &&
        d.photo.length < 1100000 &&
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.photo)),
  )
  const ids = new Set<string>()
  const agents = d.agents.map((a): Agent => {
    requireValid(
      a &&
        typeof a.avatar === 'string' &&
        Object.hasOwn(avatars, a.avatar) &&
        (a.face === 'front-left' || a.face === 'front-right'),
    )
    const id = str(a.id, 60)
    requireValid(/^[\w-]+$/.test(id) && !ids.has(id))
    ids.add(id)
    return {
      id,
      name: str(a.name, 22),
      role: str(a.role, 50),
      avatar: a.avatar,
      provider: origin(a.provider),
      face: a.face,
      tone: number(a.tone, 0, 360),
      accessory: idx(a.accessory, accessories.length),
    }
  })
  return {
    name: str(d.name, 36),
    base: idx(d.base, bases.length),
    sky: idx(d.sky, templates.length),
    night: bool(d.night),
    hue: number(d.hue, -180, 180),
    climate: idx(d.climate, climates.length),
    rest: idx(d.rest, breaks.length),
    effects: bool(d.effects),
    animate: bool(d.animate),
    agents,
    photo: d.photo,
  }
}
export function parseExport(text: string) {
  const file = JSON.parse(text)
  if (file.orbita === 1) {
    const old = file.design
    const scene = old.base === 'nvidia' ? 18 : 17
    return designFrom({
      ...templates[scene],
      name: old.name,
      hue: old.hue,
      night: old.night,
      photo: old.photo,
      agents: old.agents.map((a: Agent) => ({ ...a, accessory: 0 })),
    })
  }
  requireValid(file.orbita === 2)
  return designFrom(file.design)
}
export const exportText = (design: Design) => JSON.stringify({ orbita: 2, design }, null, 2)
