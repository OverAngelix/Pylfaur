import { Scene } from 'three'
import { UNIT, createRaid, parseRoom, rangedAttackTarget, step } from '@pylfaur/sim'
import { expect, test } from 'vitest'
import { AttackMarker } from '../../client/src/scene/attack-marker.ts'

test('le repère et l’attaque visent le même adversaire quand il entre à portée', () => {
  const room = parseRoom(['#########', '#S....1T#', '#..B....#', '#########'])
  const state = createRaid(room, 1, 'archer')
  const scene = new Scene()
  const marker = new AttackMarker(scene)
  const mesh = scene.getObjectByName('attack-target')!
  const [guardian] = state.guardians
  const [barricade] = state.barricades
  expect(guardian).toBeDefined()
  expect(barricade).toBeDefined()
  marker.update(room, state)
  expect(rangedAttackTarget(room, state)?.barricade).toBe(barricade)
  expect(mesh.position.x).toBe(3.5)

  state.hero.x += UNIT
  marker.update(room, state)
  expect(rangedAttackTarget(room, state)?.guardian).toBe(guardian)
  expect(mesh.position.x).toBe(6.5)
  const hp = guardian!.hp
  step(room, state, { mx: 0, my: 0, attack: true })
  expect(guardian!.hp).toBeLessThan(hp)

  guardian!.hp = 0
  barricade!.hp = 0
  marker.update(room, state)
  expect(mesh.visible).toBe(false)
  marker.dispose()
  expect(scene.children).toHaveLength(0)
})
