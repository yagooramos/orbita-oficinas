import {
  characters,
  layouts,
  seats,
  type Origin,
  type Facing,
  type Piece,
} from './art.ts'
import { extraCharacters } from './extras.ts'
import planes from './planes.json' with { type: 'json' }
import { items, anchor, isTurned, role, themed, themes, turnedKey, type Role } from './themes.ts'

export { items }
export type { Piece }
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
  'Escafandra',
  'Gorro de lana',
  'Sombrero de paja',
  'Antena',
  'Hoja de lluvia',
  'Casco con luz',
  'Birrete',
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

export type Point = { x: number; y: number; z: number }
export type Agent = Point & {
  id: string
  name: string
  role: string
  provider: Origin
  avatar: string
  tone: number
  face: Facing
  accessory: number
  desk?: string
}
export type Preferences = { contrast: boolean; still: boolean; names: boolean; large: boolean }
export const defaults: Preferences = { contrast: false, still: false, names: true, large: false }
export const providerName = { claude: 'Claude', nvidia: 'NVIDIA' }
export const states = { working: 'Trabajando', waiting: 'En espera', idle: 'En pausa' }
export type Status = keyof typeof states
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
export const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
export const maxAgents = 16
export const limit = 100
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
  'Hoja de nenúfar',
  'Ciudadela',
  'Círculo de los sabios',
  'Azotea de neón',
  'Mirador de tejas',
  'Templo de las nubes',
  'Estación Claude',
  'Placa NVIDIA',
  'Plataforma lunar',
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
// Nombre, clima automático, color de los destellos y grupo de la galería. El índice es el del mundo.
export const worldInfo: [string, number, string, string][] = [
  ['Jungla esmeralda', 4, '#ffec8c', 'Naturaleza'],
  ['Arrecife de coral', 6, '#a5efff', 'Océano'],
  ['Abismo de medusas', 6, '#ad9bff', 'Océano'],
  ['Bosque encantado', 4, '#ffe389', 'Fantasía'],
  ['Jardín japonés', 5, '#ffdfec', 'Naturaleza'],
  ['Sabana dorada', 1, '#ffeda1', 'Naturaleza'],
  ['Oasis de las dunas', 1, '#f8eca8', 'Naturaleza'],
  ['Isla tropical', 1, '#d7faff', 'Océano'],
  ['Volcán de ceniza', 7, '#ff8b38', 'Naturaleza'],
  ['Glaciar boreal', 3, '#b3fff7', 'Naturaleza'],
  ['Cueva de cristales', 8, '#e5adff', 'Fantasía'],
  ['Pantano bioluminiscente', 1, '#70fff4', 'Fantasía'],
  ['Castillo de la colina', 4, '#ffe8ac', 'Fantasía'],
  ['Biblioteca mágica', 8, '#ffcd79', 'Fantasía'],
  ['Ciudad de neón', 1, '#fca6ff', 'Futuro'],
  ['Tejados bajo la lluvia', 2, '#ffd9a1', 'Naturaleza'],
  ['Islas flotantes', 8, '#ffecb9', 'Fantasía'],
  ['Estación Aurora', 8, '#aaaaff', 'Futuro'],
  ['Núcleo NVIDIA', 1, '#8eff99', 'Futuro'],
  ['Colonia lunar', 8, '#bae7ff', 'Futuro'],
]
// Habitantes de cada paisaje, por orden de perfil: personaje y accesorio.
export const natives: [number, number][][] = [
  [[19, 0], [14, 3], [35, 0], [17, 0], [5, 7], [4, 3], [30, 0], [36, 0], [37, 0], [22, 7]],
  [[25, 0], [21, 0], [20, 7], [26, 0], [22, 3], [27, 0], [28, 0], [23, 0], [24, 7], [29, 0]],
  [[28, 0], [21, 5], [23, 0], [29, 0], [20, 0], [22, 0], [27, 0], [26, 0], [25, 0], [24, 0]],
  [[39, 0], [2, 3], [16, 0], [9, 7], [8, 0], [37, 0], [35, 0], [31, 0], [33, 0], [1, 3]],
  [[3, 10], [6, 0], [2, 0], [0, 2], [18, 10], [8, 7], [10, 0], [35, 0], [9, 0], [16, 0]],
  [[11, 0], [13, 0], [12, 7], [14, 10], [37, 0], [16, 0], [5, 0], [17, 0], [1, 10], [36, 0]],
  [[2, 0], [0, 1], [36, 0], [13, 7], [17, 0], [22, 10], [16, 0], [11, 0], [14, 0], [35, 0]],
  [[26, 0], [17, 7], [22, 10], [24, 0], [19, 0], [14, 10], [18, 0], [27, 0], [25, 0], [0, 7]],
  [[30, 0], [32, 0], [36, 0], [33, 0], [34, 0], [26, 0], [11, 0], [5, 0], [2, 0], [16, 13]],
  [[15, 9], [24, 0], [38, 0], [29, 0], [8, 9], [16, 9], [2, 9], [31, 0], [7, 9], [3, 9]],
  [[33, 0], [9, 13], [36, 0], [31, 0], [30, 0], [10, 13], [39, 0], [28, 0], [16, 13], [8, 13]],
  [[35, 0], [36, 0], [10, 12], [22, 0], [33, 0], [37, 0], [18, 12], [39, 0], [4, 12], [21, 0]],
  [[34, 0], [30, 0], [11, 1], [31, 0], [1, 6], [16, 0], [2, 0], [8, 1], [32, 0], [9, 0]],
  [[16, 14], [0, 14], [9, 0], [33, 6], [7, 14], [39, 0], [2, 14], [3, 0], [8, 6], [6, 0]],
  [[9, 11], [0, 0], [2, 11], [21, 0], [5, 0], [33, 11], [3, 0], [30, 11], [16, 0], [36, 11]],
  [[10, 12], [6, 10], [9, 12], [35, 0], [16, 0], [3, 10], [0, 12], [2, 0], [1, 10], [18, 12]],
  [[31, 0], [34, 0], [32, 0], [37, 5], [18, 5], [17, 0], [30, 0], [8, 5], [16, 0], [33, 5]],
  [[14, 8], [1, 8], [3, 8], [0, 8], [6, 8], [21, 8], [8, 8], [9, 8], [28, 8], [7, 8]],
  [[30, 11], [35, 0], [16, 11], [36, 11], [9, 0], [22, 11], [33, 11], [37, 11], [0, 0], [3, 0]],
  [[8, 8], [14, 8], [15, 8], [1, 8], [38, 8], [9, 8], [2, 8], [3, 8], [24, 8], [0, 8]],
]
// Equipo de las primeras versiones, igual en todos los mundos.
const formerCrew: [number, number][] = [[6, 3], [3, 0], [20, 0], [30, 0], [16, 0], [0, 0]]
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
  pieces: Piece[]
  agents: Agent[]
  photo?: string
}

// El suelo mide 26 × 20 unidades. Cada pieza guarda el centro inferior de su dibujo en
// porcentaje de la escena, igual que las salas originales.
const EDGE_X = 43.77,
  EDGE_Y = 22,
  STEP_X = 2.0771,
  STEP_Y = 1.5578
const DEPTH = 0.9
const half = (v: number) => Math.round(v * 2) / 2
const cents = (v: number) => +v.toFixed(2)
function place(id: string, key: string, a: number, b: number): Piece {
  const [dx, dy] = anchor(key)
  return {
    id,
    key,
    x: cents(EDGE_X + (a - b) * STEP_X + dx / 9.6),
    y: cents(EDGE_Y + (a + b) * STEP_Y + dy / 6.4),
    z: half((a + b) * STEP_Y * DEPTH),
  }
}
/** Punto de apoyo de una pieza en unidades del suelo. */
export function footing(p: Piece): [number, number] {
  const [dx, dy] = anchor(p.key)
  const u = (p.x - (p.flip ? -dx : dx) / 9.6 - EDGE_X) / STEP_X,
    v = (p.y - dy / 6.4 - EDGE_Y) / STEP_Y
  return [(v + u) / 2, (v - u) / 2]
}
const isDesk = (p: Piece) => !!items[p.key].screens?.length
const facesRight = (p: Piece) => isTurned(p.key) !== !!p.flip

type Slot = [number, number, 1?]
type Plan = {
  listos: number
  mesas: Slot[]
  hito: Slot
  banco: Slot
  velador: Slot
} & Record<'rincon' | 'grande' | 'chico' | 'luz' | 'detalle', Slot[]>
// Cada sala tiene su distribución: los puestos ya montados y otros que solo aparecen al ampliar el equipo.
const plans = planes as unknown as Record<string, Plan>
// Huecos libres de las dos oficinas originales, que tienen su propio reparto.
const spare: Record<number, Slot[]> = {
  17: [
    [4.9, 6, 1], [4.9, 14, 1], [13.4, 4.4], [17.2, 17], [21, 4.4], [4.9, 10, 1], [9.2, 15.4, 1], [17.2, 4.4],
    [13, 17.4], [9.6, 4.4], [21.4, 17], [19, 12.8], [9, 10.6, 1], [4.9, 17.9, 1], [23.2, 13.4],
  ],
  18: [
    [9.7, 4.7], [4.9, 9.4, 1], [18.2, 4.7], [10.6, 17], [4.9, 13.4, 1], [13.95, 4.7], [5.4, 4.7], [14.9, 17],
    [19.2, 17], [22.4, 4.7], [19, 13.2], [8.9, 13, 1], [4.9, 17.3, 1], [8.9, 8.9, 1], [23.3, 14.4],
  ],
}
const deskKey = (base: number, turned: boolean): [string, string] => [
  themed('m0/' + (turned ? 'mesa-girada' : 'mesa'), base),
  themed('m0/' + (turned ? 'silla-girada' : 'silla'), base),
]
const BEHIND = 1.16
function workplace(n: number, base: number, [a, b, turned]: Slot): Piece[] {
  const [desk, chair] = deskKey(base, !!turned)
  return [
    place('chair-' + n, chair, a - (turned ? BEHIND : 0), b - (turned ? 0 : BEHIND)),
    place('desk-' + n, desk, a, b),
  ]
}
function furnish(base: number): Piece[] {
  const plan = plans[base]
  const one = (id: string, kind: Role, [a, b, turned]: Slot) =>
    place(id, themed('m0/' + kind + (turned ? '-girado' : ''), base), a, b)
  const several = (id: string, kind: 'rincon' | 'grande' | 'chico' | 'luz' | 'detalle') =>
    plan[kind].map((s, i) => one(id + '-' + (i + 1), kind, s))
  return [
    ...plan.mesas.slice(0, plan.listos).flatMap((slot, i) => workplace(i + 1, base, slot)),
    one('landmark', 'hito', plan.hito),
    one('bench', 'banco', plan.banco),
    one('lounge-table', 'velador', plan.velador),
    ...several('corner', 'rincon'),
    ...several('tall', 'grande'),
    ...several('small', 'chico'),
    ...several('light', 'luz'),
    ...several('detail', 'detalle'),
  ]
}

// Mantiene al agente detrás de la mesa y delante de la silla, también al moverla o girarla.
export function atDesk(a: Agent, p?: Piece): Agent {
  if (!p || !isDesk(p)) return { ...a, desk: undefined }
  const turned = facesRight(p)
  return {
    ...a,
    ...floor(p.x + (turned ? -2.41 : 2.41), p.y - 3.16 - anchor(p.key)[1] / 6.4),
    desk: p.id,
    face: turned ? 'front-right' : 'front-left',
    z: Math.max(0, p.z - 0.5),
  }
}
function onBench(a: Agent, p: Piece): Agent {
  const right = facesRight(p)
  const [u, v] = footing(p)
  return {
    ...a,
    ...floor(EDGE_X + (u - v) * STEP_X + (right ? 0.73 : -0.73), EDGE_Y + (u + v) * STEP_Y - 0.38),
    z: p.z + 0.5,
    face: right ? 'front-right' : 'front-left',
    desk: undefined,
  }
}
export function openDesks(d: Design, agentId?: string) {
  return d.pieces.filter((p) => isDesk(p) && !d.agents.some((a) => a.id !== agentId && a.desk === p.id))
}
// Monta otro puesto en el primer hueco libre previsto para la base.
function addWorkplace(d: Design): Design {
  if (d.pieces.length + 2 > limit) return d
  const taken = d.pieces.filter((p) => items[p.key].h > 30 && p.key !== 'extra/rug')
  const slot = (spare[d.base] ?? plans[d.base].mesas).find(([a, b]) =>
    taken.every((p) => {
      const [x, y] = footing(p)
      return Math.hypot(x - a, y - b) > (isDesk(p) ? 3 : p.id === 'landmark' ? 3.4 : items[p.key].w > 60 ? 2.9 : 1.7)
    }),
  )
  if (!slot) return d
  const n = Math.max(0, ...d.pieces.map((p) => Number(/^(?:desk|chair)-(\d+)$/.exec(p.id)?.[1] || 0))) + 1
  return { ...d, pieces: [...d.pieces, ...workplace(n, d.base, slot)] }
}
/** Añade un agente en el puesto libre más despejado. Si no queda ninguno, monta uno nuevo. */
export function addAgent(d: Design, agent: Agent): Design {
  const distance = (p: Piece) => Math.min(99, ...d.agents.map((a) => Math.hypot(p.x - a.x, p.y - 6 - a.y)))
  let next = d
  if (!openDesks(d).length) next = addWorkplace(d)
  const desk = openDesks(next).sort((a, b) => distance(b) - distance(a))[0]
  const n = d.agents.length
  const seated = desk
    ? atDesk(agent, desk)
    : { ...agent, desk: undefined, ...floor(54 + (n % 5) * 4, 62 + (n % 3) * 5), z: 56 }
  return { ...next, agents: [...next.agents, seated] }
}
const starter: [string, string][] = [
  ['Nova', 'Desarrollo web'],
  ['Atlas', 'Análisis de datos'],
  ['Luna', 'Diseño de interfaces'],
  ['Pixel', 'Pruebas de software'],
  ['Milo', 'Documentación'],
  ['Echo', 'Investigación'],
]
type Profile = Omit<Agent, 'x' | 'y' | 'z' | 'desk' | 'face'>
export const nativeLook = (sky: number, i: number) => {
  const [sprite, accessory] = natives[sky][i % natives[sky].length]
  return { avatar: 'animal/' + sprite, accessory }
}
const crew = (sky: number) =>
  starter.map(
    ([name, role], i): Profile => ({
      id: 'a' + i,
      name,
      role,
      provider: i % 2 ? 'nvidia' : 'claude',
      ...nativeLook(sky, i),
      tone: 0,
    }),
  )
/** Quien lleva el aspecto propio de un paisaje lo cambia al viajar. Los elegidos a mano se conservan. */
function acclimatize(agents: Agent[], from: number | [number, number][], to: number) {
  const known = typeof from === 'number' ? natives[from] : from
  return agents.map((a, i) => {
    const look = known[i]
    return look && a.avatar === 'animal/' + look[0] && a.accessory === look[1] ? { ...a, ...nativeLook(to, i) } : a
  })
}
export const changeSky = (d: Design, sky: number): Design => ({
  ...d,
  sky,
  agents: acclimatize(d.agents, d.sky, sky),
})
/** Viste a todo el equipo con habitantes del paisaje actual, conservando nombres y tareas. */
export const dressForWorld = (d: Design): Design => ({
  ...d,
  agents: d.agents.map((a, i) => ({ ...a, ...nativeLook(d.sky, i), tone: i < 10 ? 0 : 60 })),
})
// Huella de las salas anteriores, que compartían tres distribuciones. La placa no ha cambiado.
const former = [
  'arkjcs', '9tamur', '1hrb86t', 'ytiqfn', 'mi6x5r', '1dahni6', '63brym', 'e90z18', '1hzg515', '1i8bxpw',
  'avzijr', 'focudj', 'wjzb9', 'kde67m', '13dk6q8', 'ta7ff1', 'o9h96b', 'zj52l8', '', '1a8hwjl',
]
/** Una sala guardada sin retocar pasa a la distribución nueva de su base. Las propias se quedan como están. */
export function refresh(d: Design): Design {
  const added = d.base === 17 ? 17 : 9
  let hash = 2166136261
  const own = d.pieces.filter((p) => !(Number(/^(?:desk|chair)-(\d+)$/.exec(p.id)?.[1] ?? 0) > added))
  for (const c of own.map((p) => [p.id, p.key, p.x, p.y].join()).join())
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0
  if (hash.toString(36) !== former[d.base]) return d
  const { pieces, agents } = seatTeam(templates[d.base], d)
  return { ...d, pieces, agents }
}
/** Pone al día una sala guardada antes de que cada mundo tuviera sus habitantes. */
export const welcomeNatives = (d: Design): Design => ({ ...d, agents: acclimatize(d.agents, formerCrew, d.sky) })
// La estación mezcla mobiliario de las dos oficinas originales y la placa conserva el suyo.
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
        'plant-2',
        'plant-3',
        'plant-5',
      ].includes(p.id),
  )
  .map((p) => {
    if (['desk-4', 'desk-5', 'chair-4', 'chair-5', 'desk-6', 'chair-6', 'desk-2', 'chair-2'].includes(p.id))
      return layouts.nvidia.find((q) => q.id === p.id)!
    const variants: Record<string, string> = {
      'plant-1': 'extra/lamp',
      coffee: 'claude/coffee-on',
      'sleep-pod': 'extra/arcade',
    }
    return { ...p, key: variants[p.id] || p.key }
  })
const station = [
  ...layoutsMixed,
  place('telescope', 'm17/grande', 2, 7.4),
  place('satellite', 'm17/rincon', 2.6, 18.4),
  place('meteor-1', 'm17/detalle', 9, 1.6),
  place('meteor-2', 'm17/detalle', 17.6, 18.8),
]
const originalSeats = ['spot-13', 'spot-4', 'spot-1', 'spot-6', 'spot-16', 'deck-11']
function originalCrew(pieces: Piece[], world: number): Agent[] {
  return crew(world).map((a, i) => {
    const seat = seats.find((s) => s.id === originalSeats[i])!
    const z = (pieces.find((p) => p.id === seat.desk)?.z ?? 46) - 0.5
    return { ...a, x: seat.x, y: seat.y, z, desk: seat.desk, face: seat.face }
  })
}
function themedCrew(pieces: Piece[], world: number): Agent[] {
  return crew(world).map((a, i) => {
    const agent = { ...a, x: 50, y: 60, z: 50, face: 'front-left' as Facing }
    return i < 5
      ? atDesk(agent, pieces.find((p) => p.id === 'desk-' + (i + 1)))
      : onBench(agent, pieces.find((p) => p.id === 'bench')!)
  })
}
export const templates: Design[] = worldInfo.map(([name], world) => {
  const own = themes.includes(world)
  const pieces = own ? furnish(world) : world === 17 ? station : layouts.nvidia
  return {
    name,
    sky: world,
    base: world,
    night: false,
    hue: 0,
    climate: 0,
    effects: true,
    animate: true,
    rest: 0,
    pieces,
    agents: own ? themedCrew(pieces, world) : originalCrew(pieces, world),
  }
})
/** Lleva un equipo a un mundo: reparte los puestos y adapta a quien no se haya personalizado. */
export const withTeam = (template: Design, current: Design): Design =>
  seatTeam(template, { ...current, agents: acclimatize(current.agents, current.sky, template.sky) })
/** Reparte los puestos de una plantilla sin cambiar a nadie de aspecto. */
export function seatTeam(template: Design, current: Design): Design {
  let next: Design = {
    ...template,
    animate: current.animate,
    rest: current.rest,
    effects: current.effects,
    climate: current.climate,
    agents: current.agents.slice(0, template.agents.length).map((a, i) => {
      const { x, y, z, face, desk } = template.agents[i]
      return { ...a, x, y, z, face, desk }
    }),
  }
  for (const a of current.agents.slice(template.agents.length)) next = addAgent(next, a)
  return next
}
const samePiece = (a: Piece, b?: Piece) =>
  !!b && a.key === b.key && a.x === b.x && a.y === b.y && a.z === b.z && !a.flip === !b.flip
/** La distribución sigue siendo la de la plantilla, sin contar los puestos añadidos con el equipo. */
export function isOriginalLayout(d: Design) {
  const own = templates[d.base].pieces
  return (
    own.every((p) => samePiece(p, d.pieces.find((q) => q.id === p.id))) &&
    d.pieces.every((p) => own.some((q) => q.id === p.id) || /^(desk|chair)-\d+$/.test(p.id))
  )
}
/** Cambia la base. Una sala sin retocar recibe la distribución nueva; una propia conserva la suya. */
export function changeBase(d: Design, base: number): Design {
  if (base === d.base) return d
  if (isOriginalLayout(d)) {
    const { pieces, agents } = seatTeam(templates[base], d)
    return { ...d, base, pieces, agents }
  }
  return { ...d, base, pieces: d.pieces.map((p) => redress(p, base)) }
}
function redress(p: Piece, base: number): Piece {
  let key = themed(p.key, base)
  if (key === p.key) return p
  let flip = p.flip
  // Los sofás originales solo tienen un lado dibujado y se giran con un reflejo.
  const wasBench = role(p.key) === 'banco' || role(p.key) === 'banco-girado'
  if (wasBench) {
    const right = facesRight(p)
    if (/^m/.test(key)) {
      key = 'm' + base + (right ? '/banco-girado' : '/banco')
      flip = undefined
    } else flip = right || undefined
  }
  const [a, b] = footing(p)
  const { x, y } = place(p.id, key, a, b)
  const dx = flip ? (-2 * anchor(key)[0]) / 9.6 : 0
  const next: Piece = { id: p.id, key, x: cents(clamp(x + dx, 0, 100)), y: cents(clamp(y, 0, 100)), z: p.z }
  return flip ? { ...next, flip } : next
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
const stationId = /^(desk|chair)-(\d+)$/
function groupOf(d: Design, id: string) {
  const ids = new Set([id])
  const match = stationId.exec(id)
  if (match && d.pieces.some((p) => p.id === id)) {
    ids.add('desk-' + match[2])
    ids.add('chair-' + match[2])
  }
  return ids
}
export function move(d: Design, id: string, dx: number, dy: number): Design {
  const ids = groupOf(d, id)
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
    half(dy * DEPTH),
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

/** Gira un puesto completo, un mueble o un agente sin moverlo de su sitio. */
export function rotate(d: Design, id: string): Design {
  if (d.agents.some((a) => a.id === id))
    return {
      ...d,
      agents: d.agents.map((a) =>
        a.id === id ? { ...a, face: a.face === 'front-left' ? 'front-right' : 'front-left' } : a,
      ),
    }
  const ids = groupOf(d, id)
  const turn = (p: Piece, a: number, b: number): Piece => {
    const key = turnedKey(p.key)
    const next = place(p.id, key ?? p.key, a, b)
    next.z = p.z
    if (!key && !p.flip) {
      next.flip = true
      next.x = cents(next.x - (2 * anchor(p.key)[0]) / 9.6)
    } else if (key && p.flip) next.flip = true
    return next
  }
  const desk = d.pieces.find((p) => ids.has(p.id) && isDesk(p))
  const moved = new Map<string, Piece>()
  for (const p of d.pieces.filter((p) => ids.has(p.id))) {
    let [a, b] = footing(p)
    if (desk && p !== desk) {
      // La silla pasa al otro lado de la mesa y conserva la misma distancia.
      const [x, y] = footing(desk)
      ;[a, b] = [x + (b - y), y + (a - x)]
    }
    moved.set(p.id, turn(p, a, b))
  }
  if (!moved.size) return d
  const next = {
    ...d,
    pieces: d.pieces.map((p) => moved.get(p.id) ?? p),
    agents: d.agents.map((a) => (a.desk && moved.has(a.desk) ? atDesk(a, moved.get(a.desk)) : a)),
  }
  return move(next, id, 0, 0)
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
  requireValid(Array.isArray(d.pieces) && d.pieces.length <= limit)
  requireValid(Array.isArray(d.agents) && d.agents.length > 0 && d.agents.length <= maxAgents)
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
  const pieces = d.pieces.map((p): Piece => {
    requireValid(p && typeof p.key === 'string' && Object.hasOwn(items, p.key))
    requireValid(p.flip === undefined || typeof p.flip === 'boolean')
    return { ...point(p), key: p.key, ...(p.flip ? { flip: true } : {}) }
  })
  const agents = d.agents.map((a): Agent => {
    requireValid(
      a &&
        typeof a.avatar === 'string' &&
        Object.hasOwn(avatars, a.avatar) &&
        (a.face === 'front-left' || a.face === 'front-right'),
    )
    return {
      ...point(a),
      name: str(a.name, 22),
      role: str(a.role, 50),
      avatar: a.avatar,
      provider: origin(a.provider),
      face: a.face,
      tone: number(a.tone, 0, 360),
      accessory: idx(a.accessory, accessories.length),
      desk: pieces.find((p) => p.id === a.desk && isDesk(p))?.id,
    }
  })
  return {
    name: str(d.name, 36),
    base: idx(d.base, bases.length),
    sky: idx(d.sky, worldInfo.length),
    night: bool(d.night),
    hue: number(d.hue, -180, 180),
    climate: idx(d.climate, climates.length),
    rest: idx(d.rest, breaks.length),
    effects: bool(d.effects),
    animate: bool(d.animate),
    pieces,
    agents,
    photo: d.photo,
  }
}
// En Órbita Mundos había 16 bases y cuatro cambiaban de dibujo según el paisaje.
function baseFromMundos(base: number, sky: number) {
  const variant: Record<number, number> = { 2: 11, 4: 15, 11: 16, 13: 19 }
  if (variant[base] === sky) return sky
  return base <= 10 ? base : ([12, 13, 14, 17, 18][base - 11] ?? -1)
}
export function parseExport(text: string) {
  const file = JSON.parse(text)
  const old = file?.design
  if (file?.orbita === 1) {
    requireValid(old && Array.isArray(old.agents))
    const world = origin(old.base) === 'nvidia' ? 18 : 17
    return designFrom({
      ...templates[world],
      name: old.name,
      hue: old.hue,
      night: old.night,
      photo: old.photo,
      pieces: old.pieces,
      agents: old.agents.map((a: Agent) => ({ ...a, accessory: 0 })),
    })
  }
  if (file?.orbita === 2) {
    requireValid(old && Array.isArray(old.agents))
    const base = baseFromMundos(old.base, old.sky)
    requireValid(templates[base])
    // Primero se valida todo el contenido y después se reparten los puestos en la sala nueva.
    const clean = designFrom({
      ...old,
      base,
      pieces: [],
      agents: old.agents.map((a: Agent) => ({ ...a, x: 50, y: 50, z: 50 })),
    })
    const { pieces, agents } = seatTeam(templates[base], clean)
    return { ...clean, pieces, agents }
  }
  requireValid(file?.orbita === 3)
  return designFrom(old)
}
export const exportText = (design: Design) => JSON.stringify({ orbita: 3, design }, null, 2)
