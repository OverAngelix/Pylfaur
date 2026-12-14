// Le héros animé dans les scènes du jeu, avec les vrais fichiers (sans navigateur ni WebGL).
import { MeshLambertMaterial, PerspectiveCamera, SkinnedMesh, Vector3 } from 'three'
import type { Mesh, Object3D } from 'three'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { HERO_IDS, INPUT_AXIS_MAX, UNIT, createRaid, demoRoom, step } from '@pylfaur/sim'
import type { HeroId, RaidState } from '@pylfaur/sim'
import { RaidEffects } from '../../client/src/scene/effects.ts'
import { forgetHeroes, heroModel, heroUrl, instantiateHero, loadHero, parseHeroModel } from '../../client/src/scene/hero-models.ts'
import type { HeroModel } from '../../client/src/scene/hero-models.ts'
import { HERO_HEIGHT, HeroView, facingAngle, heroClip } from '../../client/src/scene/hero-view.ts'
import { attachHeroModel, buildRoomScene, disposeRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'
import { readModel } from './glb.ts'

const models = {} as Record<HeroId, HeroModel>
beforeAll(async () => {
  for (const hero of HERO_IDS) models[hero] = await parseHeroModel(await readModel(heroUrl(hero)))
})
afterEach(() => forgetHeroes())

const room = demoRoom()
const still = (state: RaidState) => ({ x: state.hero.x, y: state.hero.y })
const height = (object: Object3D) => {
  object.updateMatrixWorld(true)
  const head = object.getObjectByName('Head')!.getWorldPosition(new Vector3())
  return head.y
}

describe('chargement des héros', () => {
  test('un héros se charge une fois, à la demande', async () => {
    const read = vi.fn(readModel)
    expect(heroModel('mage')).toBeNull()
    const [first, second] = await Promise.all([loadHero('mage', read), loadHero('mage', read)])
    expect(first).not.toBeNull()
    expect(second).toBe(first)
    expect(heroModel('mage')).toBe(first)
    expect(read).toHaveBeenCalledOnce()
    expect(read).toHaveBeenCalledWith('/models/e-hero-mage.glb')
    expect(heroModel('sword')).toBeNull()
  })

  test('un échec laisse le cylindre, et la demande suivante réessaie', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await loadHero('archer', () => Promise.reject(new Error('hors ligne')))).toBeNull()
    expect(heroModel('archer')).toBeNull()
    expect(await loadHero('archer', readModel)).not.toBeNull()
  })

  test('matériaux légers du jeu, et le modèle reste dessiné même animé hors de sa boîte', () => {
    models.sword.root.traverse((object) => {
      if (!(object as Mesh).isMesh) return
      expect((object as Mesh).material).toBeInstanceOf(MeshLambertMaterial)
      expect(object.frustumCulled).toBe(false)
    })
  })

  test('chaque scène a sa copie : squelette et matériaux à elle', () => {
    const a = instantiateHero(models.sword)
    const b = instantiateHero(models.sword)
    const skinned = (root: Object3D) => {
      let found: SkinnedMesh | undefined
      root.traverse((o) => (found ??= o instanceof SkinnedMesh ? o : undefined))
      return found!
    }
    expect(skinned(a.root).skeleton).not.toBe(skinned(b.root).skeleton)
    expect(skinned(a.root).material).not.toBe(skinned(b.root).material)
    expect(skinned(a.root).geometry).toBe(skinned(b.root).geometry)
  })
})

describe('héros dans la scène', () => {
  test('avec son modèle, le héros animé remplace le cylindre, à la taille du jeu, avec son ombre', () => {
    const refs = buildRoomScene(room, 'archer', null, models.archer)
    expect(refs.heroBody).toBeNull()
    expect(refs.heroView).not.toBeNull()
    expect(refs.hero.getObjectByName('hero-shadow')).toBeDefined()
    const state = createRaid(room, 1, 'archer')
    updateRoomScene(refs, state, still(state), 1, 0)
    const top = height(refs.hero)
    expect(top).toBeGreaterThan(HERO_HEIGHT * 0.8)
    expect(top).toBeLessThan(HERO_HEIGHT)
    disposeRoomScene(refs)
  })

  test('sans modèle, le cylindre ; il est remplacé dès que le modèle arrive', () => {
    const refs = buildRoomScene(room, 'mage')
    expect(refs.heroBody).not.toBeNull()
    expect(refs.heroView).toBeNull()
    attachHeroModel(refs, models.mage)
    expect(refs.heroBody).toBeNull()
    expect(refs.hero.children.some((child) => child instanceof SkinnedMesh || child.getObjectByProperty('isSkinnedMesh', true))).toBe(true)
  })

  test('le héros suit la position interpolée, comme le cylindre', () => {
    const refs = buildRoomScene(room, 'sword', null, models.sword)
    const state = createRaid(room, 1, 'sword')
    const prev = { x: state.hero.x - UNIT / 2, y: state.hero.y }
    updateRoomScene(refs, state, prev, 0.5, 0.016)
    expect(refs.hero.position.x).toBeCloseTo((state.hero.x - UNIT / 4) / UNIT)
    expect(refs.hero.position.z).toBeCloseTo(state.hero.y / UNIT)
  })

  test('les effets ne déforment pas le héros animé (il a ses propres animations)', () => {
    const refs = buildRoomScene(room, 'sword', null, models.sword)
    const effects = new RaidEffects(document.createElement('div'), refs, { reducedMotion: () => false })
    const state = createRaid(room, 1, 'sword')
    effects.handle([{ kind: 'hurt', amount: 1 }, { kind: 'defeat' }], state)
    effects.update(400, new PerspectiveCamera())
    expect(refs.hero.scale.y).toBe(1)
    expect(refs.hero.rotation.z).toBe(0)
    effects.dispose()
  })
})

describe('animation selon l’état de la simulation', () => {
  const state = createRaid(room, 1, 'sword')

  test.each([
    ['running', true, 'run'],
    ['running', false, 'idle'],
    ['dead', false, 'death'],
    ['won', true, 'victory'],
    ['timeout', true, 'idle'],
  ] as const)('%s, en mouvement : %s → %s', (status, moving, clip) => {
    expect(heroClip({ ...state, status }, moving)).toBe(clip)
  })

  test('il court quand il avance et s’arrête quand il s’arrête', () => {
    const refs = buildRoomScene(room, 'sword', null, models.sword)
    const view = refs.heroView!
    const raid = createRaid(room, 1, 'sword')
    let prev = still(raid)
    const go = (mx: number) => {
      prev = still(raid)
      step(room, raid, { mx, my: 0, attack: false })
      updateRoomScene(refs, raid, prev, 1, 1 / 30)
    }
    go(0)
    expect(view.clip).toBe('idle')
    go(INPUT_AXIS_MAX)
    expect(view.clip).toBe('run')
    go(0)
    expect(view.clip).toBe('idle')
  })

  test('il se tourne en douceur vers où il va, et pas du tout en pause', () => {
    const view = new HeroView(buildRoomScene(room).hero, instantiateHero(models.sword))
    const raid = createRaid(room, 1, 'sword')
    raid.hero.faceX = INPUT_AXIS_MAX
    raid.hero.faceY = 0
    view.update(raid, still(raid), 0)
    expect(view.facing).toBeCloseTo(facingAngle(1, 0))
    raid.hero.faceX = 0
    raid.hero.faceY = INPUT_AXIS_MAX
    view.update(raid, still(raid), 0)
    expect(view.facing).toBeCloseTo(facingAngle(1, 0))
    view.update(raid, still(raid), 1 / 30)
    const partway = view.facing
    expect(partway).toBeLessThan(facingAngle(1, 0))
    expect(partway).toBeGreaterThan(facingAngle(0, 1))
    for (let i = 0; i < 30; i++) view.update(raid, still(raid), 1 / 30)
    expect(view.facing).toBeCloseTo(facingAngle(0, 1))
  })

  test('touché, il clignote en rouge ; protégé par une compétence, non', () => {
    const refs = buildRoomScene(room, 'sword', null, models.sword)
    const raid = createRaid(room, 1, 'sword')
    const glow = () => {
      let total = 0
      refs.hero.traverse((o) => {
        const material = (o as Mesh).material as MeshLambertMaterial | undefined
        if (material?.isMeshLambertMaterial && !material.name.startsWith('glow:')) total += material.emissive.r
      })
      return total
    }
    raid.tick = 4
    raid.hero.invulnTicks = 10
    updateRoomScene(refs, raid, still(raid), 1, 0)
    expect(glow()).toBeGreaterThan(0)
    raid.hero.invulnFromSkill = true
    updateRoomScene(refs, raid, still(raid), 1, 0)
    expect(glow()).toBe(0)
  })

  test('à la mort, il finit à terre ; sans temps écoulé (pause), rien ne bouge', () => {
    const refs = buildRoomScene(room, 'mage', null, models.mage)
    const raid = createRaid(room, 1, 'mage')
    updateRoomScene(refs, raid, still(raid), 1, 0.5)
    const standing = height(refs.hero)
    raid.status = 'dead'
    updateRoomScene(refs, raid, still(raid), 1, 0)
    expect(height(refs.hero)).toBeCloseTo(standing, 2)
    for (let i = 0; i < 100; i++) updateRoomScene(refs, raid, still(raid), 1, 1 / 30)
    expect(refs.heroView!.clip).toBe('death')
    expect(height(refs.hero)).toBeLessThan(standing * 0.4)
  })
})
