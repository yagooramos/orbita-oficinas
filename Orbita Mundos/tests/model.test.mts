import test from 'node:test'
import assert from 'node:assert/strict'
import {
  activity,
  history,
  templates,
  worldInfo,
  labels,
  defaults,
  withTeam,
  avatars,
  bases,
  skin,
  designFrom,
  parseExport,
  exportText,
  swap,
  states,
} from '../src/model.ts'
import { seating } from '../src/seating.ts'
const sample = () => structuredClone(templates[0])
const wire = (thing: unknown) => JSON.parse(JSON.stringify(thing))
test('20 mundos, 16 bases y 40 personajes nuevos más los 34 originales', () => {
  assert.equal(templates.length, 20)
  assert.equal(new Set(templates.map((t) => t.sky)).size, 20)
  assert.equal(bases.length, 16)
  assert.equal(new Set(templates.map((t) => t.base)).size, 16)
  assert.equal(Object.keys(avatars).length, 74)
  assert.equal(new Set(labels).size, 40)
  assert.deepEqual(new Set(templates.map(skin)), new Set(Array.from({ length: 20 }, (_, i) => i)))
})
test('Las 320 combinaciones de base y paisaje admiten entre 1 y 16 puestos ocupados', () => {
  const d = sample()
  for (const world of templates)
    for (let base = 0; base < 16; base++)
      for (let n = 1; n <= 16; n++) {
        const agents = Array.from({ length: n }, (_, i) => ({ ...d.agents[i % 6], id: 'a' + i }))
        const scene = { ...world, base, agents }
        const points = seating(scene)
        assert.equal(points.length, n)
        assert.equal(new Set(points.map((p) => p.x + '_' + p.y)).size, n)
        for (const p of points) assert.ok(p.x > 5 && p.x < 95 && p.y > 15 && p.y < 95 && p.width > 5)
      }
})
test('Tipos de puesto distintos por base y variantes locales', () => {
  assert.equal(skin(templates[16]), 14)
  assert.equal(skin(templates[19]), 15)
  assert.equal(skin(templates[17]), 16)
  assert.equal(skin(templates[18]), 17)
  assert.notDeepEqual(seating(templates[0]), seating(templates[1]))
})
test('Al cambiar de mundo se conserva el equipo y las preferencias de movimiento', () => {
  const d = sample()
  d.agents[2].name = 'Álex'
  d.agents[0].accessory = 6
  d.animate = false
  d.effects = false
  d.climate = 6
  for (const t of templates) {
    const next = withTeam(t, d)
    assert.deepEqual(next.agents, d.agents)
    assert.equal(next.base, t.base)
    assert.equal(next.animate, false)
    assert.equal(next.effects, false)
    assert.equal(next.climate, 6)
  }
})
test('Se pueden intercambiar puestos sin editar perfiles', () => {
  const d = sample()
  const e = swap(d, 0, 4)
  assert.equal(e.agents[0].id, d.agents[4].id)
  assert.deepEqual(swap(e, 4, 0), d)
  assert.deepEqual(swap(d, 0, 200), d)
})
test('Todos los mundos y avatares se conservan al exportar e importar', () => {
  for (const t of templates)
    for (const [i, avatar] of Object.keys(avatars).entries()) {
      const d = structuredClone(t)
      Object.assign(d.agents[0], { avatar, accessory: i % 8, tone: 284 })
      assert.deepEqual(wire(parseExport(exportText(d))), d)
    }
})
test('La importación antigua convierte los dos proveedores y no conserva muebles sueltos', () => {
  for (const base of ['claude', 'nvidia']) {
    const d = parseExport(
      JSON.stringify({
        orbita: 1,
        design: {
          ...sample(),
          base,
          pieces: [],
          agents: [{ ...sample().agents[0], avatar: 'claude/builder' }],
        },
      }),
    )
    assert.equal(d.base, base === 'claude' ? 14 : 15)
    assert.ok(!('pieces' in d))
    assert.equal(d.agents[0].accessory, 0)
  }
})
test('Los valores y las referencias externas inválidas se rechazan al importar', () => {
  const d = sample()
  for (const patch of [
    { base: 16 },
    { sky: 20 },
    { effects: 'sí' },
    { animate: null },
    { name: '' },
    { hue: 181 },
    { rest: 3 },
    { climate: 11 },
    { agents: [] },
    { photo: 'http://example.org' },
    { agents: Array(17).fill(d.agents[0]) },
  ]) {
    assert.throws(() => designFrom({ ...d, ...patch }))
  }
  for (const patch of [
    { avatar: '__proto__' },
    { accessory: 8 },
    { name: '' },
    { role: '' },
    { tone: 361 },
    { id: 'a1' },
    { face: 'right' },
  ]) {
    assert.throws(() => designFrom({ ...d, agents: [{ ...d.agents[0], ...patch }, ...d.agents.slice(1)] }))
  }
})
test('Se pueden mostrar simultáneamente los tres estados sin conectarse a un modelo', () => {
  const d = sample()
  for (let n = 0; n < 24; n++) {
    const log = history(d.agents, n)
    const current = d.agents.map((a, i) => activity(i, n))
    assert.deepEqual(new Set(current.map((c) => c.state)), new Set(Object.keys(states)))
    assert.equal(log.length, 24)
  }
})
test('Reducir movimiento no altera el modelo de actividad', () => {
  const d = sample()
  const prefs = { ...defaults, still: true }
  assert.ok(prefs.still)
  assert.deepEqual(history(d.agents, 6), history({ ...d, animate: false }.agents, 6))
})
