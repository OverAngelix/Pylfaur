import { describe, expect, test } from 'vitest'
import { createRng, nextInt, nextU32 } from '@castle-raid/sim'

function take(seed: number, n: number): number[] {
  const rng = createRng(seed)
  return Array.from({ length: n }, () => nextU32(rng))
}

describe('rng', () => {
  test('même graine, même suite', () => {
    expect(take(42, 20)).toEqual(take(42, 20))
  })

  test('graines différentes, suites différentes', () => {
    expect(take(1, 10)).not.toEqual(take(2, 10))
  })

  test('suite figée pour la graine 1 (détecte tout changement de l’algorithme)', () => {
    expect(take(1, 5)).toEqual([2693262067, 11749833, 2265367787, 4213581821, 4159151403])
  })

  test('les valeurs sont des entiers 32 bits non signés', () => {
    for (const v of take(7, 200)) {
      expect(Number.isInteger(v)).toBe(true)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(2 ** 32)
    }
  })

  test('nextInt reste dans les bornes et couvre toutes les valeurs', () => {
    const rng = createRng(99)
    const seen = new Set<number>()
    for (let i = 0; i < 500; i++) {
      const v = nextInt(rng, 6)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(6)
      seen.add(v)
    }
    expect(seen.size).toBe(6)
  })

  test('la graine est ramenée à 32 bits', () => {
    expect(take(2 ** 32 + 5, 3)).toEqual(take(5, 3))
  })
})
