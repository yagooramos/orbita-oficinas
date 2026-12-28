import art from './mundos.json' with { type: 'json' }
import { furniture } from './art.ts'
import { extraFurniture } from './extras.ts'

export type Item = {
  label: string
  src: string
  w: number
  h: number
  screens?: number[][]
  shadow?: { src: string; w: number; h: number; dx: number; dy: number }
}
type Drawn = {
  w: number
  h: number
  dx: number
  dy: number
  src: string
  sombraSrc: string
  sombra: number[]
  screens?: number[][]
}
// Cada mundo tiene las mismas trece piezas. Así un puesto puede cambiar de decorado sin moverse.
export const roles = {
  mesa: 'Mesa',
  'mesa-girada': 'Mesa girada',
  silla: 'Silla',
  'silla-girada': 'Silla girada',
  hito: '',
  grande: '',
  chico: '',
  luz: '',
  banco: 'Banco',
  'banco-girado': 'Banco girado',
  velador: 'Mesa baja',
  rincon: '',
  detalle: '',
}
export type Role = keyof typeof roles
// Nombre de hito, pieza grande, adorno, luz, rincón y detalle
const names: Record<string, string[]> = {
  0: ['Templo de piedra', 'Tótem del jaguar', 'Flores de la selva', 'Farol de madera', 'Cabeza de piedra', 'Guacamayo'],
  1: ['Almeja gigante', 'Ancla hundida', 'Coral tubo', 'Lámpara de burbuja', 'Submarino amarillo', 'Cofre de perlas'],
  2: ['Tridente antiguo', 'Pulpo en su columna', 'Ánfora', 'Farol medusa', 'Campana de buceo', 'Casco de buzo'],
  3: ['Casa seta', 'Roble', 'Setas brillantes', 'Farol del sendero', 'Pozo de los deseos', 'Colmena'],
  4: ['Estanque con puente', 'Cerezo', 'Bonsái', 'Linterna de piedra', 'Casa de té', 'Gong'],
  5: ['Hoguera', 'Termitero', 'Cactus', 'Antorcha de trípode', 'Todoterreno de safari', 'Cráneo y lanzas'],
  6: ['Fuente octogonal', 'Jaima', 'Jarrón vidriado', 'Farol dorado', 'Puesto de especias', 'Cobra en su cesta'],
  7: ['Barca varada', 'Sombrilla y toalla', 'Cofre del tesoro', 'Antorcha de playa', 'Bar de playa', 'Tablas de surf'],
  8: ['Volcán en miniatura', 'Columnas de basalto', 'Rocas con brasas', 'Pebetero', 'Forja', 'Espadas recién forjadas'],
  9: ['Iglú', 'Pingüino de hielo', 'Muñeco de nieve', 'Cristal de hielo', 'Moto de nieve', 'Señal del polo'],
  10: ['Geoda gigante', 'Vagoneta de gemas', 'Cristales azules', 'Lámpara de cuarzo', 'Taladro minero', 'Pico y dinamita'],
  11: ['Flor de loto gigante', 'Barca con farol', 'Nenúfar', 'Runa luminosa', 'Cabaña sobre pilotes', 'Caldero'],
  12: ['Espada en la piedra', 'Armadura', 'Barriles', 'Brasero', 'Catapulta', 'Escudo y espadas'],
  13: ['Globo terráqueo', 'Estantería con búho', 'Pila de libros', 'Candelabro', 'Mesa de pociones', 'Bola de cristal'],
  14: ['Maqueta de la ciudad', 'Máquina expendedora', 'Cajas de datos', 'Tubo de neón', 'Moto de neón', 'Dron repartidor'],
  15: ['Pagoda', 'Carpas al viento', 'Sombrilla de papel', 'Farol rojo', 'Puesto de ramen', 'Paragüero'],
  16: ['Templete', 'Estatua alada', 'Copa de flores', 'Farola de nube', 'Globo aerostático', 'Arpa'],
  17: ['', 'Telescopio', '', '', 'Satélite en reparación', 'Meteorito'],
  18: ['', '', '', '', 'Refrigeración líquida', 'Brazo soldador'],
  19: ['Módulo lunar', 'Traje espacial', 'Bandera y rocas', 'Foco lunar', 'Róver', 'Taladro de muestras'],
}
export const items: Record<string, Item> = { ...furniture, ...extraFurniture }
// Distancia en píxeles entre el punto de apoyo y el centro inferior de la imagen.
const anchors: Record<string, [number, number]> = {}
for (const [world, pieces] of Object.entries(art as unknown as Record<string, Record<Role, Drawn>>)) {
  for (const [role, p] of Object.entries(pieces) as [Role, Drawn][]) {
    const key = 'm' + world + '/' + role
    const [w, h, dx, dy] = p.sombra
    const decor = ['hito', 'grande', 'chico', 'luz', 'rincon', 'detalle'].indexOf(role)
    items[key] = {
      label: decor < 0 ? roles[role] : names[world][decor],
      src: p.src,
      w: p.w,
      h: p.h,
      screens: p.screens,
      shadow: { src: p.sombraSrc, w, h, dx: dx - p.dx, dy: dy - p.dy },
    }
    anchors[key] = [p.dx, p.dy]
  }
}
/** Bases con su juego completo de piezas. La estación y la placa añaden algunas a sus muebles originales. */
export const themes = Object.keys(names).map(Number).filter((w) => items['m' + w + '/mesa'])

// Equivalencias con los muebles originales. La primera de cada función se usa al volver a esa sala.
const originals: Record<string, Partial<Record<Role, string[]>>> = {
  claude: {
    mesa: ['console', 'console-captain'],
    'mesa-girada': ['console-turned'],
    silla: ['chair-white', 'chair-blue', 'chair-captain'],
    'silla-girada': ['chair-white-turned', 'chair-blue-turned'],
    hito: ['holo-table'],
    grande: ['bio-tube'],
    chico: ['planter'],
    banco: ['sofa'],
    velador: ['lounge-table'],
  },
  nvidia: {
    mesa: ['console', 'console-captain'],
    'mesa-girada': ['console-turned'],
    silla: ['chair', 'chair-captain'],
    'silla-girada': ['chair-turned'],
    hito: ['cpu'],
    grande: ['capacitor'],
    chico: ['capacitors'],
    banco: ['chip-sofa'],
    velador: ['chip-table'],
  },
}
const offsets: Record<Role, [number, number]> = {
  mesa: [0, 17.8],
  'mesa-girada': [0, 17.8],
  silla: [1.7, 5.2],
  'silla-girada': [-1.7, 5.2],
  hito: [0, 24],
  grande: [0, 5],
  chico: [0, 7],
  luz: [0, 5],
  banco: [-2, 29.6],
  'banco-girado': [2, 29.6],
  velador: [0, 7],
  rincon: [0, 12],
  detalle: [0, 5],
}
const roleOf: Record<string, Role> = { 'extra/lamp': 'luz' }
anchors['extra/lamp'] = offsets.luz
for (const [source, list] of Object.entries(originals))
  for (const [role, keys] of Object.entries(list) as [Role, string[]][])
    for (const name of keys) {
      roleOf[source + '/' + name] = role
      anchors[source + '/' + name] = offsets[role]
    }
// La consola girada de NVIDIA está dibujada un píxel más arriba.
anchors['nvidia/console-turned'] = [0, 16.8]
export function role(key: string): Role | undefined {
  const [group, name] = key.split('/')
  return /^m\d+$/.test(group) ? (name as Role) : roleOf[key]
}
export const anchor = (key: string) => anchors[key] ?? [0, Math.min(18, items[key].h * 0.1)]
/** Mueble equivalente en otra base. Sin equivalencia se conserva el mismo. */
export function themed(key: string, base: number) {
  const kind = role(key)
  if (!kind) return key
  if (base === 17 || base === 18) {
    const source = base === 17 ? 'claude' : 'nvidia'
    if (key.startsWith(source + '/')) return key
    if (items['m' + base + '/' + kind]) return 'm' + base + '/' + kind
    if (kind === 'luz') return 'extra/lamp'
    const name = originals[source][kind === 'banco-girado' ? 'banco' : kind]![0]
    return source + '/' + name
  }
  return 'm' + base + '/' + kind
}
const pairs: [string, string][] = [
  ['mesa', 'mesa-girada'],
  ['silla', 'silla-girada'],
  ['banco', 'banco-girado'],
]
/** Versión girada de una pieza, si está dibujada. El resto se refleja. */
export function turnedKey(key: string) {
  const [group, name] = key.split('/')
  for (const [a, b] of pairs) {
    if (name === a) return items[group + '/' + b] ? group + '/' + b : undefined
    if (name === b) return items[group + '/' + a] ? group + '/' + a : undefined
  }
  const other = name.endsWith('-turned') ? name.slice(0, -7) : name + '-turned'
  return items[group + '/' + other] ? group + '/' + other : undefined
}
export const isTurned = (key: string) => /-(turned|girada|girado)$/.test(key)
