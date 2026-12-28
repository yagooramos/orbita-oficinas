/**
 * src/theme.ts — the look of the office, and that nothing of The Office (the
 * TV show, whose names and faces are not ours to hand on) is left in what is
 * published.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const NAMES = /dunder|mifflin|scranton|schrute|dwight|michael[ -]?scott|halpert|beesly|bernard|angela|kapoor|malone|bratton|philbin|flenderson|dundie|the-office|-dm[-.']|sprites\/office/i
const TEXT = /\.(tsx?|m?js|css|json|html|md|sh|py)$/

describe('nothing of the TV show', () => {
  it.each(['src', 'shared', 'locales', 'public', 'server', 'scripts', 'electron', 'docs/images'])('in %s', dir => {
    const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => `${e.parentPath}/${e.name}`)
    expect(files.filter(f => NAMES.test(f))).toEqual([])
    expect(files.filter(f => TEXT.test(f) && NAMES.test(readFileSync(f, 'utf8')))).toEqual([])
  })
})

describe('the look of the office', () => {
  beforeEach(() => { vi.resetModules() })
  afterEach(() => { vi.unstubAllGlobals() })

  it('who had the other theme saved gets the normal one', async () => {
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'agent-office-theme' ? 'office' : null), setItem() {}, removeItem() {} })
    const theme = await import('../src/theme')
    expect(theme.getSpritePath('dev-1', 'front-left')).toMatch(/^\/sprites\/characters\/dev-1-front-left/)
    expect(theme.getRoomImage('day')).toMatch(/^\/rooms\/office-day/)
  })
})
