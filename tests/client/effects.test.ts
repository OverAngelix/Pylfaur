import { afterEach, describe, expect, test, vi } from 'vitest'
import { InstancedMesh, Mesh, PerspectiveCamera, RingGeometry } from 'three'
import { createRaid, parseRoom } from '@pylfaur/sim'
import type { RaidEvent, RaidEventKind } from '../../client/src/game/raid-events.ts'
import { RAID_EVENT_KINDS } from '../../client/src/game/raid-events.ts'
import { HIT_STOP, HIT_STOP_REST_MS, MAX_PARTICLES, RaidEffects, motionReduced } from '../../client/src/scene/effects.ts'
import { buildRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'
import { SettingsStore } from '../../client/src/settings.ts'

const room = parseRoom(['########', '#S1..BT#', '########'])
let container: HTMLElement
let effects: RaidEffects | undefined

function setup(reduced = false) {
  const state = createRaid(room, 1)
  // Au tick 0, un gardien paraît « en train d'agir » : on se place un peu plus loin dans le raid.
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

const pools = (s: ReturnType<typeof setup>) => s.refs.scene.children.filter((o): o is InstancedMesh => o instanceof InstancedMesh && o.name.startsWith('fx-'))
const drawn = (s: ReturnType<typeof setup>) => pools(s).reduce((sum, mesh) => sum + mesh.count, 0)

afterEach(() => {
  effects?.dispose()
  container?.remove()
  vi.unstubAllGlobals()
})

const event = (kind: RaidEventKind, extra: Partial<RaidEvent> = {}): RaidEvent => ({ kind, ...extra })
const numbers = () => [...container.querySelectorAll<HTMLElement>('.fx-number')]
const flash = () => Number(container.querySelector<HTMLElement>('.fx-flash')!.style.opacity)
const run = (s: ReturnType<typeof setup>, ms: number) => {
  for (let t = 0; t < ms; t += 16) s.effects.update(16, s.camera)
}

describe('RaidEffects', () => {
  test('tout événement du raid est accepté sans erreur, puis tout s’éteint', () => {
    const s = setup()
    s.state.hero.fxX = 6500
    for (const kind of RAID_EVENT_KINDS) {
      s.effects.handle([event(kind, { at: { x: 2500, y: 1500 }, amount: 5, guardian: 0 })], s.state)
      s.effects.update(16, s.camera)
    }
    run(s, 4000)
    expect(s.effects.activeParticles).toBe(0)
    expect(numbers()).toHaveLength(0)
    expect(s.effects.shakeOffset).toEqual({ x: 0, z: 0 })
    expect(flash()).toBe(0)
  })

  test('coup d’épée : la lame balaie l’arc de 120° devant le héros, sans passer derrière', () => {
    const s = setup()
    // Regard vers le bas de l'écran (+y de la simulation).
    Object.assign(s.state.hero, { faceX: 0, faceY: 127 })
    const blade = s.refs.scene.children.find(
      (o): o is Mesh<RingGeometry> => o instanceof Mesh && o.geometry instanceof RingGeometry && o.geometry.parameters.thetaLength < 1,
    )!
    s.effects.handle([event('swing')], s.state)
    const angles: number[] = []
    for (let t = 0; t < 200; t += 16) {
      s.effects.update(16, s.camera)
      if (!blade.visible) continue
      const half = blade.geometry.parameters.thetaLength / 2
      // Centre de la lame et ses deux bords, en direction du monde (x, z).
      for (const edge of [-half, 0, half]) angles.push(Math.atan2(-Math.sin(blade.rotation.z + edge), Math.cos(blade.rotation.z + edge)))
    }
    expect(angles.length).toBeGreaterThan(3)
    // De sa droite vers sa gauche : en regardant vers +z, sa droite est vers -x, sa gauche vers +x.
    const centres = angles.filter((_, i) => i % 3 === 1)
    expect(Math.cos(centres[0]!)).toBeLessThan(Math.cos(centres.at(-1)!))
    const facing = Math.atan2(1, 0)
    for (const angle of angles) expect(Math.abs(angle - facing)).toBeLessThanOrEqual(Math.PI / 3 + 1e-6)
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(Math.PI / 2)
  })

  test('coup reçu : bord rouge, chiffre, secousse, héros écrasé un instant', () => {
    const s = setup()
    s.effects.handle([event('hurt', { amount: 10 })], s.state)
    s.effects.update(16, s.camera)
    expect(numbers().map((n) => [n.textContent, n.dataset.tone])).toEqual([['-10', 'hurt']])
    expect(flash()).toBeGreaterThan(0.5)
    expect(s.effects.shakeOffset.x).not.toBe(0)
    expect(s.refs.heroBody!.scale.y).toBeLessThan(1)
    run(s, 1000)
    expect(s.refs.heroBody!.scale.y).toBe(1)
  })

  test.each([[1, 'strong'], [-1, 'weak'], [0, 'hit']] as const)('dégâts sur un gardien : l’avantage %i se lit dans la couleur', (advantage, tone) => {
    const s = setup()
    s.effects.handle([event('enemy-hit', { at: { x: 2500, y: 1500 }, amount: 12, guardian: 0, advantage })], s.state)
    expect(numbers()[0]!.dataset.tone).toBe(tone)
    expect(numbers()[0]!.textContent).toBe('12')
  })

  test('un gardien touché s’écrase puis reprend sa forme', () => {
    const s = setup()
    s.effects.handle([event('enemy-hit', { at: { x: 2500, y: 1500 }, guardian: 0 })], s.state)
    const body = s.refs.guardians[0]!.body
    updateRoomScene(s.refs, s.state, s.state.hero, 1)
    s.effects.update(16, s.camera)
    expect(body.scale.y).toBeLessThan(1)
    run(s, 400)
    updateRoomScene(s.refs, s.state, s.state.hero, 1)
    s.effects.update(16, s.camera)
    expect(body.scale.y).toBe(1)
  })

  test('le nombre d’éclats est borné, et ils sont retirés de la scène', () => {
    const s = setup()
    const before = s.refs.scene.children.length
    for (let i = 0; i < 40; i++) s.effects.handle([event('explosion', { at: { x: 2500, y: 1500 } })], s.state)
    expect(s.effects.activeParticles).toBe(MAX_PARTICLES)
    run(s, 2000)
    expect(s.refs.scene.children.length).toBe(before)
  })

  test('les éclats de la boule de feu attendent son arrivée', () => {
    const s = setup()
    s.state.hero.fxX = s.state.hero.x + 4000
    s.state.hero.fxY = s.state.hero.y
    s.effects.handle([event('fireball')], s.state)
    s.effects.update(16, s.camera)
    // En attente : comptées, mais pas encore dessinées.
    expect(s.effects.activeParticles).toBeGreaterThan(0)
    expect(drawn(s)).toBe(0)
    run(s, 420)
    expect(drawn(s)).toBeGreaterThan(0)
  })

  test('les particules sont dessinées en groupe : cinq formes, quel que soit leur nombre', () => {
    const s = setup()
    const before = s.refs.scene.children.length
    s.effects.handle([event('explosion'), event('victory'), event('enemy-down', { guardian: 0 })], s.state)
    run(s, 200)
    expect(s.refs.scene.children.length).toBe(before)
    expect(pools(s)).toHaveLength(5)
    expect(drawn(s)).toBeGreaterThan(30)
    expect(pools(s).find((m) => m.name === 'fx-coin')!.count).toBeGreaterThan(0)
  })

  test('les projectiles en vol laissent une traînée ; la boule de feu fume ; rien avec les animations réduites', () => {
    const flying = (reduced: boolean) => {
      const s = setup(reduced)
      s.refs.fireball.visible = true
      s.refs.shot.arrow.visible = true
      run(s, 100)
      return s
    }
    const s = flying(false)
    expect(pools(s).find((m) => m.name === 'fx-glow')!.count).toBeGreaterThan(3)
    expect(pools(s).find((m) => m.name === 'fx-smoke')!.count).toBeGreaterThan(0)
    s.refs.fireball.visible = false
    s.refs.shot.arrow.visible = false
    run(s, 1500)
    expect(s.effects.activeParticles).toBe(0)
    s.effects.dispose()
    expect(pools(s)).toHaveLength(0)
    expect(flying(true).effects.activeParticles).toBe(0)
  })

  test('en pause, les particules restent où elles sont et aucune traînée ne s’ajoute', () => {
    const s = setup()
    s.refs.shot.bolt.visible = true
    run(s, 100)
    const before = s.effects.activeParticles
    for (let i = 0; i < 10; i++) s.effects.update(0, s.camera)
    expect(s.effects.activeParticles).toBe(before)
    expect(drawn(s)).toBeGreaterThan(0)
  })

  test('arrêt sur image : aux gros impacts, pas deux fois de suite', () => {
    const s = setup()
    expect(s.effects.handle([event('swing')], s.state)).toBe(0)
    expect(s.effects.handle([event('wood-break'), event('explosion')], s.state)).toBe(HIT_STOP.explosion)
    expect(s.effects.handle([event('hurt')], s.state)).toBe(0)
    run(s, HIT_STOP_REST_MS + 32)
    expect(s.effects.handle([event('hurt')], s.state)).toBe(HIT_STOP.hurt)
  })

  test('mort : le héros tombe et les couleurs s’éteignent ; reset remet tout debout', () => {
    const s = setup()
    s.effects.handle([event('defeat')], s.state)
    run(s, 800)
    expect(s.refs.heroBody!.rotation.z).toBeCloseTo(Math.PI / 2)
    expect(container.classList.contains('raid-lost')).toBe(true)
    s.effects.reset()
    expect(s.refs.heroBody!.rotation.z).toBe(0)
    expect(container.classList.contains('raid-lost')).toBe(false)
  })

  test('la secousse ne déplace pas durablement la caméra', () => {
    const s = setup()
    s.effects.handle([event('explosion', { at: { x: 2500, y: 1500 } })], s.state)
    s.effects.update(16, s.camera)
    const before = s.camera.position.clone()
    let during = 0
    s.effects.shaken(s.camera, () => (during = s.camera.position.x))
    expect(during).not.toBe(before.x)
    expect(s.camera.position.x).toBeCloseTo(before.x, 10)
  })

  test('animations réduites : ni éclats, ni secousse, ni arrêt ; les chiffres restent', () => {
    const s = setup(true)
    const stop = s.effects.handle([event('hurt', { amount: 10 }), event('explosion'), event('swing'), event('victory')], s.state)
    s.effects.update(16, s.camera)
    expect(stop).toBe(0)
    expect(s.effects.activeParticles).toBe(0)
    expect(s.effects.shakeOffset).toEqual({ x: 0, z: 0 })
    expect(s.refs.heroBody!.scale.y).toBe(1)
    expect(numbers()).toHaveLength(1)
  })

  test('dispose retire ses éléments', () => {
    const s = setup()
    s.effects.dispose()
    expect(container.querySelector('.fx-layer')).toBeNull()
  })
})

describe('motionReduced', () => {
  test('suit le réglage du jeu ou celui du système', () => {
    const settings = new SettingsStore(null)
    expect(motionReduced(settings)).toBe(false)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    expect(motionReduced(settings)).toBe(true)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    settings.set({ reduceMotion: true })
    expect(motionReduced(settings)).toBe(true)
  })
})
