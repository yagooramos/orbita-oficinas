import test from 'node:test'
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { layouts, rooms } from '../src/art.ts'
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
  skies,
  states,
  templates,
  withTeam,
  type Design,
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
  assert.equal(after.x, seated.x + 1)
  assert.equal(atDesk(after).desk, undefined)
})
const wire = (value: unknown) => JSON.parse(JSON.stringify(value))
const roundTrip = (d: Design) => parseExport(exportText(d))

test('Las plantillas conservan las dos oficinas y ofrecen una combinación de ambas', () => {
  for (const [base, pieces] of Object.entries(layouts)) {
    assert.ok(templates.some((t) => t.base === base && isDeepStrictEqual(t.pieces, pieces)))
  }
  assert.ok(
    templates.some((t) =>
      ['claude/', 'nvidia/'].every((prefix) => t.pieces.some((p) => p.key.startsWith(prefix))),
    ),
  )
  assert.equal(new Set(templates.map((t) => t.name)).size, templates.length)
  for (const t of templates) {
    assert.ok(rooms[t.base] && skies[t.sky])
    assert.ok(t.pieces.length && t.agents.length)
    for (const p of t.pieces) assert.ok(items[p.key]?.src, p.key)
    for (const a of t.agents) {
      assert.ok(avatars[a.avatar]?.left && avatars[a.avatar]?.right, a.avatar)
      if (a.desk)
        assert.ok(
          t.pieces.find((p) => p.id === a.desk && items[p.key].screens),
          a.name,
        )
    }
    assert.deepEqual(wire(roundTrip(t)), wire(t), t.name)
  }
})

test('La exportación versionada conserva foto, ajustes, equipo y mobiliario personalizado', () => {
  const design = move(sample(), 'desk-1', 1.5, -2)
  Object.assign(design, {
    name: 'Órbita de pruebas',
    night: true,
    sky: 'aurora',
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
  })
  const file = JSON.parse(exportText(design))
  assert.equal(file.orbita, 1)
  assert.deepEqual(file.design, wire(design))
  assert.deepEqual(wire(roundTrip(design)), file.design)
})

test('La importación rechaza JSON corrupto, versiones desconocidas y diseños incompletos', () => {
  for (const raw of ['{', 'null', '{}', '{"orbita":1}', JSON.stringify({ orbita: 2, design: sample() })]) {
    assert.throws(() => parseExport(raw))
  }
  const d = sample()
  for (const patch of [
    { name: '  ' },
    { name: 'X'.repeat(37) },
    { base: 'externo' },
    { sky: 'constructor' },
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
  d.agents[0].desk = 'plant-1'
  const clean = roundTrip(d)
  assert.equal(clean.agents[0].desk, undefined)
  assert.deepEqual(move(clean, 'plant-1', 3, 5).agents, clean.agents)
})

test('Cambiar la plantilla recupera los puestos sin borrar perfiles propios', () => {
  const t = templates[1]
  const original = t.agents[0]
  const renamed = { ...original, name: 'Azul', x: 50, role: 'Ilustración', tone: 120 }
  const added = { ...renamed, id: 'personal', name: 'Rojo' }
  const result = withTeam(t, [renamed, added])
  assert.deepEqual(result.agents, [
    { ...renamed, x: original.x },
    { ...added, desk: undefined },
  ])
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
      const expected = group.includes(p.id) ? { ...p, x: p.x + 2, y: p.y - 1, z: p.z - 1 } : p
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
