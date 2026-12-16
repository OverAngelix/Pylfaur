// Le héros animé dans les scènes du jeu, avec les vrais fichiers (sans navigateur ni WebGL).
import { MeshLambertMaterial, PerspectiveCamera, SkinnedMesh, Vector3 } from 'three'
import type { Mesh, Object3D } from 'three'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { HEROES, HERO_IDS, IDLE_INPUT, INPUT_AXIS_MAX, TICK_RATE, TRAP_INVULN_TICKS, UNIT, createRaid, demoRoom, parseRoom, step } from '@pylfaur/sim'
import type { HeroId, RaidState } from '@pylfaur/sim'
import { RaidEffects } from '../../client/src/scene/effects.ts'
import { forgetHeroes, heroModel, heroUrl, instantiateHero, loadHero, parseHeroModel } from '../../client/src/scene/hero-models.ts'
import type { HeroModel } from '../../client/src/scene/hero-models.ts'
import {
  BLINK_VANISH_SECONDS, HERO_HEIGHT, HeroView, blinkOrigin, currentAction, facingAngle, heroClip, heroFacing, heroLayers, partOf, upperBones,
} from '../../client/src/scene/hero-view.ts'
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

// Un état juste après qu'une action a eu lieu au tick `at` (la simulation a avancé d'un tick depuis).
function after(hero: HeroId, ticks: number, set: (state: RaidState) => void): RaidState {
  const state = createRaid(room, 1, hero)
  state.tick = 100 + ticks
  set(state)
  return state
}
const skill = (n: number) => (state: RaidState) => {
  state.hero.fxSkill = n
  state.hero.fxTick = 99
}

// Un archer qui équipe cette compétence à débloquer, juste après l'avoir lancée.
const unlocked = (slot: 0 | 1 | 2, option: number) => {
  const slots: [number, number, number] = [0, 0, 0]
  slots[slot] = option
  const state = createRaid(room, 1, 'archer', { slots, talents: [] })
  state.tick = 101
  state.hero.fxSkill = slot + 1
  state.hero.fxTick = 99
  return state
}

describe('gestes des compétences de l’archer', () => {
  test.each([
    ['retreat', 0, 1], ['camouflage', 0, 2], ['bind', 1, 1], ['thunder', 1, 2], ['huntertrap', 2, 1], ['poison', 2, 2],
  ] as const)('%s a son propre clip, avec celui de son emplacement en secours', (id, slot, option) => {
    const action = currentAction(unlocked(slot, option))!
    expect(action.clip).toBe(id)
    expect(action.fallback).toBe(`skill${slot + 1}`)
    expect(models.archer.clips.map((c) => c.name)).toContain(id)
  })

  test('les compétences de base gardent le clip de leur emplacement, sans secours', () => {
    for (const slot of [0, 1, 2] as const) {
      const action = currentAction(unlocked(slot, 0))!
      expect(action.clip).toBe(`skill${slot + 1}`)
      expect(action.fallback).toBeUndefined()
    }
  })

  test('les couches portent le secours ; en courant, seul le haut du corps joue les gestes qui s’y prêtent', () => {
    const still = heroLayers(unlocked(0, 1), false)
    expect(still).toHaveLength(1)
    expect(still[0]).toMatchObject({ clip: 'retreat', fallback: 'skill1', part: 'full' })
    // Un tir se joue sur le haut du corps ; un bond ou un accroupissement prend tout le corps.
    expect(heroLayers(unlocked(1, 1), true).map((l) => [l.clip, l.part])).toEqual([['run', 'lower'], ['bind', 'upper']])
    expect(heroLayers(unlocked(0, 2), true).map((l) => [l.clip, l.part])).toEqual([['camouflage', 'full']])
  })

  test('la décoche de la foudre tombe juste après l’appui', () => {
    const state = unlocked(1, 2)
    const layers = heroLayers(state, false)
    // Au début du geste, le clip est déjà près de la corde tendue (0,45 s) : la flèche part presque aussitôt.
    expect(layers[0]!.time).toBeCloseTo(0.45, 1)
  })

  test('le geste prend fin : retour à l’attente après sa durée', () => {
    const state = unlocked(2, 1)
    state.tick = 99 + 1 + 60
    expect(currentAction(state)).toBeNull()
  })

  test('un modèle d’avant les gestes joue le clip de l’emplacement à la place', () => {
    const model = instantiateHero(models.archer)
    const old = { ...model, clips: model.clips.filter((c) => !['retreat', 'camouflage', 'bind', 'thunder', 'huntertrap', 'poison'].includes(c.name)) }
    const view = new HeroView(buildRoomScene(room, 'archer').hero, old)
    view.update(unlocked(0, 1), still(unlocked(0, 1)), 0.016)
    expect(view.shown[0]).toMatchObject({ clip: 'retreat', fallback: 'skill1' })
    // Rien ne plante, et une action est bien jouée (le clip de secours).
    expect(() => view.update(unlocked(0, 1), still(unlocked(0, 1)), 0.016)).not.toThrow()
    view.dispose()
  })

  test('le camouflage rend le héros modélisé translucide, puis plein', () => {
    const view = new HeroView(buildRoomScene(room, 'archer').hero, instantiateHero(models.archer))
    const opacities = () => {
      const found: number[] = []
      view.body.traverse((o) => {
        if ((o as Mesh).isMesh) {
          const material = (o as Mesh).material as MeshLambertMaterial
          if (material.isMeshLambertMaterial && !material.name.startsWith('glow:')) found.push(material.opacity)
        }
      })
      return found
    }
    const state = createRaid(room, 1, 'archer')
    view.update(state, still(state), 0.016)
    expect(opacities().every((o) => o === 1)).toBe(true)
    state.hero.camoTicks = 40
    view.update(state, still(state), 0.016)
    expect(opacities().every((o) => o < 0.5)).toBe(true)
    state.hero.camoTicks = 0
    view.update(state, still(state), 0.016)
    expect(opacities().every((o) => o === 1)).toBe(true)
    view.dispose()
  })
})

describe('attaques et compétences', () => {
  test('l’attaque se joue pendant sa recharge, sur tout le corps à l’arrêt, sur le haut du corps en courant', () => {
    const cooldown = HEROES.sword.attack.cooldown
    const attacking = after('sword', 1, (s) => (s.hero.attackCooldown = cooldown))
    expect(heroLayers(attacking, false)).toEqual([{ clip: 'attack', part: 'full', time: expect.any(Number), start: 100 }])
    expect(heroLayers(attacking, true).map((l) => `${l.clip}:${l.part}`)).toEqual(['run:lower', 'attack:upper'])
    const later = after('sword', 6, (s) => (s.hero.attackCooldown = cooldown - 5))
    expect(heroLayers(later, false)[0]!.time!).toBeGreaterThan(heroLayers(attacking, false)[0]!.time!)
    expect(heroLayers(after('sword', 1, () => {}), false)).toEqual([{ clip: 'idle', part: 'full' }])
  })

  test.each(HERO_IDS)('%s : chaque compétence a son clip, le temps de son geste', (hero) => {
    for (const n of [1, 2, 3]) {
      expect(heroClip(after(hero, 1, skill(n)), false)).toBe(`skill${n}`)
      // Fini au bout de quelques secondes : retour à l'attente.
      expect(heroClip(after(hero, 3 * TICK_RATE, skill(n)), false)).toBe('idle')
    }
  })

  test('les gestes qui déplacent (tourbillon, roulade, charge, éclair) restent sur tout le corps en courant', () => {
    for (const [hero, n] of [['sword', 1], ['sword', 3], ['archer', 1], ['mage', 2]] as const) {
      expect(heroLayers(after(hero, 1, skill(n)), true)).toHaveLength(1)
    }
    expect(heroLayers(after('mage', 1, skill(1)), true)).toHaveLength(2)
  })

  test('désamorçage : à genoux puis directement relevé, sans les secondes du milieu', () => {
    const at = (ticks: number) => heroLayers(after('archer', ticks, skill(3)), false)[0]!.time!
    expect(at(0)).toBe(0)
    expect(at(0.7 * TICK_RATE)).toBeCloseTo(1, 1)
    expect(at(0.75 * TICK_RATE)).toBeGreaterThan(4.35)
  })

  test('coup reçu : le recul, puis retour, sauf protégé par une compétence', () => {
    const hit = after('mage', 1, (s) => (s.hero.invulnTicks = TRAP_INVULN_TICKS))
    expect(heroClip(hit, false)).toBe('hurt')
    expect(heroClip(after('mage', 12, (s) => (s.hero.invulnTicks = TRAP_INVULN_TICKS - 11)), false)).toBe('idle')
    expect(heroClip(after('mage', 1, (s) => ((s.hero.invulnTicks = 10), (s.hero.invulnFromSkill = true))), false)).toBe('idle')
  })

  test('éclair : la mage reste au départ le temps de rétrécir, puis apparaît à l’arrivée', () => {
    const blink = (ticks: number) =>
      after('mage', ticks, (s) => {
        skill(2)(s)
        s.hero.fxX = 1500
        s.hero.fxY = 1500
        s.hero.x = 5500
      })
    expect(blinkOrigin(blink(1))).toEqual({ x: 1500, y: 1500 })
    expect(blinkOrigin(blink(1 + Math.ceil(BLINK_VANISH_SECONDS * TICK_RATE)))).toBeNull()
    expect(blinkOrigin(after('mage', 1, skill(1)))).toBeNull()
    const refs = buildRoomScene(room, 'mage', null, models.mage)
    updateRoomScene(refs, blink(1), { x: 5500, y: 1500 }, 1, 0)
    expect(refs.hero.position.x).toBeCloseTo(1.5)
  })

  test('l’archer et la mage visent leur cible ; l’épéiste frappe devant lui', () => {
    const shot = (hero: HeroId) =>
      after(hero, 1, (s) => {
        s.hero.attackCooldown = HEROES[hero].attack.cooldown
        Object.assign(s.hero, { shotTick: 100, shotFromX: 1000, shotFromY: 1000, shotToX: 1000, shotToY: 4000, faceX: INPUT_AXIS_MAX, faceY: 0 })
      })
    expect(heroFacing(shot('archer'))).toBeCloseTo(facingAngle(0, 1))
    expect(heroFacing(shot('mage'))).toBeCloseTo(facingAngle(0, 1))
    expect(heroFacing(shot('sword'))).toBeCloseTo(facingAngle(1, 0))
    const fireball = after('mage', 1, (s) => {
      skill(1)(s)
      Object.assign(s.hero, { fxFromX: 1000, fxFromY: 1000, fxX: 0, fxY: 1000 })
    })
    expect(heroFacing(fireball)).toBeCloseTo(facingAngle(-1, 0))
    expect(currentAction(fireball)?.clip).toBe('skill1')
  })

  test('le haut du corps ne touche pas aux jambes, les jambes pas aux bras', () => {
    const upper = upperBones(models.sword.root)
    expect(upper.has('hand_r')).toBe(true)
    expect(upper.has('thigh_l')).toBe(false)
    const clip = models.sword.clips.find((c) => c.name === 'attack')!
    const names = (part: 'upper' | 'lower') => partOf(clip, part, upper).tracks.map((t) => t.name.split('.')[0]!)
    expect(names('upper')).toContain('upperarm_r')
    expect(names('upper')).not.toContain('thigh_r')
    expect(names('lower')).toContain('thigh_r')
    expect(names('lower')).not.toContain('upperarm_r')
  })

  test('deux attaques de suite : la seconde repart du début, en fondu depuis la première', () => {
    const view = new HeroView(buildRoomScene(room).hero, instantiateHero(models.sword))
    const cooldown = HEROES.sword.attack.cooldown
    const first0 = after('sword', cooldown, (s) => (s.hero.attackCooldown = 1))
    view.update(first0, still(first0), 1 / 30)
    const first = view.shown[0]!
    const second = after('sword', cooldown + 1, (s) => {
      s.hero.attackCooldown = cooldown
      s.tick = 100 + cooldown + 1
    })
    view.update(second, still(second), 1 / 30)
    expect(view.shown[0]!.start).not.toBe(first.start)
    expect(view.shown[0]!.time!).toBeLessThan(first.time!)
  })

  test('tourbillon dans la scène : l’épéiste décolle du sol au milieu du geste', () => {
    const refs = buildRoomScene(room, 'sword', null, models.sword)
    const feet = (ticks: number) => {
      const state = after('sword', ticks, skill(1))
      updateRoomScene(refs, state, still(state), 1, 0)
      refs.hero.updateMatrixWorld(true)
      return Math.min(...['foot_l', 'foot_r'].map((n) => refs.hero.getObjectByName(n)!.getWorldPosition(new Vector3()).y))
    }
    const grounded = feet(1)
    // Sommet du saut : un peu moins d'une demi-seconde après le début.
    expect(feet(12)).toBeGreaterThan(grounded + 0.1)
    expect(feet(30)).toBeCloseTo(grounded, 2)
  })
})

describe('tirs', () => {
  // Dans les deux clips, le projectile quitte la main à l'image 20 (la flèche décochée, la boule lancée).
  test.each(['archer', 'mage'] as const)('%s : le geste lâche son tir aussitôt, quand le projectile part', (hero) => {
    const release = 20 / 30
    const at = (ticks: number) =>
      heroLayers(after(hero, ticks, (s) => (s.hero.attackCooldown = HEROES[hero].attack.cooldown - ticks + 1)), false)[0]!.time!
    expect(at(1)).toBeLessThan(release)
    expect(at(4)).toBeGreaterThan(release)
  })
})

describe('tir dans le vide', () => {
  test.each(['archer', 'mage'] as const)('%s sans cible : le trait part quand même devant lui et s’arrête au mur', (hero) => {
    const walled = parseRoom(['#######', '#S...T#', '#######'])
    const refs = buildRoomScene(walled, hero)
    const state = createRaid(walled, 1, hero)
    const mesh = hero === 'archer' ? refs.shot.arrow : refs.shot.bolt
    step(walled, state, { mx: 0, my: 0, attack: true })
    expect(state.hero.shotTick).toBe(-1)
    const xs: number[] = []
    for (let i = 0; i < 20; i++) {
      updateRoomScene(refs, state, still(state), 0.5, 1 / 30)
      if (mesh.visible) xs.push(mesh.position.x)
      step(walled, state, IDLE_INPUT)
    }
    expect(xs.length).toBeGreaterThan(2)
    expect(xs[1]!).toBeGreaterThan(xs[0]!)
    // Le mur de droite est à x = 6 : le trait ne le traverse pas.
    expect(Math.max(...xs)).toBeLessThan(6)
  })
})
