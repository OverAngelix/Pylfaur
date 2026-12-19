import { ACHIEVEMENTS } from '@pylfaur/sim'
import { expect, test } from 'vitest'

test('chaque succès a un nom distinct, même sans la catégorie dans les annonces', () => {
  const names = ACHIEVEMENTS.map(({ name }) => name.trim().toLowerCase())
  expect(new Set(names).size).toBe(ACHIEVEMENTS.length)
})
