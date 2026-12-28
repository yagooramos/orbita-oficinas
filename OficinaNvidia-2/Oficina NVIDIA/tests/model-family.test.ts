/** What a robot is called and the colour it glows in: its model's. */

import { describe, expect, it } from 'vitest'
import { charOf, colorOf } from '../src/config'
import { FAMILY_NAMES, familyOf, modelName } from '../shared/model-family.mjs'
import { CATALOG } from '../server/nvidia/models.js'

describe('the model of a robot', () => {
  it.each([
    ['z-ai/glm-5.3-flash', 'GLM 5.3 Flash', 'glm'], ['nvidia/nemotron-3-ultra-550b-a55b', 'Nemotron 3 Ultra', 'nemotron'],
    ['quien/sea-9', 'Sea 9', 'other'], ['suelto', 'Suelto', 'other'], ['raro/', 'raro/', 'other'],
  ])('%s is %s, of the family %s', (id, name, family) => {
    expect(modelName(id)).toBe(name)
    expect(familyOf(id)).toBe(family)
  })

  it('every model of the list has a family and a name of its own, every family a colour of its own', () => {
    for (const m of CATALOG) {
      expect(m.family, m.id).not.toBe('other')
      expect(familyOf(m.name), m.name).toBe(m.family)
    }
    expect(new Set(CATALOG.map(m => m.name)).size).toBe(CATALOG.length)
    expect(new Set(FAMILY_NAMES.map(colorOf)).size).toBe(FAMILY_NAMES.length)
  })

  it('the boss looks like the boss, a session like its model, a helper like a smaller one', () => {
    expect(charOf('boss', 'z-ai/glm-5.3')).toBe('captain')
    expect(charOf('assistant', 'z-ai/glm-5.3')).toBe('glm')
    expect(charOf('Explore', 'z-ai/glm-5.3')).toBe('glm-helper')
    expect(charOf('assistant')).toBe('other')
  })
})
