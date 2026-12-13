import { expect, test } from 'vitest'
import { TICK_RATE } from '@pylfaur/sim'

test('la cadence de simulation est un entier positif', () => {
  expect(Number.isInteger(TICK_RATE)).toBe(true)
  expect(TICK_RATE).toBeGreaterThan(0)
})
