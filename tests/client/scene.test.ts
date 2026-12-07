import { describe, expect, test } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { ATTACK_COOLDOWN, TRAP_PERIOD, UNIT, createRaid, demoRoom, parseRoom, step } from '@castle-raid/sim'
import { fitCamera } from '../../client/src/scene/camera.ts'
import { buildRoomScene, trapLook, updateRoomScene } from '../../client/src/scene/room-scene.ts'

const room = demoRoom()

describe('buildRoomScene', () => {
  test('autant d’instances de murs et de sol que de cases', () => {
    const refs = buildRoomScene(room)
    const walls = room.walls.filter(Boolean).length
    expect(refs.walls.count).toBe(walls)
    expect(refs.floor.count).toBe(room.width * room.height - walls)
  })

  test('un objet par barricade, par piège, plus le trésor et le héros', () => {
    const refs = buildRoomScene(room)
    expect(refs.barricades).toHaveLength(1)
    expect(refs.traps).toHaveLength(1)
    expect(refs.treasure.position.x).toBeCloseTo(12.5)
    expect(refs.treasure.position.z).toBeCloseTo(3.5)
    expect(refs.barricades[0]?.position.x).toBeCloseTo(6.5)
    expect(refs.traps[0]?.position.z).toBeCloseTo(5.5)
  })
})

describe('updateRoomScene', () => {
  test('place le héros d’après la simulation (1 case = 1 unité de monde)', () => {
    const refs = buildRoomScene(room)
    const state = createRaid(room, 1)
    updateRoomScene(refs, state, { x: state.hero.x, y: state.hero.y }, 1)
    expect(refs.hero.position.x).toBeCloseTo(state.hero.x / UNIT)
    expect(refs.hero.position.z).toBeCloseTo(state.hero.y / UNIT)
  })

  test('interpole entre le tick précédent et le courant', () => {
    const refs = buildRoomScene(room)
    const state = createRaid(room, 1)
    const prev = { x: state.hero.x, y: state.hero.y }
    state.hero.x += 130
    updateRoomScene(refs, state, prev, 0)
    expect(refs.hero.position.x).toBeCloseTo(1.5)
    updateRoomScene(refs, state, prev, 0.5)
    expect(refs.hero.position.x).toBeCloseTo(1.565)
    updateRoomScene(refs, state, prev, 1)
    expect(refs.hero.position.x).toBeCloseTo(1.63)
  })

  test('la barricade s’abîme puis disparaît', () => {
    const refs = buildRoomScene(room)
    const state = createRaid(room, 1)
    const prev = { x: state.hero.x, y: state.hero.y }
    updateRoomScene(refs, state, prev, 1)
    expect(refs.barricades[0]?.visible).toBe(true)
    expect(refs.barricades[0]?.scale.y).toBe(1)
    state.barricades[0]!.hp = 1
    updateRoomScene(refs, state, prev, 1)
    expect(refs.barricades[0]?.scale.y).toBeLessThan(1)
    state.barricades[0]!.hp = 0
    updateRoomScene(refs, state, prev, 1)
    expect(refs.barricades[0]?.visible).toBe(false)
  })

  test('le piège change de couleur selon son état', () => {
    const refs = buildRoomScene(room)
    const state = createRaid(room, 1)
    const prev = { x: state.hero.x, y: state.hero.y }
    const colorAt = (tick: number) => {
      state.tick = tick
      updateRoomScene(refs, state, prev, 1)
      return refs.traps[0]!.material.color.getHex()
    }
    state.traps[0]!.phase = 0
    const active = colorAt(0)
    const inactive = colorAt(35)
    const warning = colorAt(TRAP_PERIOD - 3)
    expect(new Set([active, inactive, warning]).size).toBe(3)
  })

  test('le héros s’éclaire quand il attaque', () => {
    const refs = buildRoomScene(room)
    const state = createRaid(room, 1)
    const prev = { x: state.hero.x, y: state.hero.y }
    updateRoomScene(refs, state, prev, 1)
    const normal = refs.hero.material.color.getHex()
    step(room, state, { mx: 0, my: 0, attack: true })
    expect(state.hero.attackCooldown).toBe(ATTACK_COOLDOWN)
    updateRoomScene(refs, state, prev, 1)
    expect(refs.hero.material.color.getHex()).not.toBe(normal)
  })
})

describe('trapLook', () => {
  test('actif, avertissement juste avant, inactif entre les deux', () => {
    const trap = { x: 0, y: 0, phase: 0 }
    expect(trapLook(trap, 10)).toBe('active')
    expect(trapLook(trap, 40)).toBe('inactive')
    expect(trapLook(trap, 55)).toBe('warning')
    expect(trapLook(trap, 60)).toBe('active')
  })
})

describe('fitCamera', () => {
  const formats: [string, number][] = [
    ['ordinateur 16/9', 16 / 9],
    ['téléphone en paysage', 19.5 / 9],
    ['téléphone en portrait', 9 / 19.5],
    ['carré', 1],
  ]

  test.each(formats)('toute la salle est visible : %s', (_name, aspect) => {
    const camera = new PerspectiveCamera(40, aspect, 0.1, 500)
    fitCamera(camera, room, aspect)
    for (const y of [0, 1]) {
      for (const x of [0, room.width]) {
        for (const z of [0, room.height]) {
          const p = new Vector3(x, y, z).project(camera)
          expect(Math.abs(p.x)).toBeLessThanOrEqual(1)
          expect(Math.abs(p.y)).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  test('une salle plus grande oblige la caméra à reculer', () => {
    const small = new PerspectiveCamera(40, 16 / 9)
    const big = new PerspectiveCamera(40, 16 / 9)
    fitCamera(small, parseRoom(['#####', '#S.T#', '#####']), 16 / 9)
    fitCamera(big, room, 16 / 9)
    expect(big.position.length()).toBeGreaterThan(small.position.length())
  })

  test('la caméra regarde le centre de la salle', () => {
    const camera = new PerspectiveCamera(40, 16 / 9)
    fitCamera(camera, room, 16 / 9)
    const center = new Vector3(room.width / 2, 0, room.height / 2).project(camera)
    expect(Math.abs(center.x)).toBeLessThan(0.01)
    expect(Math.abs(center.y)).toBeLessThan(0.01)
  })
})
