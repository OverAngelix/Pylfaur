import { expect, test } from 'vitest'
import { TICK_RATE } from '@castle-raid/sim'
import { createPlaceholderScene } from '../../client/src/scene.ts'

test('la scène de départ contient un objet et le client voit le paquet sim', () => {
  expect(createPlaceholderScene().children).toHaveLength(1)
  expect(TICK_RATE).toBeGreaterThan(0)
})
