// Une forme à part pour chaque compétence, à la portée réelle de la simulation.
import { InstancedMesh, PerspectiveCamera } from 'three'
import type { Mesh, Object3D } from 'three'
import { afterEach, describe, expect, test } from 'vitest'
import { HEROES, TICK_RATE, UNIT, createRaid, parseRoom } from '@pylfaur/sim'
import type { HeroId, RaidState } from '@pylfaur/sim'
import type { RaidEventKind } from '../../client/src/game/raid-events.ts'
import { HERO_GLOW, RaidEffects } from '../../client/src/scene/effects.ts'
import { buildRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'

const room = parseRoom(['###########', '#S.^....T.#', '#.........#', '###########'])
let effects: RaidEffects | undefined
let container: HTMLElement

function setup(hero: HeroId, reduced = false) {
  const state = createRaid(room, 1, hero)
  state.tick = 10
  const refs = buildRoomScene(room, hero)
  updateRoomScene(refs, state, state.hero, 1)
  container = document.createElement('div')
  document.body.append(container)
  effects = new RaidEffects(container, refs, { reducedMotion: () => reduced, random: () => 0.6 })
  const camera = new PerspectiveCamera(40, 1, 0.1, 100)
  camera.position.set(4, 8, 6)
  camera.updateMatrixWorld(true)
  const run = (ms: number) => {
    for (let t = 0; t < ms; t += 16) effects!.update(16, camera)
  }
  const play = (kind: RaidEventKind, change: (state: RaidState) => void = () => {}) => {
    change(state)
    effects!.handle([{ kind }], state)
  }
  const named = (name: string) => refs.scene.children.filter((o) => o.name === name)
  const visible = (name: string) => named(name).filter((o: Object3D) => o.visible)
  const pool = (name: string) => (named(`fx-${name}`)[0] as InstancedMesh).count
  return { state, refs, run, play, named, visible, pool, effects }
}

afterEach(() => {
  effects?.dispose()
  container?.remove()
})

describe('effets des compétences', () => {
  test('tourbillon : des lames tournent autour du héros, au rayon de la compétence, puis disparaissent', () => {
    const s = setup('sword')
    s.play('whirlwind')
    s.run(120)
    const blades = s.visible('fx-blades')[0]!
    const skill = HEROES.sword.skills[0].effect as { radius: number }
    expect(blades.scale.x).toBeCloseTo(skill.radius / UNIT)
    expect(blades.position.x).toBeCloseTo(s.refs.hero.position.x)
    const turned = blades.rotation.y
    s.run(64)
    expect(blades.rotation.y).not.toBe(turned)
    s.run(600)
    expect(s.visible('fx-blades')).toHaveLength(0)
  })

  test('garde : un bouclier devant le héros, le temps de la protection, même avec les animations réduites', () => {
    const s = setup('sword', true)
    s.play('guard')
    s.run(100)
    expect(s.visible('fx-shield')).toHaveLength(1)
    const ticks = (HEROES.sword.skills[1].effect as { ticks: number }).ticks
    s.run((ticks / TICK_RATE) * 1000)
    expect(s.visible('fx-shield')).toHaveLength(0)
  })

  test('barrière : un dôme tant qu’elle tient, qui s’illumine quand elle encaisse', () => {
    const s = setup('mage')
    s.state.hero.barrier = 30
    updateRoomScene(s.refs, s.state, s.state.hero, 1)
    s.run(16)
    const dome = s.visible('fx-dome')[0]!
    const shell = dome.children[0] as Mesh
    const opacity = () => (shell.material as unknown as { opacity: number }).opacity
    const calm = opacity()
    s.play('barrier-hit')
    s.run(16)
    expect(opacity()).toBeGreaterThan(calm)
    s.state.hero.barrier = 0
    updateRoomScene(s.refs, s.state, s.state.hero, 1)
    s.run(16)
    expect(s.visible('fx-dome')).toHaveLength(0)
  })

  test('éclair : une déchirure au départ, puis à l’arrivée', () => {
    const s = setup('mage')
    s.play('blink', (state) => {
      state.hero.fxSkill = 2
      state.hero.fxX = state.hero.x - 4 * UNIT
    })
    s.run(48)
    const first = s.visible('fx-beam')
    expect(first).toHaveLength(1)
    expect(first[0]!.position.x).toBeCloseTo(s.state.hero.fxX / UNIT)
    s.run(200)
    expect(s.visible('fx-beam').map((b) => b.position.x)).toContain(s.state.hero.x / UNIT)
    s.run(1000)
    expect(s.visible('fx-beam')).toHaveLength(0)
  })

  test('salve : la flèche part vers le ciel à la décoche, puis les impacts retombent dans la portée', () => {
    const s = setup('archer')
    s.play('volley')
    s.run(200)
    expect(s.visible('fx-sky-arrow')).toHaveLength(0)
    s.run(450)
    const arrow = s.visible('fx-sky-arrow')[0]!
    const low = arrow.position.y
    s.run(64)
    expect(arrow.position.y).toBeGreaterThan(low)
    s.run(300)
    expect(s.pool('spark')).toBeGreaterThan(3)
    s.run(1200)
    expect(s.effects.activeParticles).toBe(0)
  })

  test('désamorçage : une onde bleue jusqu’à sa portée', () => {
    const s = setup('archer')
    s.play('disarm', (state) => (state.traps[0]!.disabledTicks = 90))
    s.run(440)
    const radius = (HEROES.archer.skills[2].effect as { radius: number }).radius / UNIT
    expect(Math.max(...s.visible('fx-ring').map((r) => r.scale.x))).toBeGreaterThan(radius * 0.8)
  })

  test('charge : une traînée de poussière suit le héros pendant le bond', () => {
    const s = setup('sword')
    s.play('charge')
    s.run(120)
    const early = s.pool('smoke')
    s.refs.hero.position.x += 2
    s.run(96)
    expect(s.pool('smoke')).toBeGreaterThan(early)
  })

  test('soin : des « + » montent du mage blanc et, surtout, des gardiens à sa portée', () => {
    const s = setup('sword')
    const guardian = (kind: 'priest' | 'soldier', x: number) => ({ kind, x, y: 1500, hp: 20, alerted: false, cooldown: 0, stunTicks: 0, rootTicks: 0, slowTicks: 0, poisonTicks: 0, poisonTenths: 0, burnTicks: 0, burnTenths: 0, hitTick: -1, dominateTicks: 0, dominateBlast: 0, dominatePower: 0, actTick: -1 })
    s.state.guardians.push(guardian('priest', 8500), guardian('soldier', 6500), guardian('soldier', 1500))
    s.effects.handle([{ kind: 'heal', guardian: 0, at: { x: 8500, y: 1500 } }], s.state)
    s.run(100)
    // 3 sur le mage, 6 sur le soldat proche, aucun sur celui qui est hors de portée.
    expect(s.pool('plus')).toBe(9)
  })

  test('un projectile qui disparaît éclate là où il était, à sa couleur', () => {
    const s = setup('mage')
    s.refs.shot.bolt.visible = true
    s.refs.shot.bolt.position.set(5, 0.5, 2)
    s.run(16)
    const before = s.effects.activeParticles
    s.refs.shot.bolt.visible = false
    s.run(16)
    expect(s.effects.activeParticles).toBeGreaterThanOrEqual(before + 5)
  })

  test('chaque classe a sa lueur ; rien de mouvant avec les animations réduites', () => {
    expect(new Set(Object.values(HERO_GLOW)).size).toBe(3)
    const s = setup('sword', true)
    for (const kind of ['whirlwind', 'blink', 'volley', 'explosion', 'charge'] as const) s.play(kind)
    s.run(200)
    expect(s.effects.activeParticles).toBe(0)
    expect(s.visible('fx-blades').concat(s.visible('fx-beam'), s.visible('fx-ring'))).toHaveLength(0)
  })
})
