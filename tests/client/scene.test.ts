import { describe, expect, test } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { HERO_IDS, HEROES, TRAP_PERIOD, UNIT, createRaid, demoRoom, emptyModularCastle, parseRoom, step, validateCastle } from '@pylfaur/sim'
import { VIEW_DEPTH, VIEW_MAX_WIDTH, VIEW_MIN_WIDTH, createCamera, fitCamera, fitFollowCamera, followHero, viewWindow } from '../../client/src/scene/camera.ts'
import { COLORS, SKILL_FLASH_TICKS, buildRoomScene, trapLook, updateRoomScene } from '../../client/src/scene/room-scene.ts'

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

describe('château modulable (version 5)', () => {
  const plan = emptyModularCastle([null, 'square', null, null, 'square', 'square', 'square', null, null, 'square', null, null])

  test('la scène couvre la grille de 33 × 19 : un mur par case pleine, le départ et le trésor aux bons endroits', () => {
    const validation = validateCastle(plan)
    if (!validation.ok) throw new Error('plan invalide')
    const modular = validation.room
    const refs = buildRoomScene(modular)
    const walls = modular.walls.filter(Boolean).length
    expect(refs.walls.count).toBe(walls)
    expect(refs.floor.count).toBe(33 * 19 - walls)
    expect(refs.treasure.position.x).toBeCloseTo(15.5)
    expect(refs.treasure.position.z).toBeCloseTo(15.5)
  })

  test('la caméra suit le héros dans la grande salle sans la montrer en entier', () => {
    const { camera, offset } = createCamera(16 / 9)
    followHero(camera, offset, 9.5, 3.5) // départ de la croix
    expect(camera.position.x).toBeCloseTo(9.5 + offset.x)
    expect(camera.position.z).toBeCloseTo(3.5 + offset.z)
    expect(viewWindow(16 / 9).width).toBeLessThan(33) // la fenêtre reste bien plus petite que le château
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
    const normal = refs.heroBody!.material.color.getHex()
    step(room, state, { mx: 0, my: 0, attack: true })
    expect(state.hero.attackCooldown).toBe(HEROES.sword.attack.cooldown)
    updateRoomScene(refs, state, prev, 1)
    expect(refs.heroBody!.material.color.getHex()).not.toBe(normal)
  })
})

describe('trapLook', () => {
  test('actif, avertissement juste avant, inactif entre les deux', () => {
    const trap = { x: 0, y: 0, kind: 'spikes' as const, phase: 0, disabledTicks: 0, spent: false, turnedTicks: 0 }
    expect(trapLook(trap, 10)).toBe('active')
    expect(trapLook(trap, 40)).toBe('inactive')
    expect(trapLook(trap, 55)).toBe('warning')
    expect(trapLook(trap, 60)).toBe('active')
  })
})

describe('trapLook : piège désarmé', () => {
  test('un piège désarmé a son propre aspect, quelle que soit sa phase', () => {
    for (const tick of [10, 40, 55]) expect(trapLook({ x: 0, y: 0, kind: 'spikes' as const, phase: 0, disabledTicks: 5, spent: false, turnedTicks: 0 }, tick)).toBe('disarmed')
  })
})

describe('rendu des héros et des compétences', () => {
  const open = ['##########', '#S......T#', '##########']

  test.each(HERO_IDS)('le héros %s a sa couleur', (hero) => {
    const r = parseRoom(open)
    const state = createRaid(r, 1, hero)
    const refs = buildRoomScene(r, hero)
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.heroBody!.material.color.getHex()).toBe(COLORS.hero[hero])
  })

  test('les trois classes ont trois couleurs différentes', () => {
    expect(new Set(HERO_IDS.map((h) => COLORS.hero[h])).size).toBe(3)
  })

  test('la barrière d’énergie est visible tant qu’elle tient, autour du héros', () => {
    const r = parseRoom(open)
    const state = createRaid(r, 1, 'mage')
    const refs = buildRoomScene(r, 'mage')
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.barrier.visible).toBe(false)
    step(r, state, { mx: 0, my: 0, attack: false, skill: 3 })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.barrier.visible).toBe(true)
    expect(refs.barrier.position.x).toBeCloseTo(refs.hero.position.x)
    state.hero.barrier = 0
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.barrier.visible).toBe(false)
  })

  test('l’éclat d’une compétence apparaît au déclenchement, au rayon de l’effet, puis s’estompe et disparaît', () => {
    const r = parseRoom(['#SBB..T#'])
    const state = createRaid(r, 1, 'sword')
    const refs = buildRoomScene(r, 'sword')
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.flash.visible).toBe(false)
    step(r, state, { mx: 0, my: 0, attack: false, skill: 1 })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.flash.visible).toBe(true)
    expect(refs.flash.scale.x).toBeCloseTo(HEROES.sword.skills[0].fxRadius / UNIT)
    const first = refs.flash.material.opacity
    for (let i = 0; i < 5; i++) step(r, state, { mx: 0, my: 0, attack: false })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.flash.material.opacity).toBeLessThan(first)
    for (let i = 0; i < SKILL_FLASH_TICKS; i++) step(r, state, { mx: 0, my: 0, attack: false })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.flash.visible).toBe(false)
  })

  test('la boule de feu part vers la barricade visée, l’éclat n’apparaît qu’à l’arrivée, sur la cible et pas sur le héros', () => {
    const r = parseRoom(['############', '#S..B.....T#', '############'])
    const state = createRaid(r, 1, 'mage')
    const refs = buildRoomScene(r, 'mage')
    step(r, state, { mx: 0, my: 0, attack: false, skill: 1 })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.fireball.visible).toBe(true)
    expect(refs.flash.visible).toBe(false)
    for (let i = 0; i < 9; i++) step(r, state, { mx: 0, my: 0, attack: false })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.fireball.visible).toBe(false)
    expect(refs.flash.visible).toBe(true)
    expect(refs.flash.position.x).toBeCloseTo(4.5)
    expect(refs.flash.position.z).toBeCloseTo(1.5)
    expect(refs.hero.position.x).toBeCloseTo(1.5)
  })

  test('invulnérable grâce à une compétence : teinte de garde ; invulnérable après un coup : clignotement rouge', () => {
    const r = parseRoom(open)
    const state = createRaid(r, 1, 'sword')
    const refs = buildRoomScene(r, 'sword')
    step(r, state, { mx: 0, my: 0, attack: false, skill: 2 })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.heroBody!.material.color.getHex()).toBe(COLORS.heroGuard)
    state.hero.invulnFromSkill = false
    state.tick = 0
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.heroBody!.material.color.getHex()).toBe(COLORS.heroHurt)
  })

  test('le piège désarmé change de couleur', () => {
    const r = parseRoom(['######', '#S^.T#', '######'])
    const state = createRaid(r, 1, 'archer')
    const refs = buildRoomScene(r, 'archer')
    state.hero.x = 2500
    step(r, state, { mx: 0, my: 0, attack: false, skill: 3 })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.traps[0]?.material.color.getHex()).toBe(COLORS.trap.disarmed)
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

describe('caméra de raid : suit le héros de près', () => {
  const formats: [string, number][] = [['ordinateur 16/9', 16 / 9], ['téléphone en paysage', 19.5 / 9], ['téléphone en portrait', 9 / 19.5], ['carré', 1]]

  test('la fenêtre visible fait 7 cases de profondeur, sa largeur suit l’écran dans des bornes', () => {
    expect(VIEW_DEPTH).toBe(7)
    expect(viewWindow(1.2)).toEqual({ width: 1.2 * 7, height: 7 })
    expect(viewWindow(16 / 9)).toEqual({ width: VIEW_MAX_WIDTH, height: 7 }) // 12,4 plafonné
    expect(viewWindow(3).width).toBe(VIEW_MAX_WIDTH)
    expect(viewWindow(9 / 19.5).width).toBe(VIEW_MIN_WIDTH)
  })

  test.each(formats)('la fenêtre autour du héros tient à l’écran : %s', (_name, aspect) => {
    const { camera, offset } = createCamera(aspect)
    followHero(camera, offset, 20, 15)
    const window = viewWindow(aspect)
    for (const y of [0, 1]) {
      for (const dx of [-window.width / 2, window.width / 2]) {
        for (const dz of [-window.height / 2, window.height / 2]) {
          const p = new Vector3(20 + dx, y, 15 + dz).project(camera)
          expect(Math.abs(p.x), `${dx},${dz}`).toBeLessThanOrEqual(1)
          expect(Math.abs(p.y), `${dx},${dz}`).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  test('le héros reste au centre de l’écran où qu’il aille', () => {
    const { camera, offset } = createCamera(16 / 9)
    for (const [x, z] of [[1.5, 1.5], [8, 6], [15.5, 11.5]] as const) {
      followHero(camera, offset, x, z)
      const p = new Vector3(x, 0, z).project(camera)
      expect(Math.abs(p.x)).toBeLessThan(0.01)
      expect(Math.abs(p.y)).toBeLessThan(0.01)
    }
  })

  test('un point à plus de la moitié de la fenêtre est hors de l’écran : le trésor lointain est caché', () => {
    const { camera, offset } = createCamera(16 / 9)
    followHero(camera, offset, 1.5, 3.5)
    const treasure = new Vector3(15.5, 0.25, 9.5).project(camera)
    expect(Math.abs(treasure.x) > 1 || Math.abs(treasure.y) > 1).toBe(true)
  })

  test('bien plus proche que la vue d’ensemble d’une salle entière', () => {
    const { camera, offset } = createCamera(16 / 9)
    followHero(camera, offset, 8, 6)
    const whole = new PerspectiveCamera(40, 16 / 9)
    const rows = ['#'.repeat(17), '#S' + '.'.repeat(14) + '#', ...Array.from({ length: 9 }, () => '#' + '.'.repeat(15) + '#'), '#' + '.'.repeat(14) + 'T#', '#'.repeat(17)]
    fitCamera(whole, parseRoom(rows), 16 / 9)
    expect(camera.position.distanceTo(new Vector3(8, 0, 6))).toBeLessThan(whole.position.distanceTo(new Vector3(8.5, 0, 6.5)))
  })

  test('changer le format de l’écran refait le cadrage', () => {
    const { camera, offset } = createCamera(16 / 9)
    const wide = offset.length()
    camera.aspect = 9 / 19.5
    const narrow = fitFollowCamera(camera, 9 / 19.5).length()
    expect(narrow).toBeGreaterThan(wide) // un portrait doit reculer pour garder la même largeur utile
  })
})

describe('rendu de chaque piège en jeu', () => {
  const sec = (s: number) => s * 30
  function raid(rows: string[], hero: 'sword' | 'archer' | 'mage' = 'sword') {
    const r = parseRoom(rows)
    const state = createRaid(r, 1, hero)
    for (const t of state.traps) t.phase = 0
    return { r, state, refs: buildRoomScene(r, hero) }
  }

  test('un objet par piège, de la forme de son type', () => {
    const { refs } = raid(['#############', '#S^FGHWVXT###'.padEnd(13, '#'), '#############'])
    expect(refs.traps).toHaveLength(7)
    expect(refs.trapZones.map((z) => z !== null)).toEqual([false, true, false, false, false, false, false])
    const sizes = refs.traps.map((m) => `${m.geometry.parameters.width}x${m.geometry.parameters.height}x${m.geometry.parameters.depth}`)
    expect(new Set(sizes).size).toBeGreaterThanOrEqual(5)
  })

  test('brasier : sa zone 3 × 3 s’annonce, s’allume, puis disparaît', () => {
    const { r, state, refs } = raid(['#########', '#S.F...T#', '#########'])
    const zone = refs.trapZones[0]!
    updateRoomScene(refs, state, state.hero, 1) // tick 0 : actif
    expect(zone.visible).toBe(true)
    expect(zone.material.opacity).toBeGreaterThan(0.3)
    expect(zone.geometry.parameters.width).toBe(3)
    state.tick = sec(1) + 3 // repos
    updateRoomScene(refs, state, state.hero, 1)
    expect(zone.visible).toBe(false)
    state.tick = sec(3) - 4 // avertissement
    updateRoomScene(refs, state, state.hero, 1)
    expect(zone.visible).toBe(true)
    expect(zone.material.opacity).toBeLessThan(0.3)
    expect(r.traps[0]?.kind).toBe('fire')
  })

  test('herse : dressée quand elle est fermée, basse quand elle est ouverte', () => {
    const { state, refs } = raid(['#########', '#S.H...T#', '#########'])
    updateRoomScene(refs, state, state.hero, 1)
    const closed = refs.traps[0]!.scale.y
    state.tick = sec(2)
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.traps[0]!.scale.y).toBeLessThan(closed)
    expect(refs.traps[0]!.material.color.getHex()).toBe(COLORS.gateOpen)
  })

  test('lame : suit sa course d’un côté à l’autre de sa case', () => {
    const { state, refs } = raid(['############', '#S...W....T#', '############'])
    updateRoomScene(refs, state, state.hero, 1)
    const left = refs.traps[0]!.position.x
    state.tick = sec(2)
    updateRoomScene(refs, state, state.hero, 1)
    const right = refs.traps[0]!.position.x
    expect(left).toBeCloseTo(4.5)
    expect(right).toBeCloseTo(6.5)
    expect(refs.traps[0]!.position.z).toBeCloseTo(1.5)
  })

  test('lame verticale : se déplace en profondeur', () => {
    const { state, refs } = raid(['#######', '#.....#', '#..V..#', '#.....#', '#S...T#', '#######'])
    updateRoomScene(refs, state, state.hero, 1)
    const a = refs.traps[0]!.position.z
    state.tick = sec(2)
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.traps[0]!.position.z).toBeCloseTo(a + 2)
    expect(refs.traps[0]!.position.x).toBeCloseTo(3.5)
  })

  test('mine : visible tant qu’elle n’a pas explosé', () => {
    const { state, refs } = raid(['#########', '#S.X...T#', '#########'])
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.traps[0]!.visible).toBe(true)
    state.traps[0]!.spent = true
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.traps[0]!.visible).toBe(false)
  })

  test('piège désarmé : même teinte pour tous les types', () => {
    const { state, refs } = raid(['#############', '#S^FGHWVXT###'.padEnd(13, '#'), '#############'])
    for (const t of state.traps) t.disabledTicks = 30
    updateRoomScene(refs, state, state.hero, 1)
    for (const mesh of refs.traps) expect(mesh.material.color.getHex()).toBe(COLORS.trap.disarmed)
    expect(refs.trapZones[1]!.visible).toBe(false)
  })

  test('toile : même couleur en toute circonstance (toujours active)', () => {
    const { state, refs } = raid(['#########', '#S.G...T#', '#########'])
    const colors = new Set<number>()
    for (const tick of [0, 20, 50, 80]) {
      state.tick = tick
      updateRoomScene(refs, state, state.hero, 1)
      colors.add(refs.traps[0]!.material.color.getHex())
    }
    expect(colors.size).toBe(1)
  })
})
