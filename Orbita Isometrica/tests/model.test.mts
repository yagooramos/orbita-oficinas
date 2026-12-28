import test from 'node:test'
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { existsSync, readFileSync } from 'node:fs'
import { layouts } from '../src/art.ts'
import { role, themed, themes, turnedKey } from '../src/themes.ts'
import { rooms, scene, friend } from '../src/pixel-assets.ts'
import {
  activity,
  atDesk,
  openDesks,
  avatars,
  designFrom,
  exportText,
  floor,
  history,
  items,
  limit,
  maxAgents,
  move,
  parseExport,
  bases,
  worldInfo,
  labels,
  accessories,
  addAgent,
  changeBase,
  isOriginalLayout,
  natives,
  nativeLook,
  changeSky,
  dressForWorld,
  welcomeNatives,
  refresh,
  footing,
  rotate,
  states,
  templates,
  withTeam,
  type Design,
  type Agent,
  type Point,
} from '../src/model.ts'

const sample = () => structuredClone(templates[0])

test('Un perfil puede vincularse a una mesa libre y seguirla al mover el puesto', () => {
  const design = sample()
  const person = design.agents.at(-1)!
  const free = openDesks(design)
  assert.ok(free.length > 0 && free.every((p) => items[p.key].screens))
  const table = free[0]
  const seated = atDesk(person, table)
  design.agents[design.agents.length - 1] = seated
  assert.ok(!openDesks(design).includes(table))
  assert.ok(openDesks(design, person.id).includes(table))
  const after = move(design, table.id, 1, 1).agents.at(-1)!
  assert.ok(Math.abs(after.x - seated.x - 1) < 0.011)
  assert.equal(atDesk(after).desk, undefined)
})
const wire = (value: unknown) => JSON.parse(JSON.stringify(value))
const roundTrip = (d: Design) => parseExport(exportText(d))

test('Hay 20 mundos con su sala, su paisaje y su distribución, y 74 personajes', () => {
  assert.equal(templates.length, 20)
  assert.equal(bases.length, 20)
  assert.equal(rooms.length, 20)
  assert.equal(scene.length, 20)
  assert.equal(new Set(templates.map((t) => t.name)).size, 20)
  assert.equal(new Set(labels).size, 40)
  assert.equal(friend.length, 40)
  assert.equal(Object.keys(avatars).length, 74)
  for (const [i, t] of templates.entries()) {
    assert.equal(t.base, i)
    assert.equal(t.sky, i)
    assert.equal(t.name, worldInfo[i][0])
    assert.equal(t.agents.length, 6)
    for (const a of t.agents.slice(0, 5))
      assert.ok(t.pieces.some((p) => p.id === a.desk && items[p.key].screens), t.name + ' ' + a.name)
    assert.equal(t.agents[5].desk, undefined)
    assert.deepEqual(wire(roundTrip(t)), wire(t), t.name)
  }
  assert.ok(isDeepStrictEqual(templates[18].pieces, layouts.nvidia))
  // La estación combina muebles de las dos oficinas originales.
  for (const prefix of ['claude/', 'nvidia/', 'extra/'])
    assert.ok(templates[17].pieces.some((p) => p.key.startsWith(prefix)))
})

test('Todos los dibujos del catálogo existen en el proyecto', () => {
  const heads = JSON.parse(readFileSync('src/cabezas.json', 'utf8'))
  const files = [...scene, ...friend, ...rooms.flatMap((r) => [r.day, r.night])]
  for (const item of Object.values(items)) files.push(item.src, ...(item.shadow ? [item.shadow.src] : []))
  for (const [key, avatar] of Object.entries(avatars)) {
    if (avatar.sprite == null) files.push(avatar.left!, avatar.right!)
    assert.ok(heads[key], key)
  }
  for (const file of files) assert.ok(existsSync('public/' + file.slice(2)), file)
})

test('La exportación versionada conserva foto, ajustes, equipo y mobiliario personalizado', () => {
  const design = move(sample(), 'desk-1', 1.5, -2)
  Object.assign(design, {
    name: 'Órbita de pruebas',
    night: true,
    sky: 9,
    base: 4,
    climate: 3,
    effects: false,
    rest: 2,
    hue: -174,
    photo:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  })
  Object.assign(design.agents[0], {
    name: 'Álex',
    role: 'Traducción',
    tone: 240,
    provider: 'nvidia',
    avatar: 'claude/designer',
    accessory: accessories.length - 1,
  })
  const file = JSON.parse(exportText(design))
  assert.equal(file.orbita, 3)
  assert.deepEqual(file.design, wire(design))
  assert.deepEqual(wire(roundTrip(design)), file.design)
})

test('La importación rechaza JSON corrupto, versiones desconocidas y diseños incompletos', () => {
  for (const raw of ['{', 'null', '{}', '{"orbita":1}', '{"orbita":2}', JSON.stringify({ orbita: 4, design: sample() })]) {
    assert.throws(() => parseExport(raw))
  }
  const d = sample()
  for (const patch of [
    { name: '  ' },
    { name: 'X'.repeat(37) },
    { base: 'claude' },
    { base: 20 },
    { sky: -1 },
    { sky: 2.5 },
    { effects: 'sí' },
    { animate: null },
    { rest: 3 },
    { climate: 11 },
    { hue: 181 },
    { night: 'false' },
    { agents: [] },
    { pieces: null },
    { photo: 'https://example.com/fondo.jpg' },
    { photo: 'data:image/svg+xml;base64,QQ==' },
    { photo: 'data:image/webp;base64,' + 'A'.repeat(1_100_000) },
  ])
    assert.throws(() => designFrom({ ...d, ...patch }), Object.keys(patch)[0])
})

test('Solo se aceptan recursos locales del catálogo, valores válidos e identificadores únicos', () => {
  const d = sample()
  for (const patch of [
    { id: d.pieces[0].id },
    { id: d.agents[1].id },
    { id: '../ruta' },
    { name: 'X'.repeat(23) },
    { role: '' },
    { avatar: '__proto__' },
    { provider: 'ajeno' },
    { face: 'rear-left' },
    { tone: 361 },
    { accessory: accessories.length },
    { x: Infinity },
    { y: -1 },
    { z: NaN },
  ]) {
    const agents = [{ ...d.agents[0], ...patch }, ...d.agents.slice(1)]
    assert.throws(() => designFrom({ ...d, agents }), JSON.stringify(patch))
  }
  for (const patch of [
    { key: 'toString' },
    { key: 'https://example.com/a.png' },
    { id: d.pieces[1].id },
    { x: 101 },
    { flip: 'sí' },
  ]) {
    const pieces = [{ ...d.pieces[0], ...patch }, ...d.pieces.slice(1)]
    assert.throws(() => designFrom({ ...d, pieces }), JSON.stringify(patch))
  }
})

test('Se puede guardar y recuperar exactamente el máximo de piezas y agentes', () => {
  const d = sample()
  d.pieces = Array.from({ length: limit }, (_, i) => ({ ...d.pieces[0], id: 'm-' + i }))
  d.agents = Array.from({ length: maxAgents }, (_, i) => ({ ...d.agents[0], id: 'a-' + i, desk: undefined }))
  assert.deepEqual(wire(roundTrip(d)), wire(d))
  assert.throws(() => roundTrip({ ...d, pieces: [...d.pieces, { ...d.pieces[0], id: 'otro' }] }))
  assert.throws(() => roundTrip({ ...d, agents: [...d.agents, { ...d.agents[0], id: 'otro' }] }))
})

test('La importación elimina campos desconocidos y referencias a muebles ausentes', () => {
  const d = sample()
  d.agents[0].desk = 'mesa-ausente'
  Object.assign(d.agents[0], { extra: 'descartar' })
  const cleaned = designFrom({ ...d, name: '  Estación  ', extra: true })
  assert.equal(cleaned.name, 'Estación')
  assert.equal(cleaned.agents[0].desk, undefined)
  assert.ok(!Object.hasOwn(cleaned, 'extra') && !Object.hasOwn(cleaned.agents[0], 'extra'))
})

test('Un agente no puede quedar vinculado a una planta como si fuera una mesa', () => {
  const d = sample()
  d.agents[0].desk = 'landmark'
  const clean = roundTrip(d)
  assert.equal(clean.agents[0].desk, undefined)
  assert.deepEqual(move(clean, 'landmark', 3, 5).agents, clean.agents)
})

test('Al cambiar de mundo se conserva el equipo y las preferencias de movimiento', () => {
  const d = sample()
  Object.assign(d, { animate: false, effects: false, climate: 6, rest: 1 })
  Object.assign(d.agents[2], { name: 'Álex', accessory: 6 })
  d.agents.push({ ...d.agents[0], id: 'personal', name: 'Rojo', desk: undefined })
  const profile = ({ id, name, role, tone, provider }: Agent) => ({ id, name, role, tone, provider })
  for (const t of templates) {
    const next = withTeam(t, d)
    // El séptimo perfil no es un habitante de la jungla en ese puesto, así que se conserva entero.
    assert.equal(next.agents[6].avatar, d.agents[6].avatar)
    assert.deepEqual(next.agents.map(profile), d.agents.map(profile))
    assert.equal(next.base, t.base)
    assert.deepEqual([next.animate, next.effects, next.climate, next.rest], [false, false, 6, 1])
    assert.ok(next.agents[6].desk)
  }
})

test('Cada mundo tiene diez habitantes distintos y sus plantillas los usan', () => {
  assert.equal(natives.length, 20)
  for (const [i, list] of natives.entries()) {
    assert.equal(new Set(list.map(([sprite]) => sprite)).size, 10, labels[i])
    for (const [sprite, accessory] of list) {
      assert.ok(avatars['animal/' + sprite])
      assert.ok(accessories[accessory])
    }
    assert.deepEqual(
      templates[i].agents.map((a) => [a.avatar, a.accessory]),
      list.slice(0, 6).map(([sprite, accessory]) => ['animal/' + sprite, accessory]),
    )
  }
  assert.equal(new Set(natives.map((list) => JSON.stringify(list.slice(0, 6)))).size, 20)
})

test('Al viajar cambian los habitantes y se conservan los personajes elegidos a mano', () => {
  const d = structuredClone(templates[0])
  Object.assign(d.agents[1], { avatar: 'claude/builder', accessory: 0, name: 'Mía' })
  Object.assign(d.agents[2], { accessory: 1 })
  for (const t of templates.slice(1)) {
    for (const next of [withTeam(t, d), changeSky(d, t.sky)]) {
      assert.deepEqual(next.agents.map((a) => a.name), d.agents.map((a) => a.name))
      assert.deepEqual([next.agents[1].avatar, next.agents[1].accessory], ['claude/builder', 0])
      assert.deepEqual([next.agents[2].avatar, next.agents[2].accessory], [d.agents[2].avatar, 1])
      for (const i of [0, 3, 4, 5])
        assert.deepEqual(nativeLook(t.sky, i), { avatar: next.agents[i].avatar, accessory: next.agents[i].accessory })
    }
    // Cambiar solo la base no cambia al equipo: sigue en el mismo paisaje.
    assert.deepEqual(changeBase(d, t.base).agents.map((a) => a.avatar), d.agents.map((a) => a.avatar))
    assert.deepEqual(wire(roundTrip(changeSky(d, t.sky))), wire(changeSky(d, t.sky)))
  }
  const back = changeSky(changeSky(d, 9), 0)
  assert.deepEqual(back.agents, d.agents)
})

test('Adaptar el equipo viste a todos sin tocar nombres, tareas ni puestos', () => {
  const d = structuredClone(templates[19])
  d.agents.forEach((a) => Object.assign(a, { avatar: 'extra/cat', accessory: 6, tone: 40 }))
  const next = dressForWorld(d)
  for (const [i, a] of next.agents.entries()) {
    assert.deepEqual({ ...a, avatar: '', accessory: 0, tone: 0 }, { ...d.agents[i], avatar: '', accessory: 0, tone: 0 })
    assert.equal(a.avatar, 'animal/' + natives[19][i][0])
  }
  // Las salas guardadas con el equipo antiguo reciben a los habitantes de su paisaje.
  const old = structuredClone(templates[5])
  ;[[6, 3], [3, 0], [20, 0], [30, 0], [16, 0], [0, 0]].forEach(([sprite, accessory], i) =>
    Object.assign(old.agents[i], { avatar: 'animal/' + sprite, accessory }),
  )
  assert.deepEqual(welcomeNatives(old), templates[5])
})

test('Cada paisaje tiene terreno y su orilla queda dentro del lienzo', () => {
  const lands = JSON.parse(readFileSync('src/parajes.json', 'utf8'))
  assert.equal(Object.keys(lands).length, 20)
  for (const { src, orilla, caja } of Object.values(lands) as any[]) {
    for (const file of [src, orilla]) if (file) assert.ok(existsSync('public/' + file.slice(2)), file)
    if (orilla) assert.ok(caja[0] >= -330 && caja[1] >= -120 && caja[0] + caja[2] <= 1290 && caja[1] + caja[3] <= 880)
  }
})

test('Las 20 bases admiten 16 agentes sin repetir puesto ni superponer mesas', () => {
  for (const t of templates) {
    let d: Design = t
    while (d.agents.length < maxAgents)
      d = addAgent(d, { ...t.agents[0], id: 'x' + d.agents.length, desk: undefined })
    const desks = d.agents.map((a) => a.desk).filter(Boolean)
    if (themes.includes(t.base)) assert.equal(desks.length, 15, t.name)
    else assert.ok(desks.length >= 12, t.name)
    assert.equal(new Set(desks).size, desks.length)
    assert.equal(new Set(d.agents.map((a) => a.x + ' ' + a.y)).size, maxAgents)
    assert.equal(new Set(d.pieces.map((p) => p.id)).size, d.pieces.length)
    const tables = d.pieces.filter((p) => themes.includes(t.base) && items[p.key].screens).map(footing)
    for (const [i, [a, b]] of tables.entries())
      for (const [x, y] of tables.slice(i + 1)) assert.ok(Math.hypot(a - x, b - y) > 2.9, t.name)
    for (const a of d.agents) assertOnFloor(a)
    assert.ok(isOriginalLayout(d), t.name)
    assert.deepEqual(wire(roundTrip(d)), wire(d))
  }
})

test('Cambiar la base de una sala sin retocar carga su distribución', () => {
  for (const t of templates) {
    const d = changeBase({ ...sample(), name: 'Propia', sky: 3, night: true }, t.base)
    assert.deepEqual(d.pieces, t.pieces)
    assert.deepEqual([d.name, d.sky, d.night, d.base], ['Propia', 3, true, t.base])
  }
})

test('En una sala propia los muebles cambian de estilo sin moverse de su sitio', () => {
  const d = move(sample(), 'landmark', 4, 3)
  assert.ok(!isOriginalLayout(d))
  for (const t of templates) {
    const next = changeBase(d, t.base)
    assert.deepEqual(next.pieces.map((p) => p.id), d.pieces.map((p) => p.id))
    for (const [i, p] of next.pieces.entries()) {
      assert.equal(p.key, themed(d.pieces[i].key, t.base))
      const [a, b] = footing(p),
        [x, y] = footing(d.pieces[i])
      assert.ok(Math.hypot(a - x, b - y) < 0.02, t.name + ' ' + p.key)
    }
    assert.deepEqual(next.agents, d.agents)
    assert.deepEqual(wire(roundTrip(next)), wire(next))
    // Volver a la base inicial recupera los mismos muebles.
    const back = changeBase(next, 0)
    assert.deepEqual(back.pieces.map((p) => p.key), d.pieces.map((p) => p.key))
  }
})

test('Girar un puesto lleva la silla y al agente al otro lado y dos giros lo recuperan', () => {
  for (const t of templates)
    for (const agent of t.agents.filter((a) => a.desk)) {
      const turned = rotate(t, agent.desk!)
      const now = turned.agents.find((a) => a.id === agent.id)!
      assert.notEqual(now.face, agent.face)
      assert.equal(now.desk, agent.desk)
      const back = rotate(turned, agent.desk!)
      for (const list of ['pieces', 'agents'] as const)
        for (const [i, p] of back[list].entries()) {
          const before = t[list][i]
          assert.ok(Math.hypot(p.x - before.x, p.y - before.y) < 0.06, t.name + ' ' + p.id)
        }
      assert.deepEqual(back.pieces.map((p) => [p.key, !!p.flip]), t.pieces.map((p) => [p.key, !!p.flip]))
    }
})

test('Cualquier mueble se puede girar, con su dibujo propio o con un reflejo', () => {
  for (const key of Object.keys(items)) {
    const d = { ...sample(), pieces: [{ id: 'p', key, x: 50, y: 60, z: 30 }], agents: sample().agents.map((a) => ({ ...a, desk: undefined })) }
    const one = rotate(d, 'p').pieces[0]
    if (turnedKey(key)) assert.equal(one.key, turnedKey(key))
    else assert.equal(one.flip, true)
    const two = rotate(rotate(d, 'p'), 'p').pieces[0]
    assert.equal(two.key, key)
    assert.ok(!two.flip && Math.hypot(two.x - 50, two.y - 60) < 0.06, key)
  }
  const d = sample()
  assert.notEqual(rotate(d, 'a5').agents[5].face, d.agents[5].face)
  assert.deepEqual(rotate(d, 'ausente'), d)
})

test('Los archivos de las versiones anteriores se importan', () => {
  const person = { ...sample().agents[0], avatar: 'claude/builder', x: 40, y: 50, z: 20, desk: 'desk-1' }
  const { accessory, ...before } = person
  for (const base of ['claude', 'nvidia'] as const) {
    const d = parseExport(
      JSON.stringify({
        orbita: 1,
        design: { name: 'Antigua', base, sky: 'aurora', night: true, hue: 20, pieces: layouts[base], agents: [before] },
      }),
    )
    assert.deepEqual([d.name, d.base, d.night, d.hue], ['Antigua', base === 'claude' ? 17 : 18, true, 20])
    assert.deepEqual(d.pieces, layouts[base])
    assert.deepEqual(wire(d.agents[0]), { ...before, accessory: 0 })
  }
  // Índices de base de Órbita Mundos: 0-10 iguales, 11-15 desplazados y cuatro variantes por paisaje.
  const flat = { ...sample(), pieces: undefined, name: 'Mundos', hue: 15, animate: false }
  const team = sample().agents.map(({ x, y, z, desk, ...a }) => ({ ...a, tone: 90 }))
  for (const [base, sky, expected] of [
    [0, 5, 0], [10, 0, 10], [2, 2, 2], [2, 11, 11], [4, 4, 4], [4, 15, 15], [11, 12, 12],
    [11, 16, 16], [12, 13, 13], [13, 14, 14], [13, 19, 19], [14, 17, 17], [15, 18, 18],
  ]) {
    const d = parseExport(JSON.stringify({ orbita: 2, design: { ...flat, base, sky, agents: team } }))
    assert.deepEqual([d.base, d.sky, d.name, d.hue, d.animate], [expected, sky, 'Mundos', 15, false])
    assert.deepEqual(d.pieces, templates[expected].pieces)
    assert.ok(d.agents.every((a) => a.tone === 90))
    assert.deepEqual(d.agents.map((a) => a.desk), templates[expected].agents.map((a) => a.desk))
  }
  assert.throws(() => parseExport(JSON.stringify({ orbita: 2, design: { ...flat, base: 16, sky: 1, agents: team } })))
})

test('Cada base dispone de las mismas trece piezas', () => {
  for (const base of themes) {
    const own = Object.keys(items).filter((key) => key.startsWith('m' + base + '/'))
    assert.equal(own.length, 13)
    assert.ok(own.every((key) => role(key) && items[key].shadow && items[key].label))
  }
})

test('Al arrastrar la mesa o la silla se mueve todo el puesto sin alterar a los demás', () => {
  const d = sample()
  const before = structuredClone(d)
  const seated = d.agents.find((a) => a.desk === 'desk-1')!
  const group = ['desk-1', 'chair-1', seated.id]
  for (const target of ['desk-1', 'chair-1']) {
    const result = move(d, target, 2, -1)
    for (const p of [...d.pieces, ...d.agents]) {
      const after = [...result.pieces, ...result.agents].find((q) => q.id === p.id)
      const expected = group.includes(p.id) ? { ...p, x: +(p.x + 2).toFixed(2), y: +(p.y - 1).toFixed(2), z: p.z - 1 } : p
      assert.deepEqual(after, expected, p.id)
    }
  }
  assert.deepEqual(d, before)
  assert.deepEqual(move(d, 'ausente', 1, 1), d)
})

function assertOnFloor(p: Pick<Point, 'x' | 'y'>) {
  const u = (p.x - 43.77) / 2.0771
  const v = (p.y - 23.09) / 1.5578
  // El redondeo a dos decimales permite un margen inferior a una centésima.
  assert.ok((v + u) / 2 >= 1.09 && (v + u) / 2 <= 25.11, JSON.stringify(p))
  assert.ok((v - u) / 2 >= 1.24 && (v - u) / 2 <= 19.51, JSON.stringify(p))
}

test('El suelo conserva los puntos interiores y limita los cuatro bordes diagonales', () => {
  assert.deepEqual(floor(47, 55), { x: 47, y: 55 })
  for (const x of [-500, 0, 50, 100, 500]) {
    for (const y of [-500, 0, 50, 100, 500]) assertOnFloor(floor(x, y))
  }
})

test('En las esquinas del suelo se conserva la posición relativa de la silla, la mesa y el agente', () => {
  const d = sample()
  for (const agent of d.agents.filter((a) => a.desk)) {
    const desk = d.pieces.find((p) => p.id === agent.desk)!
    const chair = d.pieces.find((p) => p.id === desk.id.replace('desk-', 'chair-'))!
    for (const target of [desk, chair]) {
      for (const [dx, dy] of [
        [-500, 0],
        [500, 0],
        [0, -500],
        [0, 500],
      ]) {
        const result = move(d, target.id, dx, dy)
        const points = [...result.pieces, ...result.agents]
        const moved = points.find((p) => p.id === desk.id)!
        assertOnFloor(moved)
        assert.ok(Math.hypot(moved.x - desk.x, moved.y - desk.y) > 1)
        for (const p of [chair, agent]) {
          const other = points.find((q) => q.id === p.id)!
          assertOnFloor(other)
          for (const axis of ['x', 'y', 'z'] as const) {
            assert.ok(Math.abs(p[axis] - desk[axis] - (other[axis] - moved[axis])) < 0.01, axis)
          }
        }
      }
    }
  }
})

test('Arrastrar al agente lo separa de la mesa y lo mantiene en el suelo', () => {
  const d = sample()
  const agent = d.agents.find((a) => a.desk)!
  for (const [dx, dy] of [
    [-500, 0],
    [500, 0],
    [0, -500],
    [0, 500],
  ]) {
    const result = move(d, agent.id, dx, dy)
    const moved = result.agents.find((a) => a.id === agent.id)!
    assert.equal(moved.desk, undefined)
    assertOnFloor(moved)
    assert.deepEqual(result.pieces, d.pieces)
    assert.deepEqual(wire(roundTrip(result)), wire(result))
  }
})

test('La demo distingue trabajo, pausas y esperas y reconstruye su historial', () => {
  const { agents } = sample()
  for (const step of [-9, 0, 1, 8, 24]) {
    const current = agents.map((_, i) => activity(i, step))
    assert.deepEqual(new Set(current.map((a) => a.state)), new Set(Object.keys(states)))
    assert.ok(current.every((a) => a.task.trim().length))
    for (const team of [agents, agents.slice(0, 1)]) {
      const log = history(team, step)
      assert.ok(log.length)
      log.forEach((row, i) => {
        const index = team.findIndex((a) => a.id === row.agent.id)
        assert.ok(index >= 0 && row.label.trim().length > 0)
        assert.equal(row.age, i * 30)
        assert.equal(row.state, activity(index, step - i).state)
      })
    }
  }
})

test('Al avanzar la demo cambia la actividad y el historial conserva los sucesos anteriores', () => {
  const { agents } = sample()
  const previous = history(agents, 0)
  const next = history(agents, 1)
  assert.deepEqual(
    next.slice(1),
    previous.slice(0, -1).map((row) => ({ ...row, age: row.age + 30 })),
  )
  const changes = Array.from({ length: 10 }, (_, step) => activity(0, step))
  assert.ok(new Set(changes.map((a) => a.task)).size > 1)
  assert.ok(new Set(changes.map((a) => a.state)).size > 1)
})

test('La demo alterna los estados de todos los perfiles sin desequilibrar el equipo inicial', () => {
  const { agents } = sample()
  assert.deepEqual(
    agents.map((_, i) => activity(i, 0).state),
    ['working', 'working', 'working', 'working', 'waiting', 'idle'],
  )
  for (let step = -24; step <= 24; step++) {
    const row = agents.map((_, i) => activity(i, step).state)
    assert.equal(row.filter((s) => s === 'working').length, 4)
    assert.equal(row.filter((s) => s === 'waiting').length, 1)
    assert.equal(row.filter((s) => s === 'idle').length, 1)
  }
  for (let i = 0; i < maxAgents; i++) {
    const observed = Array.from({ length: 24 }, (_, step) => activity(i, step).state)
    assert.deepEqual(new Set(observed), new Set(Object.keys(states)), 'Agente ' + i)
  }
})

test('El historial reparte la actividad entre todos los perfiles y respeta los cambios de rol', () => {
  const { agents } = sample()
  const team = Array.from({ length: maxAgents }, (_, i) => ({
    ...agents[i % agents.length],
    role: 'Jardinería',
    id: 'flor-' + i,
  }))
  const rows = history(team, 0)
  assert.deepEqual(new Set(rows.map((r) => r.agent.id)), new Set(team.map((a) => a.id)))
  for (const row of rows) assert.doesNotMatch(row.label, /interfaz|datos|diseño|pruebas/i)
  assert.deepEqual(history([], 0), [])
})

test('Cada sala tiene su propia distribución y sus muebles no chocan', () => {
  const plan = (d: Design) =>
    d.pieces.filter((p) => items[p.key].screens || p.id === 'landmark').map((p) => footing(p).map(Math.round).join())
  const own = templates.filter((t) => themes.includes(t.base))
  assert.equal(own.length, 18)
  for (const [i, a] of own.entries()) {
    for (const b of own.slice(i + 1)) {
      const shared = plan(a).filter((spot) => plan(b).includes(spot))
      assert.ok(shared.length <= 3, a.name + ' y ' + b.name + ' comparten ' + shared.length + ' sitios')
    }
    // Las piezas exclusivas de la sala están colocadas, no solo en el catálogo.
    for (const id of ['landmark', 'corner-1', 'tall-1', 'detail-1', 'bench']) assert.ok(a.pieces.some((p) => p.id === id), id)
    const big = a.pieces.filter((p) => /^(desk|landmark|corner|tall)/.test(p.id)).map(footing)
    for (const [n, [x, y]] of big.entries())
      for (const [u, v] of big.slice(n + 1)) assert.ok(Math.hypot(x - u, y - v) > 2.2, a.name)
  }
})

test('Una sala guardada sin retocar estrena distribución y una propia se conserva', () => {
  const file = JSON.parse(readFileSync('tests/sala-anterior.json', 'utf8'))
  const old = designFrom(file)
  assert.ok(!isOriginalLayout(old))
  const next = refresh(old)
  assert.ok(isOriginalLayout(next))
  assert.deepEqual(next.agents.map(({ id, name, avatar }) => [id, name, avatar]), old.agents.map(({ id, name, avatar }) => [id, name, avatar]))
  assert.deepEqual([next.name, next.sky, next.night], [old.name, old.sky, old.night])
  assert.deepEqual(refresh(next), next)
  const mine = move(old, 'landmark', 4, 3)
  assert.deepEqual(refresh(mine), mine)
})
