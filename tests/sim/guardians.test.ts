import { describe, expect, test } from 'vitest'
import {
  FREE_CASTLE_VERSION, GUARDIANS, GUARDIAN_KINDS, GUARDIAN_MIN_START_DISTANCE, GUARDIAN_VISION, HEROES, RAID_MAX_TICKS, TICK_RATE, UNIT, castleCost,
  emptyCastle, hashState, inFront, isGuardianKind, matchup, runRaid, scaleDamage, validateCastle,
} from '@pylfaur/sim'
import type { GuardianKind, HeroId, RaidInput } from '@pylfaur/sim'
import { IDLE, newRaid, runTicks } from './helpers.ts'

const sec = (s: number) => s * TICK_RATE
const skill = (n: number): RaidInput => ({ mx: 0, my: 0, attack: false, skill: n })
const ATTACK: RaidInput = { mx: 0, my: 0, attack: true }
const RIGHT: RaidInput = { mx: 127, my: 0, attack: false }
const tiles = (x: number) => x * UNIT + UNIT / 2

// Salle de 13 cases de large (x de 1 à 13) : départ en (1,1), trésor en (13,3) ; la rangée du milieu (y = 2) reçoit `row`,
// complétée de sols. L'indice d'un caractère dans `row` + 1 donne la case x.
const HALL = (row: string) => ['###############', '#S............#', `#${row.padEnd(13, '.')}#`, '#............T#', '###############']

function setup(rows: string[], hero: HeroId = 'sword', at?: [number, number]) {
  const raid = newRaid(rows, 1, hero)
  if (at) {
    raid.state.hero.x = tiles(at[0])
    raid.state.hero.y = tiles(at[1])
  }
  return raid
}

// Un seul gardien de ce type, le héros collé à lui (700 unités), le gardien alerté.
function faceToFace(kind: GuardianKind, hero: HeroId) {
  const raid = setup(HALL('..' + GUARDIANS[kind].char), hero)
  const g = raid.state.guardians[0]!
  g.alerted = true
  raid.state.hero.x = g.x - 700
  raid.state.hero.y = g.y
  return raid
}

describe('définitions des gardiens', () => {
  test('six types, un chiffre chacun, coûts 10 / 12 / 10 / 12 / 25 / 16', () => {
    expect([...GUARDIAN_KINDS]).toEqual(['soldier', 'bowman', 'priest', 'shield', 'chief', 'darkmage'])
    expect(GUARDIAN_KINDS.map((k) => GUARDIANS[k].char)).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(GUARDIAN_KINDS.map((k) => GUARDIANS[k].cost)).toEqual([10, 12, 10, 12, 25, 16])
    expect(GUARDIAN_KINDS.map((k) => GUARDIANS[k].hp)).toEqual([40, 45, 40, 120, 180, 30])
    expect(isGuardianKind('shield')).toBe(true)
    expect(isGuardianKind('dragon')).toBe(false)
  })

  test('tous sont solides (un gardien dans une porte la barre) et plus lents que l’épéiste', () => {
    expect(GUARDIAN_KINDS.filter((k) => GUARDIANS[k].solid)).toEqual([...GUARDIAN_KINDS])
    for (const k of GUARDIAN_KINDS) expect(GUARDIANS[k].speed).toBeLessThan(HEROES.sword.speed)
  })

  test('le triangle : distance > mêlée > magie > distance, +25 % et −20 %', () => {
    expect([matchup('ranged', 'melee'), matchup('melee', 'magic'), matchup('magic', 'ranged')]).toEqual([1, 1, 1])
    expect([matchup('melee', 'ranged'), matchup('magic', 'melee'), matchup('ranged', 'magic')]).toEqual([-1, -1, -1])
    expect([matchup('melee', 'melee'), matchup('neutral', 'melee'), matchup('magic', 'neutral')]).toEqual([0, 0, 0])
    expect([scaleDamage(10, 1), scaleDamage(10, -1), scaleDamage(10, 0), scaleDamage(8, 1), scaleDamage(8, -1)]).toEqual([12, 8, 10, 10, 6])
  })
})

describe('décodage de la salle', () => {
  test('les chiffres deviennent des gardiens, immobiles et endormis, avec tous leurs points de vie', () => {
    const { room, state } = setup(HALL('..1.2.3.4.5'))
    expect(room.guardians.map((g) => g.kind)).toEqual(['soldier', 'bowman', 'priest', 'shield', 'chief'])
    expect(state.guardians).toHaveLength(5)
    const soldier = state.guardians[0]!
    expect([soldier.x, soldier.y, soldier.hp, soldier.alerted]).toEqual([tiles(3), tiles(2), GUARDIANS.soldier.hp, false])
    expect(state.projectiles).toEqual([])
  })

  test('une salle sans gardien n’en a pas', () => {
    expect(setup(HALL('')).state.guardians).toEqual([])
  })
})

describe('vision et poursuite', () => {
  test('un gardien trop loin dort : il ne bouge pas et n’est pas alerté', () => {
    const { room, state } = setup(HALL('...........1')) // case 12, le héros en 1 : 11 cases
    runTicks(room, state, IDLE, 60)
    expect(state.guardians[0]!.alerted).toBe(false)
    expect(state.guardians[0]!.x).toBe(tiles(12))
  })

  test('à portée de vue (7 cases) il s’alerte et vient vers le héros', () => {
    const { room, state } = setup(HALL('....1'))
    expect(GUARDIAN_VISION).toBe(7 * UNIT)
    runTicks(room, state, IDLE, 1)
    expect(state.guardians[0]!.alerted).toBe(true)
    const before = state.guardians[0]!.x
    runTicks(room, state, IDLE, 20)
    expect(state.guardians[0]!.x).toBeLessThan(before)
  })

  test('un mur entre eux : il ne voit pas', () => {
    const rows = ['###########', '#S..#.....#', '#...#..1..#', '#...#....T#', '###########']
    const { room, state } = setup(rows, 'sword', [2, 2])
    runTicks(room, state, IDLE, 30)
    expect(state.guardians[0]!.alerted).toBe(false)
  })

  test('alerté, il poursuit jusqu’à la mort même si le héros s’éloigne hors de vue', () => {
    const { room, state } = setup(HALL('....1'))
    runTicks(room, state, IDLE, 1)
    expect(state.guardians[0]!.alerted).toBe(true)
    state.hero.x = tiles(13)
    state.hero.y = tiles(1)
    const d0 = Math.abs(state.guardians[0]!.x - state.hero.x)
    expect(d0).toBeGreaterThan(GUARDIAN_VISION)
    runTicks(room, state, IDLE, 40)
    expect(Math.abs(state.guardians[0]!.x - state.hero.x)).toBeLessThan(d0)
    expect(state.guardians[0]!.alerted).toBe(true)
  })

  test('il contourne les murs pour rejoindre le héros', () => {
    const rows = ['#########', '#S..#...#', '#...#.1.#', '#.......#', '#......T#', '#########']
    const { room, state } = setup(rows, 'archer', [1, 1])
    state.guardians[0]!.alerted = true
    state.hero.hp = 9999
    runTicks(room, state, IDLE, 400)
    const g = state.guardians[0]!
    expect(Math.abs(g.x - state.hero.x) + Math.abs(g.y - state.hero.y)).toBeLessThan(1500)
  })

  test('une barricade en travers l’arrête : il ne la franchit pas', () => {
    const { room, state } = setup(['#########', '#S.B.1.T#', '#########'])
    state.guardians[0]!.alerted = true
    runTicks(room, state, IDLE, 150)
    expect(state.guardians[0]!.x).toBeGreaterThanOrEqual(4 * UNIT + GUARDIANS.soldier.half)
  })

  test('une herse qui se ferme sur un gardien le chasse de la case, sans dégât', () => {
    const { room, state } = setup(['#########', '#S.H1..T#', '#########'])
    state.traps[0]!.phase = 0 // fermée dès le premier tick
    const g = state.guardians[0]!
    g.x = tiles(3) // dans la case de la herse
    runTicks(room, state, IDLE, 1)
    const clear = g.x - GUARDIANS.soldier.half >= 4 * UNIT || g.x + GUARDIANS.soldier.half <= 3 * UNIT
    expect(clear).toBe(true)
    expect(state.guardians[0]!.hp).toBe(GUARDIANS.soldier.hp)
  })
})

describe('coups des gardiens et triangle', () => {
  const lost = (kind: GuardianKind, hero: HeroId) => {
    const { room, state } = faceToFace(kind, hero)
    runTicks(room, state, IDLE, 5)
    return HEROES[hero].maxHp - state.hero.hp
  }

  test('soldat : 10 contre l’épéiste, 8 contre l’archer (désavantage), 12 contre le mage (avantage)', () => {
    expect([lost('soldier', 'sword'), lost('soldier', 'archer'), lost('soldier', 'mage')]).toEqual([10, 8, 12])
  })

  test('chef : neutre, 25 contre tout le monde', () => {
    expect([lost('chief', 'sword'), lost('chief', 'archer'), lost('chief', 'mage')]).toEqual([25, 25, 25])
  })

  test('le bouclier fait peu de dégâts (6)', () => {
    expect(lost('shield', 'sword')).toBe(6)
  })

  test('le prêtre ne frappe jamais', () => {
    const { room, state } = faceToFace('priest', 'mage')
    runTicks(room, state, IDLE, 200)
    expect(state.hero.hp).toBe(HEROES.mage.maxHp)
  })

  test('un coup par seconde au plus', () => {
    const { room, state } = faceToFace('soldier', 'sword')
    runTicks(room, state, IDLE, sec(1))
    expect(state.hero.hp).toBe(HEROES.sword.maxHp - GUARDIANS.soldier.damage)
    runTicks(room, state, IDLE, 1)
    expect(state.hero.hp).toBe(HEROES.sword.maxHp - 2 * GUARDIANS.soldier.damage)
  })

  test('la garde annule le coup : il attend la fin de l’invulnérabilité', () => {
    const { room, state } = faceToFace('soldier', 'sword')
    runTicks(room, state, skill(2), 1) // garde 1,5 s
    runTicks(room, state, IDLE, 20)
    expect(state.hero.hp).toBe(HEROES.sword.maxHp)
    runTicks(room, state, IDLE, 40)
    expect(state.hero.hp).toBeLessThan(HEROES.sword.maxHp)
  })

  test('pas de coup à travers un mur', () => {
    const rows = ['#########', '#S..#...#', '#...#1..#', '#......T#', '#########']
    const { room, state } = setup(rows, 'sword', [3, 2])
    state.guardians[0]!.alerted = true
    state.guardians[0]!.x = tiles(5) // juste derrière le mur
    state.hero.hp = 9999
    runTicks(room, state, IDLE, 1)
    expect(state.hero.hp).toBe(9999)
  })
})

describe('archer gardien et projectiles', () => {
  // Joue jusqu'au premier dégât et renvoie les points perdus.
  function firstHit(hero: HeroId, char = '2'): number {
    const { room, state } = setup(HALL('.......' + char), hero, [3, 2])
    state.guardians[0]!.alerted = true
    for (let i = 0; i < 200 && state.hero.hp === HEROES[hero].maxHp; i++) runTicks(room, state, IDLE, 1)
    return HEROES[hero].maxHp - state.hero.hp
  }

  test('il s’arrête à 3,5 cases, tire, et le projectile touche : 12 contre l’épéiste (distance > mêlée)', () => {
    const { room, state } = setup(HALL('.......2'), 'sword', [3, 2])
    state.guardians[0]!.alerted = true
    let fired = false
    for (let i = 0; i < 200 && state.hero.hp === HEROES.sword.maxHp; i++) {
      runTicks(room, state, IDLE, 1)
      if (state.projectiles.length > 0) fired = true
    }
    expect(fired).toBe(true)
    expect(state.hero.hp).toBe(HEROES.sword.maxHp - 12)
    expect(Math.abs(state.guardians[0]!.x - state.hero.x)).toBeGreaterThanOrEqual(GUARDIANS.bowman.reach - 100)
  })

  test('contre le mage 8 (désavantage), contre l’archer 10', () => {
    expect([firstHit('mage'), firstHit('archer')]).toEqual([8, 10])
  })

  test('le mage noir tire des sorts de magie : 12 contre l’épéiste (mêlée > magie), 18 contre l’archer (magie > distance), 15 contre le mage', () => {
    expect(GUARDIANS.darkmage).toMatchObject({ affinity: 'magic', role: 'ranged', damage: 15 })
    expect([firstHit('sword', '6'), firstHit('archer', '6'), firstHit('mage', '6')]).toEqual([12, 18, 15])
  })

  test('le projectile du mage noir porte son affinité, celui de l’archer ennemi aussi', () => {
    for (const [char, affinity] of [['2', 'ranged'], ['6', 'magic']] as const) {
      const { room, state } = setup(HALL('.......' + char), 'sword', [3, 2])
      state.guardians[0]!.alerted = true
      for (let i = 0; i < 200 && state.projectiles.length === 0; i++) runTicks(room, state, IDLE, 1)
      expect(state.projectiles[0]?.affinity, char).toBe(affinity)
    }
  })

  test('le projectile avance en ligne droite et disparaît à la fin de sa course', () => {
    const { room, state } = setup(HALL('...2'), 'sword', [1, 2])
    state.guardians[0]!.alerted = true
    runTicks(room, state, IDLE, 1)
    expect(state.projectiles).toHaveLength(1)
    const p = state.projectiles[0]!
    expect(p.vx).toBeLessThan(0)
    state.hero.y = tiles(3) // le héros se décale : le tir lui passe à côté
    state.hero.x = tiles(10)
    runTicks(room, state, IDLE, 100)
    expect(state.projectiles.every((q) => q !== p)).toBe(true)
  })

  test('un mur arrête le projectile', () => {
    const rows = ['###########', '#S.....#..#', '#.....2#..#', '#.......T.#', '###########']
    const { room, state } = setup(rows, 'sword', [1, 1])
    state.guardians[0]!.hp = 0 // seul le projectile compte
    state.projectiles.push({ x: tiles(6), y: tiles(1), vx: 200, vy: 0, ticks: 90, damage: 8, affinity: 'ranged', from: -1 })
    runTicks(room, state, IDLE, 5)
    expect(state.projectiles).toEqual([])
    expect(state.hero.hp).toBe(HEROES.sword.maxHp)
  })

  test('une garde fait perdre le projectile sans dégât', () => {
    const { room, state } = setup(HALL('...2'), 'sword', [1, 2])
    state.guardians[0]!.alerted = true
    runTicks(room, state, IDLE, 1) // il tire
    runTicks(room, state, skill(2), 1) // garde
    runTicks(room, state, IDLE, 30)
    expect(state.hero.hp).toBe(HEROES.sword.maxHp)
    expect(state.projectiles).toEqual([])
  })

  test('la barrière du mage absorbe un tir', () => {
    const { room, state } = setup(HALL('...2'), 'mage', [1, 2])
    state.guardians[0]!.alerted = true
    runTicks(room, state, skill(3), 1)
    runTicks(room, state, IDLE, 40)
    expect(state.hero.hp).toBe(HEROES.mage.maxHp)
    expect(state.hero.barrier).toBeLessThan(30)
  })
})

describe('prêtre', () => {
  test('rend 2 PV toutes les 2 s aux alliés blessés proches, jamais à lui-même, jamais au-delà du maximum', () => {
    const { room, state } = setup(HALL('.13'), 'sword', [1, 3])
    const [soldier, priest] = state.guardians
    priest!.alerted = true
    soldier!.hp = 10
    priest!.hp = 10
    runTicks(room, state, IDLE, 1)
    expect(soldier!.hp).toBe(30) // 10 + 20
    expect(priest!.hp).toBe(10)
    soldier!.hp = 39
    runTicks(room, state, IDLE, sec(2) - 1)
    expect(soldier!.hp).toBe(39) // pas encore
    runTicks(room, state, IDLE, 1)
    expect(soldier!.hp).toBe(GUARDIANS.soldier.hp) // plafonné
  })

  test('hors de portée de soin, rien', () => {
    const { room, state } = setup(HALL('.1.....3'), 'sword', [1, 3])
    state.guardians[1]!.alerted = true
    state.guardians[0]!.hp = 20
    runTicks(room, state, IDLE, 3)
    expect(state.guardians[0]!.hp).toBe(20)
  })

  test('il garde ses distances (4,5 cases) au lieu de se coller au héros', () => {
    const { room, state } = setup(HALL('.........3'), 'sword', [2, 2])
    state.guardians[0]!.alerted = true
    runTicks(room, state, IDLE, 300)
    expect(Math.abs(state.guardians[0]!.x - state.hero.x)).toBeGreaterThanOrEqual(GUARDIANS.priest.reach - 200)
  })
})

describe('bouclier : un mur vivant', () => {
  const corridor = ['########', '#S..4.T#', '########']

  test('le héros ne le traverse pas', () => {
    const { room, state } = setup(corridor, 'archer')
    state.guardians[0]!.alerted = true
    runTicks(room, state, RIGHT, 120)
    expect(state.status).toBe('running')
    expect(state.hero.x).toBeLessThan(state.guardians[0]!.x)
  })

  test('une fois vaincu, le passage est libre', () => {
    const { room, state } = setup(corridor, 'sword', [3, 1])
    state.guardians[0]!.alerted = true
    runTicks(room, state, { mx: 127, my: 0, attack: true }, 700)
    expect(state.guardians[0]!.hp).toBe(0)
    expect(state.status).toBe('won')
  })
})

describe('dégâts du héros sur les gardiens', () => {
  test.each([
    ['sword', 'soldier', 10], // mêlée contre mêlée : neutre
    ['sword', 'priest', 12], // mêlée > magie
    ['sword', 'darkmage', 12], // mêlée > magie
    ['sword', 'bowman', 8], // distance > mêlée : désavantage
    ['archer', 'soldier', 12], // distance > mêlée
    ['archer', 'priest', 8], // magie > distance
    ['archer', 'darkmage', 8], // magie > distance
    ['mage', 'bowman', 12], // magie > distance
    ['mage', 'soldier', 8], // mêlée > magie
    ['sword', 'chief', 10],
    ['mage', 'chief', 10],
  ] as const)('un coup de base de %s sur %s retire %i dixièmes', (hero, kind, expected) => {
    const { room, state } = setup(HALL('..' + GUARDIANS[kind].char), hero, [2, 2])
    state.hero.hp = 9999
    runTicks(room, state, ATTACK, 1)
    expect(GUARDIANS[kind].hp - state.guardians[0]!.hp).toBe(expected)
  })

  test('toucher un gardien l’alerte', () => {
    const { room, state } = setup(HALL('....1'), 'archer', [2, 2])
    const g = state.guardians[0]!
    expect(g.alerted).toBe(false)
    runTicks(room, state, ATTACK, 1)
    expect(g.alerted).toBe(true)
  })

  test('on ne frappe pas à travers un mur', () => {
    const rows = ['#########', '#S..#1..#', '#...#...#', '#......T#', '#########']
    const { room, state } = setup(rows, 'archer', [3, 1])
    runTicks(room, state, ATTACK, 5)
    expect(state.guardians[0]!.hp).toBe(GUARDIANS.soldier.hp)
  })

  test('l’archer vise un gardien en vue avant une barricade plus proche', () => {
    const { room, state } = setup(HALL('..B.1'), 'archer', [2, 2])
    runTicks(room, state, ATTACK, 1)
    expect(state.barricades[0]!.hp).toBe(2)
    expect(state.guardians[0]!.hp).toBeLessThan(GUARDIANS.soldier.hp)
  })

  test('l’épéiste frappe devant lui, gardiens et barricades ensemble, et rien derrière', () => {
    // Gardien à gauche, barricade à droite ; le héros regarde d'abord vers la droite.
    const { room, state } = setup(HALL('.1.B1'), 'sword', [3, 2])
    runTicks(room, state, ATTACK, 1)
    expect(state.barricades[0]!.hp).toBe(1)
    expect(state.guardians.map((g) => g.hp)).toEqual([GUARDIANS.soldier.hp, GUARDIANS.soldier.hp])
    const back = setup(HALL('.1.B'), 'sword', [3, 2])
    back.state.hero.faceX = -127
    runTicks(back.room, back.state, ATTACK, 1)
    expect(back.state.guardians[0]!.hp).toBe(GUARDIANS.soldier.hp - 10)
    expect(back.state.barricades[0]!.hp).toBe(2)
  })

  test('l’arc de l’épée couvre 120° devant le héros, et ce qui le touche presque', () => {
    const hero = { x: 0, y: 0, faceX: 127, faceY: 0 }
    expect(inFront(hero, 1000, 0)).toBe(true)
    expect(inFront(hero, 1000, 1000)).toBe(true) // 45°
    expect(inFront(hero, 1000, 1700)).toBe(true) // 59,5°
    expect(inFront(hero, 1000, 1800)).toBe(false) // 61°
    expect(inFront(hero, 0, 1000)).toBe(false)
    expect(inFront(hero, -1000, 0)).toBe(false)
    expect(inFront(hero, -200, 0)).toBe(true)
    expect(inFront({ ...hero, faceX: 0, faceY: -127 }, 0, -1000)).toBe(true)
  })

  test('le mage touche aussi les gardiens autour de sa cible (zone)', () => {
    const { room, state } = setup(HALL('..11'), 'mage', [1, 2])
    runTicks(room, state, ATTACK, 1)
    expect(state.guardians.map((g) => g.hp)).toEqual([GUARDIANS.soldier.hp - 8, GUARDIANS.soldier.hp - 8])
  })

  test('la salve : une flèche chargée une demi-seconde sans bouger, qui touche à la décoche ; sans cible, elle ne part pas', () => {
    const { room, state } = setup(HALL('..B'), 'archer', [1, 2])
    const volleyRight: RaidInput = { mx: 127, my: 0, attack: false, skill: 2 }
    runTicks(room, state, volleyRight, 1)
    expect(state.hero.skillCooldowns[1]).toBeGreaterThan(0)
    expect(state.barricades[0]!.hp).toBe(2)
    const x = state.hero.x
    runTicks(room, state, RIGHT, sec(0.5) - 1)
    expect(state.hero.x).toBe(x)
    expect(state.barricades[0]!.hp).toBe(2)
    runTicks(room, state, RIGHT, 1)
    expect(state.barricades[0]!.hp).toBe(1)
    expect(state.hero.x).toBeGreaterThan(x)
    const empty = setup(HALL(''), 'archer', [1, 2])
    runTicks(empty.room, empty.state, volleyRight, 1)
    expect(empty.state.hero.x).toBeGreaterThan(tiles(1))
  })

  test('les compétences de dégâts touchent les gardiens', () => {
    const sweep = setup(HALL('..1'), 'sword', [2, 2])
    runTicks(sweep.room, sweep.state, skill(1), 1)
    expect(sweep.state.guardians[0]!.hp).toBe(GUARDIANS.soldier.hp - 20)
    const fire = setup(HALL('....1'), 'mage', [1, 2])
    runTicks(fire.room, fire.state, skill(1), 1)
    expect(fire.state.guardians[0]!.hp).toBe(GUARDIANS.soldier.hp - 24) // 3 × 10 × ⅘ (mêlée > magie)
    const volley = setup(HALL('....1'), 'archer', [1, 2])
    runTicks(volley.room, volley.state, skill(2), 1)
    runTicks(volley.room, volley.state, IDLE, sec(0.5))
    expect(volley.state.guardians[0]!.hp).toBe(GUARDIANS.soldier.hp - 12) // 1 × 10 × 5/4 (distance > mêlée)
  })

  test('un gardien vaincu ne bouge plus, ne frappe plus et n’est plus soigné', () => {
    const { room, state } = setup(HALL('.13'), 'sword', [1, 3])
    state.guardians.forEach((g) => (g.alerted = true))
    state.guardians[0]!.hp = 0
    runTicks(room, state, IDLE, sec(3))
    expect(state.guardians[0]!.hp).toBe(0)
    expect(state.guardians[0]!.x).toBe(tiles(2))
  })

  test('le désamorçage est sans effet sur eux (rien à désarmer : pas de recharge)', () => {
    const { room, state } = setup(HALL('..1'), 'archer', [2, 2])
    runTicks(room, state, skill(3), 1)
    expect(state.guardians[0]!.hp).toBe(GUARDIANS.soldier.hp)
    expect(state.hero.skillCooldowns[2]).toBe(0)
  })
})

describe('déterminisme', () => {
  const rows = ['###############', '#S....1...2...#', '#.............#', '#...3.....B..T#', '###############']
  const input = (tick: number): RaidInput => ({
    mx: tick % 90 < 45 ? 127 : 0,
    my: tick % 70 < 35 ? 0 : 60,
    attack: tick % 3 === 0,
    skill: tick % 100 === 50 ? 1 : 0,
  })

  function play(hero: HeroId) {
    const { room, state } = newRaid(rows, 7, hero)
    for (let i = 0; i < 400 && state.status === 'running'; i++) runTicks(room, state, input(i), 1)
    return hashState(state)
  }

  test('même graine, mêmes entrées : même empreinte, pour chaque héros', () => {
    for (const hero of ['sword', 'archer', 'mage'] as const) expect(play(hero)).toBe(play(hero))
  })

  test('les gardiens et les projectiles comptent dans l’empreinte', () => {
    const a = newRaid(rows, 7)
    const b = newRaid(rows, 7)
    b.state.guardians[0]!.hp -= 1
    expect(hashState(a.state)).not.toBe(hashState(b.state))
    const c = newRaid(rows, 7)
    c.state.projectiles.push({ x: 1, y: 1, vx: 0, vy: 0, ticks: 5, damage: 1, affinity: 'ranged', from: -1 })
    expect(hashState(a.state)).not.toBe(hashState(c.state))
  })

  test('rejeu croisé : runRaid retrouve le résultat du jeu en direct', () => {
    const { room, state } = newRaid(rows, 7, 'mage')
    const inputs: { tick: number; mx: number; my: number; attack: boolean; skill?: number }[] = []
    let last = ''
    for (let i = 0; i < RAID_MAX_TICKS && state.status === 'running'; i++) {
      const inp = input(i)
      const key = `${inp.mx},${inp.my},${inp.attack},${inp.skill}`
      if (key !== last) inputs.push({ tick: i, mx: inp.mx, my: inp.my, attack: inp.attack, ...(inp.skill ? { skill: inp.skill } : {}) })
      last = key
      runTicks(room, state, inp, 1)
    }
    const result = runRaid(room, { version: 2, hero: 'mage', seed: 7, inputs })
    expect(result).toEqual({ status: state.status, ticks: state.tick, hp: state.hero.hp, hash: hashState(state) })
  })
})

describe('plan de château : gardiens (version 3)', () => {
  const withGuardian = (char: string, x = 8, y = 3) => {
    const rows = emptyCastle().rows.map((r, yy) => (yy === y ? r.slice(0, x) + char + r.slice(x + 1) : r))
    return { version: FREE_CASTLE_VERSION, rows }
  }

  test('les plans en version 3 portent les gardiens, avec leur coût', () => {
    expect(FREE_CASTLE_VERSION).toBe(3)
    for (const kind of GUARDIAN_KINDS) {
      const v = validateCastle(withGuardian(GUARDIANS[kind].char))
      expect(v.ok, kind).toBe(true)
      expect(v.cost).toBe(GUARDIANS[kind].cost)
      if (v.ok) expect(v.room.guardians).toEqual([{ x: 8, y: 3, kind }])
    }
    expect(castleCost(withGuardian('5').rows)).toBe(25)
  })

  test('un gardien trop près du départ est refusé, à la limite il passe', () => {
    expect(GUARDIAN_MIN_START_DISTANCE).toBe(3)
    const near = validateCastle(withGuardian('1', 3, 2)) // départ en (1,1) : distance 2
    expect(near.ok).toBe(false)
    expect(near.errors.map((e) => e.code)).toEqual(['guardian-near-start'])
    expect(validateCastle(withGuardian('1', 4, 1)).ok).toBe(true) // distance 3
  })

  test('le budget de 60 est partagé avec les pièges', () => {
    const rows = emptyCastle().rows.map((r, y) => (y === 3 ? '#.......5.F...#' : y === 4 ? '#.......5.....#' : y === 5 ? '#.......5.....#' : r))
    const v = validateCastle({ version: FREE_CASTLE_VERSION, rows })
    expect(v.cost).toBe(3 * 25 + 9)
    expect(v.errors.map((e) => e.code)).toContain('budget')
  })

  test('les versions 1 et 2 restent valides', () => {
    for (const version of [1, 2]) expect(validateCastle({ version, rows: emptyCastle().rows }).ok).toBe(true)
  })
})
