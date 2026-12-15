import { describe, expect, test } from 'vitest'
import {
  GUARDIANS, HEROES, HERO_SKILLS, REPLAY_VERSION, TICK_RATE, UNIT, applyBuild, createInputRecorder, createRaid, hashState, isSealed, parseRoom, runRaid, skillOptions,
  step, stunGuardian, talentNode, validateBuild,
} from '@pylfaur/sim'
import type { GuardianKind, HeroBuild, RaidInput, RaidState, Room } from '@pylfaur/sim'
import { IDLE, newRaid, runTicks } from './helpers.ts'

const tiles = (x: number) => x * UNIT + UNIT / 2
const skill = (n: number): RaidInput => ({ mx: 0, my: 0, attack: false, skill: n })
const ATTACK: RaidInput = { mx: 0, my: 0, attack: true }
const sec = (s: number) => s * TICK_RATE
// Salle de 13 cases de large : départ en (1,1), trésor en (13,3) ; la rangée du milieu (y = 2) reçoit `row`.
const HALL = (row: string) => ['###############', '#S............#', `#${row.padEnd(13, '.')}#`, '#............T#', '###############']
const char = (kind: GuardianKind) => GUARDIANS[kind].char

const build = (talents: string[], slots: [number, number, number]): HeroBuild => ({ slots, talents })
const RETREAT = build(['roll.cd', 'roll.p1', 'retreat'], [1, 0, 0])
const CAMOUFLAGE = build(['roll.cd', 'roll.p1', 'roll.p2', 'roll.nB', 'camouflage'], [2, 0, 0])
const BIND = build(['volley.cd', 'volley.p1', 'bind'], [0, 1, 0])
const THUNDER = build(['volley.cd', 'volley.p1', 'volley.p2', 'volley.nB', 'thunder'], [0, 2, 0])
const HUNTERTRAP = build(['disarm.cd', 'disarm.p1', 'huntertrap'], [0, 0, 1])
const POISON = build(['disarm.cd', 'disarm.p1', 'disarm.p2', 'disarm.nB', 'poison'], [0, 0, 2])

// L'archer avec ce build, dans cette salle ; chaque gardien est étourdi longtemps pour rester en place.
function archer(rows: string[], b: HeroBuild, seed = 1) {
  const raid = newRaid(rows, seed, 'archer', b)
  for (const g of raid.state.guardians) stunGuardian(g, 100_000)
  return raid
}
const place = (state: RaidState, x: number, y: number) => {
  state.hero.x = tiles(x)
  state.hero.y = tiles(y)
}

describe('les six compétences de l’archer : catalogue et arbre', () => {
  test('chaque emplacement a trois compétences : la base, puis les deux à débloquer', () => {
    expect([0, 1, 2].map((slot) => skillOptions('archer', slot as 0 | 1 | 2).map((s) => s.id))).toEqual([
      ['roll', 'retreat', 'camouflage'], ['volley', 'bind', 'thunder'], ['disarm', 'huntertrap', 'poison'],
    ])
  })

  test('les six nœuds de déblocage ne sont plus scellés, et on y arrive par des nœuds actifs', () => {
    for (const id of ['retreat', 'camouflage', 'bind', 'thunder', 'huntertrap', 'poison']) expect(isSealed('archer', talentNode('archer', id)!), id).toBe(false)
    for (const b of [RETREAT, CAMOUFLAGE, BIND, THUNDER, HUNTERTRAP, POISON]) expect(validateBuild('archer', b, 50).ok, JSON.stringify(b)).toBe(true)
  })

  test('les deux autres héros n’ont pas encore de compétence à débloquer', () => {
    expect(HERO_SKILLS.sword.every((options) => options.length === 1)).toBe(true)
    expect(HERO_SKILLS.mage.every((options) => options.length === 1)).toBe(true)
  })

  test('équipée, la compétence prend la place de celle de base ; les bonus des autres dorment', () => {
    const def = applyBuild(HEROES.archer, build(['roll.cd', 'roll.p1', 'retreat', 'retreat.cd'], [1, 0, 0]))
    expect(def.skills[0].id).toBe('retreat')
    expect(def.skills[0].cooldown).toBe(Math.floor((HEROES.archer.skills[0].cooldown * 0 + 8 * TICK_RATE * 95) / 100))
    const base = applyBuild(HEROES.archer, build(['roll.cd', 'roll.p1', 'retreat', 'retreat.cd'], [0, 0, 0]))
    expect(base.skills[0].id).toBe('roll')
    expect(base.skills[0].cooldown).toBe(Math.floor((HEROES.archer.skills[0].cooldown * 95) / 100))
  })

  test('la Salve de base n’a pas bougé : son réglage se fait à l’étape d’équilibrage', () => {
    const volley = HEROES.archer.skills[1]
    expect(volley.effect.type === 'volley' && volley.effect.damage).toBe(1)
    expect(volley.damagePercent).toBeUndefined()
  })
})

describe('Repli : une grosse flèche, puis il recule', () => {
  function retreat(b: HeroBuild = RETREAT) {
    const raid = archer(HALL('......5'), b)
    place(raid.state, 4, 2)
    return { ...raid, g: raid.state.guardians[0]! }
  }

  test('5 dégâts sur la cible la plus proche, puis un recul de 3 cases à l’opposé', () => {
    const { room, state, g } = retreat()
    const x = state.hero.x
    const hp = g.hp
    runTicks(room, state, skill(1), 1)
    expect(hp - g.hp).toBe(50)
    runTicks(room, state, IDLE, 8)
    expect(state.hero.x).toBe(x - 3000)
    expect(state.hero.y).toBe(tiles(2))
    expect(state.hero.skillCooldowns[0]).toBeGreaterThan(0)
  })

  test('sans cible à portée, il ne se passe rien et la compétence ne se recharge pas', () => {
    const { room, state } = retreat()
    place(state, 1, 2)
    const x = state.hero.x
    runTicks(room, state, skill(1), 1)
    runTicks(room, state, IDLE, 8)
    expect(state.hero.x).toBe(x)
    expect(state.hero.skillCooldowns[0]).toBe(0)
  })

  test('le recul s’arrête contre un mur', () => {
    const { room, state } = retreat()
    place(state, 3, 2)
    runTicks(room, state, skill(1), 1)
    runTicks(room, state, IDLE, 8)
    expect(state.hero.x).toBeGreaterThanOrEqual(UNIT)
  })

  test('les bonus de dégâts de la compétence comptent', () => {
    const { room, state, g } = retreat(build(['roll.cd', 'roll.p1', 'retreat', 'retreat.cd', 'retreat.p1'], [1, 0, 0]))
    const hp = g.hp
    runTicks(room, state, skill(1), 1)
    expect(hp - g.hp).toBe(57)
  })

  test('une distance de recul en plus (+0,5 case) : un tick de plus', () => {
    const { room, state } = retreat(build(['roll.cd', 'roll.p1', 'retreat', 'retreat.cd', 'retreat.p2'], [1, 0, 0]))
    place(state, 6, 2)
    const x = state.hero.x
    runTicks(room, state, skill(1), 1)
    runTicks(room, state, IDLE, 10)
    expect(state.hero.x).toBe(x - 3500)
  })
})

describe('Camouflage : les gardiens qui ne t’ont pas vu ne te voient pas', () => {
  function sneak(b: HeroBuild = CAMOUFLAGE) {
    const raid = newRaid(HALL('..1'), 1, 'archer', b)
    return { ...raid, g: raid.state.guardians[0]! }
  }

  test('sans camouflage, un gardien proche remarque le héros tout de suite', () => {
    const { room, state, g } = sneak(build([], [0, 0, 0]))
    runTicks(room, state, IDLE, 1)
    expect(g.alerted).toBe(true)
  })

  test('camouflé, il reste au calme pendant 4 s, puis remarque le héros', () => {
    const { room, state, g } = sneak()
    runTicks(room, state, skill(1), 1)
    expect(state.hero.camoTicks).toBe(sec(4))
    runTicks(room, state, IDLE, sec(4) - 2)
    expect(g.alerted).toBe(false)
    runTicks(room, state, IDLE, 5)
    expect(g.alerted).toBe(true)
  })

  test('un gardien déjà alerté poursuit le héros malgré le camouflage', () => {
    const { room, state, g } = sneak()
    g.alerted = true
    state.hero.x = g.x - 700
    state.hero.y = g.y
    const hp = state.hero.hp
    runTicks(room, state, skill(1), 1)
    runTicks(room, state, IDLE, 5)
    expect(state.hero.hp).toBeLessThan(hp)
  })

  test('un tir brise le camouflage, une roulade non', () => {
    const { room, state } = sneak()
    runTicks(room, state, skill(1), 1)
    expect(state.hero.camoTicks).toBeGreaterThan(0)
    runTicks(room, state, ATTACK, 1)
    expect(state.hero.camoTicks).toBe(0)

    const other = sneak(build(['roll.cd', 'roll.p1', 'roll.p2', 'roll.nB', 'camouflage'], [2, 0, 0]))
    runTicks(other.room, other.state, skill(1), 1)
    expect(other.state.hero.camoTicks).toBeGreaterThan(0)
    // Un tir dans le vide ne casse rien : sans cible, pas de flèche.
    other.state.guardians[0]!.hp = 0
    runTicks(other.room, other.state, ATTACK, 3)
    expect(other.state.hero.camoTicks).toBeGreaterThan(0)
  })

  test('la durée gagne 0,5 s par bonus', () => {
    const { room, state } = sneak(build(['roll.cd', 'roll.p1', 'roll.p2', 'roll.nB', 'camouflage', 'camouflage.p1', 'camouflage.p2'], [2, 0, 0]))
    runTicks(room, state, skill(1), 1)
    expect(state.hero.camoTicks).toBe(sec(5))
  })
})

describe('Flèche entravante : les prochaines flèches immobilisent', () => {
  function bound(b: HeroBuild = BIND) {
    const raid = newRaid(HALL('....5'), 1, 'archer', b)
    const g = raid.state.guardians[0]!
    stunGuardian(g, 100_000)
    place(raid.state, 2, 2)
    return { ...raid, g }
  }

  test('la compétence donne 5 flèches, même sans cible', () => {
    const { room, state } = bound()
    runTicks(room, state, skill(2), 1)
    expect([state.hero.bindArrows, state.hero.bindRoot]).toEqual([5, sec(1)])
  })

  test('chaque flèche immobilise sa cible 1 s ; la sixième ne le fait plus', () => {
    const { room, state, g } = bound()
    runTicks(room, state, skill(2), 1)
    for (let i = 0; i < 5; i++) {
      g.rootTicks = 0
      runTicks(room, state, ATTACK, 1)
      expect(g.rootTicks, `flèche ${i + 1}`).toBeGreaterThanOrEqual(sec(1) - 1)
      expect(state.hero.bindArrows).toBe(4 - i)
      runTicks(room, state, IDLE, 20)
    }
    g.rootTicks = 0
    runTicks(room, state, ATTACK, 1)
    expect(g.rootTicks).toBe(0)
  })

  test('relancer la compétence remet le compte à 5 au lieu de l’ajouter', () => {
    const { room, state } = bound()
    runTicks(room, state, skill(2), 1)
    state.hero.bindArrows = 2
    state.hero.skillCooldowns[1] = 0
    runTicks(room, state, skill(2), 1)
    expect(state.hero.bindArrows).toBe(5)
  })

  test('des flèches et une immobilisation plus longue avec l’arbre', () => {
    const { room, state } = bound(build(['volley.cd', 'volley.p1', 'bind', 'bind.cd', 'bind.p1', 'bind.p2'], [0, 1, 0]))
    runTicks(room, state, skill(2), 1)
    expect([state.hero.bindArrows, state.hero.bindRoot]).toEqual([6, sec(1) + 6])
  })
})

describe('Colère de foudre : une flèche à travers la salle', () => {
  function bolt(row: string, b: HeroBuild = THUNDER) {
    const raid = archer(HALL(row), b)
    place(raid.state, 1, 2)
    return raid
  }
  const chiefs = (row: string) => bolt(row, THUNDER)

  test('10 dégâts à chaque gardien sur la ligne, loin ou près', () => {
    const { room, state } = chiefs('..5..5..5')
    const hp = state.guardians.map((g) => g.hp)
    runTicks(room, state, skill(2), 1)
    expect(state.guardians.map((g, i) => (hp[i] as number) - g.hp)).toEqual([100, 100, 100])
    expect(state.hero.skillCooldowns[1]).toBeGreaterThan(sec(28))
  })

  test('un gardien à côté de la ligne n’est pas touché', () => {
    const { room, state } = chiefs('..5..5')
    state.guardians[1]!.y = tiles(3)
    const hp = state.guardians[1]!.hp
    runTicks(room, state, skill(2), 1)
    expect(state.guardians[1]!.hp).toBe(hp)
    expect(state.guardians[0]!.hp).toBeLessThan(GUARDIANS.chief.hp)
  })

  test('la flèche s’arrête au premier mur', () => {
    const { room, state } = chiefs('..5.#..5')
    runTicks(room, state, skill(2), 1)
    expect(state.guardians[0]!.hp).toBeLessThan(GUARDIANS.chief.hp)
    expect(state.guardians[1]!.hp).toBe(GUARDIANS.chief.hp)
  })

  test('sans gardien sur la ligne, elle ne part pas et ne se recharge pas', () => {
    const { room, state } = chiefs('..5')
    state.guardians[0]!.y = tiles(3)
    runTicks(room, state, skill(2), 1)
    expect(state.hero.skillCooldowns[1]).toBe(0)
  })

  test('elle part dans la direction du regard', () => {
    const raid = archer(['#######', '#S....#', '#..5..#', '#.....#', '#.....#', '#....T#', '#######'], THUNDER)
    place(raid.state, 3, 5)
    raid.state.hero.faceX = 0
    raid.state.hero.faceY = -127
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.guardians[0]!.hp).toBeLessThan(GUARDIANS.chief.hp)
    // Et pas vers la droite : le gardien n'est pas sur cette ligne.
    const other = archer(['#######', '#S....#', '#..5..#', '#.....#', '#.....#', '#....T#', '#######'], THUNDER)
    place(other.state, 3, 5)
    runTicks(other.room, other.state, skill(2), 1)
    expect(other.state.guardians[0]!.hp).toBe(GUARDIANS.chief.hp)
  })

  test('un bonus de dégâts s’ajoute', () => {
    const plus = build([...THUNDER.talents, 'thunder.cd', 'thunder.p1'], [0, 2, 0])
    const { room, state } = bolt('..5', plus)
    const hp = state.guardians[0]!.hp
    runTicks(room, state, skill(2), 1)
    expect(hp - state.guardians[0]!.hp).toBe(115)
  })
})

describe('Piège de chasseur : des pièges dans la pièce', () => {
  function traps(b: HeroBuild = HUNTERTRAP, rows = HALL('.....5'), seed = 1) {
    const raid = archer(rows, b, seed)
    place(raid.state, 2, 2)
    return raid
  }
  const spots = (state: RaidState) => state.zones.map((z) => `${Math.floor(z.x / UNIT)},${Math.floor(z.y / UNIT)}`)

  test('trois pièges sur des cases libres de la pièce du héros', () => {
    const { room, state } = traps()
    runTicks(room, state, skill(3), 1)
    expect(state.zones).toHaveLength(3)
    expect(new Set(spots(state)).size).toBe(3)
    for (const z of state.zones) {
      expect(z).toMatchObject({ trap: true, damage: 5, slow: sec(3) })
      expect(Math.floor(z.x / UNIT)).toBeGreaterThanOrEqual(1)
      expect(Math.floor(z.x / UNIT)).toBeLessThanOrEqual(7)
      expect(z.ticks).toBeLessThanOrEqual(sec(10))
    }
    expect(state.hero.skillCooldowns[2]).toBeGreaterThan(0)
  })

  test('jamais sur le départ, le trésor, un piège ou une barricade', () => {
    const rows = ['###############', '#S.^^B.^......#', '#..^^..^......#', '#..^^B.^.....T#', '###############']
    for (let seed = 1; seed <= 30; seed++) {
      const { room, state } = traps(build(['disarm.cd', 'disarm.p1', 'huntertrap', 'huntertrap.cd', 'huntertrap.p1', 'huntertrap.nA'], [0, 0, 1]), rows, seed)
      runTicks(room, state, skill(3), 1)
      for (const spot of spots(state)) expect(['1,1', '4,1', '4,3', '3,1', '3,2', '3,3', '7,1', '7,2', '7,3'], spot).not.toContain(spot)
    }
  })

  test('même graine, mêmes cases ; une autre graine peut en choisir d’autres', () => {
    const a = traps(HUNTERTRAP, HALL(''), 5)
    const b = traps(HUNTERTRAP, HALL(''), 5)
    const c = traps(HUNTERTRAP, HALL(''), 6)
    for (const r of [a, b, c]) runTicks(r.room, r.state, skill(3), 1)
    expect(spots(a.state)).toEqual(spots(b.state))
    expect(spots(a.state)).not.toEqual(spots(c.state))
  })

  test('un gardien qui marche sur un piège est blessé, ralenti, et le piège disparaît', () => {
    const { room, state } = traps(HUNTERTRAP, HALL('....5'))
    const g = state.guardians[0]!
    runTicks(room, state, skill(3), 1)
    const zone = state.zones[0]!
    g.x = zone.x
    g.y = zone.y
    const hp = g.hp
    runTicks(room, state, IDLE, 1)
    expect(hp - g.hp).toBe(50)
    expect(g.slowTicks).toBeGreaterThan(0)
    expect(state.zones).toHaveLength(2)
  })

  test('plus de pièges, plus de dégâts et plus de durée avec l’arbre', () => {
    const rich = build(['disarm.cd', 'disarm.p1', 'huntertrap', 'huntertrap.cd', 'huntertrap.p1', 'huntertrap.nA', 'huntertrap.s1', 'huntertrap.p2'], [0, 0, 1])
    const { room, state } = traps(rich, HALL(''))
    runTicks(room, state, skill(3), 1)
    expect(state.zones).toHaveLength(6)
    expect(state.zones[0]!.ticks).toBeGreaterThan(sec(11))
    expect(state.zones[0]!.damagePercent).toBe(20)
  })

  test('une pièce sans case libre : rien n’est posé', () => {
    const raid = archer(['####', '#ST#', '####'], HUNTERTRAP)
    runTicks(raid.room, raid.state, skill(3), 1)
    expect(raid.state.zones).toHaveLength(0)
    expect(raid.state.hero.skillCooldowns[2]).toBe(0)
  })
})

describe('Flèche de poison : des dégâts sur la durée, sur les plus proches', () => {
  function toxic(row: string, b: HeroBuild = POISON) {
    const raid = archer(HALL(row), b)
    place(raid.state, 1, 2)
    return raid
  }

  test('les trois gardiens les plus proches sont empoisonnés : 1 dégât par seconde pendant 4 s', () => {
    const { room, state } = toxic('.5.5.5.....5')
    runTicks(room, state, skill(3), 1)
    const poisoned = state.guardians.filter((g) => g.poisonTicks > 0)
    expect(poisoned).toHaveLength(3)
    expect(state.guardians[3]!.poisonTicks).toBe(0)
    expect(poisoned.every((g) => g.poisonTenths === 10 && g.alerted)).toBe(true)
    const hp = state.guardians[0]!.hp
    runTicks(room, state, IDLE, sec(4))
    expect(hp - state.guardians[0]!.hp).toBe(40)
  })

  test('hors de portée ou derrière un mur, personne n’est touché ; sans cible, pas de recharge', () => {
    const { room, state } = toxic('..5.#.5.....5')
    runTicks(room, state, skill(3), 1)
    expect(state.guardians[0]!.poisonTicks).toBeGreaterThan(0)
    expect(state.guardians[1]!.poisonTicks).toBe(0)
    expect(state.guardians[2]!.poisonTicks).toBe(0)
    const none = toxic('.........5')
    runTicks(none.room, none.state, skill(3), 1)
    expect(none.state.hero.skillCooldowns[2]).toBe(0)
  })

  test('plus de flèches, plus de poison et plus de durée avec l’arbre', () => {
    const rich = build([...POISON.talents, 'poison.cd', 'poison.p1', 'poison.s1', 'poison.p2'], [0, 0, 2])
    const { room, state } = toxic('.5555', rich)
    runTicks(room, state, skill(3), 1)
    expect(state.guardians.filter((g) => g.poisonTicks > 0)).toHaveLength(4)
    // Le décompte du tick de lancement est déjà passé.
    expect(state.guardians[0]!.poisonTicks).toBe(sec(5) - 1)
    expect(state.guardians[0]!.poisonTenths).toBe(12)
  })

  test('le poison ne casse pas un camouflage : il le brise comme un tir', () => {
    const { room, state } = toxic('..5')
    state.hero.camoTicks = 100
    runTicks(room, state, skill(3), 1)
    expect(state.hero.camoTicks).toBe(0)
  })
})

describe('les compétences de l’archer dans un raid rejoué', () => {
  function recordedRaid(b: HeroBuild, script: (tick: number) => RaidInput) {
    const rows = ['###############', '#S............#', '#..5....1...2.#', '#.....3......T#', '###############']
    const room: Room = parseRoom(rows)
    const state = createRaid(room, 11, 'archer', b)
    const rec = createInputRecorder()
    while (state.status === 'running' && state.tick < 900) {
      const input = script(state.tick)
      rec.record(state.tick, input)
      step(room, state, input)
    }
    return { room, state, replay: { version: REPLAY_VERSION, hero: 'archer' as const, seed: 11, build: b, inputs: rec.changes() } }
  }

  test.each([
    ['Repli', RETREAT, 1], ['Camouflage', CAMOUFLAGE, 1], ['Flèche entravante', BIND, 2], ['Colère de foudre', THUNDER, 3], ['Piège de chasseur', HUNTERTRAP, 3], ['Flèche de poison', POISON, 3],
  ] as [string, HeroBuild, number][])('%s : le serveur rejoue la même partie, empreinte comprise', (_name, b, slot) => {
    const script = (tick: number): RaidInput => {
      if (tick % 90 === 10) return { mx: 0, my: 0, attack: false, skill: slot }
      if (tick % 3 === 0) return { mx: 100, my: 40, attack: true }
      return { mx: -60, my: 80, attack: tick % 2 === 0 }
    }
    const played = recordedRaid(b, script)
    const result = runRaid(played.room, played.replay)
    expect(result.hash).toBe(hashState(played.state))
    expect(result.hp).toBe(played.state.hero.hp)
    expect(result.status).toBe(played.state.status)
  })
})
