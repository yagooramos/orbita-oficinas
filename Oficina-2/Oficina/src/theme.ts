/** theme.ts — what the office looks like and what its people say. */

import { seasonalUrl } from './season'
import { getVariant, pickIncidentLine, type IncidentLineKind } from './incident'
import { list } from './i18n'

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)] }

/** The sprite of a character looking one way. */
export function getSpritePath(base: string, direction: string): string {
  // Why seasonalUrl: a seasonal copy (…-xmas.webp at Christmas, …-autumn.webp
  // in autumn; src/season.ts) replaces the sprite once that file exists;
  // until then this is the normal sprite
  return seasonalUrl(`/sprites/characters/${base}-${direction}.png`)
}

export function getRoomImage(phase: 'day' | 'night'): string {
  return seasonalUrl(phase === 'night' ? '/rooms/office-night.png' : '/rooms/office-day.png')
}

// What agents say lives in the locale files (chatter.default.* in
// locales/<code>.json), in the office's language. While prod is down, the
// incident's own lines come first.
function variantLine(kind: IncidentLineKind): string | null {
  return getVariant() === 'incident' ? pickIncidentLine(kind) : null
}

export function themedSpawn(): string  { return variantLine('spawn')  ?? pick(list('chatter.default.spawn')) }
export function themedWork(): string   { return variantLine('work')   ?? pick(list('chatter.default.work')) }
export function themedDone(): string   { return variantLine('done')   ?? pick(list('chatter.default.done')) }
export function themedCoffee(): string { return variantLine('coffee') ?? pick(list('chatter.default.coffee')) }
export function themedWater(): string  { return variantLine('water')  ?? pick(list('chatter.default.water')) }
