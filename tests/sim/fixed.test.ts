import { describe, expect, test } from 'vitest'
import { isqrt } from '@burgle-burg/sim'

describe('isqrt', () => {
  test('carrés parfaits', () => {
    for (const n of [0, 1, 4, 9, 144, 10_000, 1_000_000]) expect(isqrt(n * n)).toBe(n)
  })

  test('arrondi vers le bas', () => {
    expect(isqrt(2)).toBe(1)
    expect(isqrt(8)).toBe(2)
    expect(isqrt(32258)).toBe(179)
  })

  test('encadre la racine pour de nombreuses valeurs', () => {
    for (let n = 0; n < 5000; n++) {
      const r = isqrt(n)
      expect(r * r).toBeLessThanOrEqual(n)
      expect((r + 1) * (r + 1)).toBeGreaterThan(n)
    }
  })

  test('refuse les valeurs invalides', () => {
    expect(() => isqrt(-1)).toThrow(RangeError)
    expect(() => isqrt(1.5)).toThrow(RangeError)
  })
})
