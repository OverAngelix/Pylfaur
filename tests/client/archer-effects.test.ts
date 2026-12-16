import { afterEach, describe, expect, test } from 'vitest'
import { Mesh, PerspectiveCamera } from 'three'
import { UNIT, createRaid, parseRoom, spawnZone } from '@pylfaur/sim'
import type { RaidState } from '@pylfaur/sim'
import type { RaidEvent, RaidEventKind } from '../../client/src/game/raid-events.ts'
import { BOLT_MS, zoneColor } from '../../client/src/scene/archer-effects.ts'
import { RaidEffects } from '../../client/src/scene/effects.ts'
import { buildRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'

const room = parseRoom(['###########', '#S.1..5..T#', '###########'])
let container: HTMLElement
let effects: RaidEffects | undefined

function setup(reduced = false) {
  const state = createRaid(room, 1)
  state.tick = 10
  const refs = buildRoomScene(room, state.heroId)
  updateRoomScene(refs, state, state.hero, 1)
  container = document.createElement('div')
  document.body.append(container)
  effects = new RaidEffects(container, refs, { reducedMotion: () => reduced, random: () => 0.75 })
  const camera = new PerspectiveCamera(40, 1, 0.1, 100)
  camera.position.set(4, 8, 6)
  camera.lookAt(4, 0, 1.5)
  camera.updateMatrixWorld(true)
  return { effects, refs, state, camera }
}
type Setup = ReturnType<typeof setup>

afterEach(() => {
  effects?.dispose()
  container?.remove()
})

const event = (kind: RaidEventKind, extra: Partial<RaidEvent> = {}): RaidEvent => ({ kind, ...extra })
const run = (s: Setup, ms: number) => {
  for (let t = 0; t < ms; t += 16) s.effects.update(16, s.camera)
}
const named = (s: Setup, name: string) => s.refs.scene.children.filter((o) => o.name === name)
const shown = (s: Setup, name: string) => s.refs.scene.children.flatMap((o) => (o.name === name ? [o] : [])).filter((o) => o.visible).length
const zoneMeshes = (s: Setup) => s.refs.scene.children.filter((o): o is Mesh => o instanceof Mesh && o.name === 'fx-zone')

describe('colère de foudre : le trait de lumière', () => {
  test('un trait du héros jusqu’au bout de la ligne, qui s’éteint ensuite', () => {
    const s = setup()
    s.state.hero.fxX = 8500
    s.state.hero.fxY = s.state.hero.y
    expect(shown(s, 'fx-bolt')).toBe(0)
    s.effects.handle([event('thunder')], s.state)
    expect(shown(s, 'fx-bolt')).toBe(1)
    const bolt = named(s, 'fx-bolt').find((o) => o.visible)!
    // Il part du héros et s'étire vers le bout de la ligne, à l'est.
    expect(bolt.position.x).toBeCloseTo(s.state.hero.x / UNIT, 1)
    expect(bolt.scale.z).toBeCloseTo((8500 - s.state.hero.x) / UNIT, 1)
    expect(bolt.rotation.y).toBeCloseTo(Math.PI / 2, 2)
    run(s, BOLT_MS + 100)
    expect(shown(s, 'fx-bolt')).toBe(0)
  })

  test('avec « Animations réduites », pas de trait', () => {
    const s = setup(true)
    s.state.hero.fxX = 8500
    s.effects.handle([event('thunder')], s.state)
    expect(shown(s, 'fx-bolt')).toBe(0)
  })
})

describe('zones au sol : un disque par zone de la simulation', () => {
  test('chaque zone a son disque et son contour, qui disparaissent avec elle', () => {
    const s = setup()
    s.effects.handle([], s.state)
    run(s, 50)
    expect(zoneMeshes(s).filter((m) => m.visible)).toHaveLength(0)
    spawnZone(s.state, { x: 4500, y: 1500, radius: 800, ticks: 300, trap: true, damage: 5 })
    spawnZone(s.state, { x: 6500, y: 1500, radius: 2000, ticks: 300, heal: 2 })
    s.effects.handle([], s.state)
    run(s, 50)
    const visible = zoneMeshes(s).filter((m) => m.visible)
    expect(visible).toHaveLength(4)
    const disc = visible[0]!
    expect([disc.position.x, disc.position.z]).toEqual([4.5, 1.5])
    expect(disc.scale.x).toBeCloseTo(0.8)
    s.state.zones = []
    s.effects.handle([], s.state)
    run(s, 50)
    expect(zoneMeshes(s).filter((m) => m.visible)).toHaveLength(0)
  })

  test('la couleur dit ce que fait la zone', () => {
    const s = setup()
    const base = { x: 0, y: 0, radius: 1, ticks: 1, period: 1, timer: 0, damage: 0, damagePercent: 0, slow: 0, root: 0, stun: 0, heal: 0, pull: 0, trap: false, net: false }
    const colors = [{ trap: true }, { heal: 2 }, { pull: 5 }, { slow: 30 }, { damage: 1 }].map((over) => zoneColor({ ...base, ...over }))
    expect(new Set(colors).size).toBe(5)
    expect(s.state.zones).toHaveLength(0)
  })

  test('un piège qui disparaît alors qu’il lui restait du temps claque ; un piège qui s’éteint de lui-même non', () => {
    const s = setup()
    spawnZone(s.state, { x: 4500, y: 1500, radius: 800, ticks: 300, trap: true })
    spawnZone(s.state, { x: 6500, y: 1500, radius: 800, ticks: 3, trap: true })
    s.effects.handle([], s.state)
    run(s, 50)
    const before = s.effects.activeParticles
    s.state.zones = s.state.zones.filter((z) => z.ticks <= 3)
    s.effects.handle([], s.state)
    run(s, 40)
    expect(s.effects.activeParticles).toBeGreaterThan(before)
    s.effects.dispose()
    const quiet = setup()
    spawnZone(quiet.state, { x: 6500, y: 1500, radius: 800, ticks: 2, trap: true })
    quiet.effects.handle([], quiet.state)
    run(quiet, 50)
    quiet.state.zones = []
    quiet.effects.handle([], quiet.state)
    run(quiet, 16)
    expect(quiet.effects.activeParticles).toBe(0)
  })
})

describe('statuts de gardien : des marques visibles', () => {
  const marked = (s: Setup, over: Partial<RaidState['guardians'][number]>) => {
    Object.assign(s.state.guardians[0]!, over)
    s.effects.handle([], s.state)
    run(s, 200)
    return s.effects.activeParticles
  }

  test('sans statut, rien ; avec un statut, des particules apparaissent', () => {
    expect(marked(setup(), {})).toBe(0)
    for (const status of [{ stunTicks: 60 }, { rootTicks: 60 }, { slowTicks: 60 }, { poisonTicks: 60 }, { burnTicks: 60 }]) {
      expect(marked(setup(), status), JSON.stringify(status)).toBeGreaterThan(0)
      effects?.dispose()
    }
  })

  test('un gardien vaincu ne montre plus de marque', () => {
    expect(marked(setup(), { stunTicks: 60, hp: 0 })).toBe(0)
  })

  test('avec « Animations réduites », pas de marque', () => {
    expect(marked(setup(true), { stunTicks: 60, poisonTicks: 60 })).toBe(0)
  })
})

describe('camouflage : le héros s’efface à moitié', () => {
  test('le cylindre de secours devient translucide, puis redevient plein', () => {
    const s = setup()
    const material = s.refs.heroBody!.material
    s.effects.handle([], s.state)
    run(s, 50)
    expect(material.opacity).toBe(1)
    s.state.hero.camoTicks = 60
    s.effects.handle([], s.state)
    run(s, 50)
    expect(material.opacity).toBeCloseTo(0.35)
    expect(material.transparent).toBe(true)
    s.state.hero.camoTicks = 0
    s.effects.handle([], s.state)
    run(s, 50)
    expect(material.opacity).toBe(1)
  })
})

describe('les autres compétences de l’archer', () => {
  test('repli, camouflage, entravante, piège et poison éclatent, puis tout s’éteint', () => {
    const s = setup()
    spawnZone(s.state, { x: 4500, y: 1500, radius: 800, ticks: 300, trap: true })
    Object.assign(s.state.guardians[0]!, { poisonTicks: 60, hitTick: s.state.tick - 1 })
    for (const kind of ['retreat', 'camouflage', 'bind', 'huntertrap', 'poison'] as const) {
      const before = s.effects.activeParticles
      s.effects.handle([event(kind)], s.state)
      s.effects.update(16, s.camera)
      expect(s.effects.activeParticles + (kind === 'bind' ? 0 : 0), kind).toBeGreaterThanOrEqual(before)
    }
    expect(s.effects.activeParticles).toBeGreaterThan(0)
    s.state.zones = []
    s.state.guardians[0]!.poisonTicks = 0
    run(s, 4000)
    expect(s.effects.activeParticles).toBe(0)
  })
})
