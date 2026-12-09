import { describe, expect, test } from 'vitest'
import { formatDuration, signed, timeAgo } from '../../client/src/format.ts'

const now = new Date('2026-12-08T12:00:00.000Z')
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

describe('timeAgo', () => {
  test('à l’instant, minutes, heures, jours', () => {
    expect(timeAgo(ago(20_000), now)).toBe('à l’instant')
    expect(timeAgo(ago(60_000), now)).toBe('il y a 1 min')
    expect(timeAgo(ago(59 * 60_000), now)).toBe('il y a 59 min')
    expect(timeAgo(ago(60 * 60_000), now)).toBe('il y a 1 h')
    expect(timeAgo(ago(23 * 3_600_000 + 59 * 60_000), now)).toBe('il y a 23 h')
    expect(timeAgo(ago(24 * 3_600_000), now)).toBe('il y a 1 j')
    expect(timeAgo(ago(10 * 24 * 3_600_000), now)).toBe('il y a 10 j')
  })

  test('une date dans le futur (horloges décalées) reste « à l’instant »', () => {
    expect(timeAgo(ago(-5 * 60_000), now)).toBe('à l’instant')
  })

  test('une date illisible ne plante pas', () => {
    expect(timeAgo('pas une date', now)).toBe('date inconnue')
    expect(timeAgo('', now)).toBe('date inconnue')
  })
})

describe('formatDuration', () => {
  test('minutes, arrondies à la minute supérieure, jamais moins d’une minute', () => {
    expect(formatDuration(0)).toBe('1 min')
    expect(formatDuration(1)).toBe('1 min')
    expect(formatDuration(6 * 60_000)).toBe('6 min')
    expect(formatDuration(6 * 60_000 + 1)).toBe('7 min')
    expect(formatDuration(59 * 60_000)).toBe('59 min')
  })

  test('heures et minutes sur deux chiffres', () => {
    expect(formatDuration(60 * 60_000)).toBe('1 h 00')
    expect(formatDuration(65 * 60_000)).toBe('1 h 05')
    expect(formatDuration(8 * 3_600_000)).toBe('8 h 00')
  })
})

describe('signed', () => {
  test('signe plus, vrai signe moins, zéro sans signe', () => {
    expect(signed(25)).toBe('+25')
    expect(signed(-10)).toBe('−10')
    expect(signed(0)).toBe('0')
  })
})
