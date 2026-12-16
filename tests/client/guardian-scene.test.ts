import { describe, expect, test } from 'vitest'
import { GUARDIANS, UNIT, createRaid, parseRoom, step } from '@pylfaur/sim'
import { GUARDIAN_LABEL, GUARDIAN_STYLE } from '../../client/src/scene/guardian-style.ts'
import { COLORS, SHOT_SPEED, buildRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'

const rows = ['###############', '#S............#', '#.............#', '#...1....2....#', '#........3...T#', '###############']
const IDLE = { mx: 0, my: 0, attack: false }
const tiles = (x: number) => x * UNIT + UNIT / 2

function setup(hero: 'sword' | 'archer' | 'mage' = 'sword') {
  const room = parseRoom(rows)
  const state = createRaid(room, 1, hero)
  const refs = buildRoomScene(room, hero)
  return { room, state, refs }
}

describe('gardiens dans la scène', () => {
  test('un corps, une barre de vie et une marque d’alerte par gardien, aux bonnes cases', () => {
    const { refs } = setup()
    expect(refs.guardians.map((g) => g.kind)).toEqual(['soldier', 'bowman', 'priest'])
    const soldier = refs.guardians[0]!
    expect(soldier.body.position.x).toBeCloseTo(4.5)
    expect(soldier.body.position.z).toBeCloseTo(3.5)
    expect(soldier.alert.visible).toBe(false)
    for (const kind of Object.keys(GUARDIANS) as (keyof typeof GUARDIANS)[]) {
      expect(GUARDIAN_STYLE[kind].height).toBeGreaterThan(0)
      expect(GUARDIAN_LABEL[kind].label.length).toBeGreaterThan(2)
    }
  })

  test('la barre de vie se réduit avec les points de vie', () => {
    const { room, state, refs } = setup()
    updateRoomScene(refs, state, state.hero, 1)
    const full = refs.guardians[0]!.barFill.scale.x
    state.guardians[0]!.hp = GUARDIANS.soldier.hp / 2
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.guardians[0]!.barFill.scale.x).toBeCloseTo(full / 2)
    void room
  })

  test('alerté : la marque apparaît ; vaincu : tout disparaît', () => {
    const { state, refs } = setup()
    state.guardians[0]!.alerted = true
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.guardians[0]!.alert.visible).toBe(true)
    state.guardians[0]!.hp = 0
    updateRoomScene(refs, state, state.hero, 1)
    const g = refs.guardians[0]!
    expect([g.body.visible, g.barBack.visible, g.barFill.visible, g.alert.visible]).toEqual([false, false, false, false])
  })

  test('touché : blanc un instant, puis de nouveau sa couleur', () => {
    const { state, refs } = setup()
    state.guardians[0]!.hitTick = state.tick
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.guardians[0]!.body.material.color.getHex()).toBe(COLORS.guardianHit)
    state.tick += 10
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.guardians[0]!.body.material.color.getHex()).toBe(GUARDIAN_STYLE.soldier.color)
  })

  test('le gardien suit sa position dans la simulation', () => {
    const { state, refs } = setup()
    state.guardians[0]!.x = tiles(7)
    state.guardians[0]!.y = tiles(2)
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.guardians[0]!.body.position.x).toBeCloseTo(7.5)
    expect(refs.guardians[0]!.body.position.z).toBeCloseTo(2.5)
  })

  test('un maillage par projectile en vol, caché ensuite', () => {
    const { state, refs } = setup()
    state.projectiles.push({ x: tiles(5), y: tiles(2), vx: -200, vy: 0, ticks: 50, damage: 8, affinity: 'ranged', from: -1 })
    state.projectiles.push({ x: tiles(6), y: tiles(3), vx: 0, vy: 200, ticks: 50, damage: 8, affinity: 'magic', from: -1 })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.projectiles).toHaveLength(2)
    const color = (i: number) => (refs.projectiles[i]!.material as unknown as { color: { getHex(): number } }).color.getHex()
    expect([color(0), color(1)]).toEqual([COLORS.guardianArrow, COLORS.guardianSpell]) // flèche orange, sort violet
    expect(refs.projectiles.map((m) => m.visible)).toEqual([true, true])
    expect(refs.projectiles[0]!.position.x).toBeCloseTo(5.5)
    state.projectiles = []
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.projectiles.map((m) => m.visible)).toEqual([false, false])
  })
})

describe('tirs visibles du héros', () => {
  const arena = ['###############', '#S..1.........#', '#............T#', '###############']

  function shoot(hero: 'archer' | 'mage') {
    const room = parseRoom(arena)
    const state = createRaid(room, 1, hero)
    const refs = buildRoomScene(room, hero)
    step(room, state, { mx: 0, my: 0, attack: true })
    return { room, state, refs }
  }

  test('l’archer : une flèche part vers la cible, vole, puis disparaît à l’arrivée', () => {
    const { room, state, refs } = shoot('archer')
    updateRoomScene(refs, state, state.hero, 0.5)
    expect(refs.shot.arrow.visible).toBe(true)
    expect(refs.shot.bolt.visible).toBe(false)
    const start = refs.shot.arrow.position.x
    expect(start).toBeGreaterThan(1.5)
    step(room, state, IDLE)
    updateRoomScene(refs, state, state.hero, 0)
    expect(refs.shot.arrow.position.x).toBeGreaterThan(start) // elle avance vers la droite
    const flightTicks = Math.ceil((state.hero.shotToX - state.hero.shotFromX) / SHOT_SPEED.archer)
    for (let i = 0; i < flightTicks + 2; i++) step(room, state, IDLE)
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.shot.arrow.visible).toBe(false)
  })

  test('le mage : un trait magique, pas une flèche', () => {
    const { state, refs } = shoot('mage')
    updateRoomScene(refs, state, state.hero, 0.5)
    expect(refs.shot.bolt.visible).toBe(true)
    expect(refs.shot.arrow.visible).toBe(false)
  })

  test('l’épéiste ne tire rien', () => {
    const room = parseRoom(arena)
    const state = createRaid(room, 1, 'sword')
    const refs = buildRoomScene(room, 'sword')
    step(room, state, { mx: 0, my: 0, attack: true })
    updateRoomScene(refs, state, state.hero, 0.5)
    expect(refs.shot.arrow.visible || refs.shot.bolt.visible || refs.fireball.visible).toBe(false)
  })

  test('avant tout tir, rien n’est affiché', () => {
    const room = parseRoom(arena)
    const state = createRaid(room, 1, 'archer')
    const refs = buildRoomScene(room, 'archer')
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.shot.arrow.visible).toBe(false)
  })

  test('la boule de feu se déplace vers sa cible tant qu’elle est en vol', () => {
    const room = parseRoom(arena)
    const state = createRaid(room, 1, 'mage')
    const refs = buildRoomScene(room, 'mage')
    step(room, state, { mx: 0, my: 0, attack: false, skill: 1 })
    updateRoomScene(refs, state, state.hero, 0)
    expect(refs.fireball.visible).toBe(true)
    const x0 = refs.fireball.position.x
    step(room, state, IDLE)
    updateRoomScene(refs, state, state.hero, 0)
    expect(refs.fireball.position.x).toBeGreaterThan(x0)
  })
})
