import { describe, expect, test } from 'vitest'
import {
  GUARDIANS, HASTE_TICKS, IMPLEMENTED_EXTRAS, REPLAY_VERSION, TALENTS, TICK_RATE, UNIT, applyBuild, createInputRecorder, createRaid, extraOf, hashState, isSealed, parseRoom,
  poisonGuardian, rootGuardian, runRaid, step, stunGuardian,
} from '@pylfaur/sim'
import type { GuardianKind, HeroBuild, RaidInput, RaidState } from '@pylfaur/sim'
import { HEROES } from '@pylfaur/sim'
import { IDLE, newRaid, runTicks } from './helpers.ts'

const tiles = (x: number) => x * UNIT + UNIT / 2
const sec = (s: number) => s * TICK_RATE
const skill = (n: number): RaidInput => ({ mx: 0, my: 0, attack: false, skill: n })
const ATTACK: RaidInput = { mx: 0, my: 0, attack: true }
const RIGHT: RaidInput = { mx: 127, my: 0, attack: false }
// Salle de 13 cases de large : départ en (1,1), trésor en (13,3) ; la rangée du milieu (y = 2) reçoit `row`.
const HALL = (row: string) => ['###############', '#S............#', `#${row.padEnd(13, '.')}#`, '#............T#', '###############']
const build = (talents: string[], slots: [number, number, number] = [0, 0, 0]): HeroBuild => ({ slots, talents })

// L'archer avec ce build ; les gardiens restent en place (étourdis longtemps) sauf si on dit le contraire.
function archer(rows: string[], b: HeroBuild, still = true) {
  const raid = newRaid(rows, 1, 'archer', b)
  if (still) for (const g of raid.state.guardians) stunGuardian(g, 100_000)
  return raid
}
const at = (state: RaidState, x: number, y: number) => {
  state.hero.x = tiles(x)
  state.hero.y = tiles(y)
}
const chiefs = (n: number) => '5'.repeat(n)

describe('nœuds ouverts par ce lot', () => {
  test('chaque bonus propre posé par l’arbre est connu de la simulation : sinon son nœud est scellé', () => {
    for (const node of TALENTS.archer) {
      for (const mod of node.mods) if (mod.type === 'skill' && mod.param === 'extra') expect(IMPLEMENTED_EXTRAS.has(mod.key!), `${node.id} : ${mod.key}`).toBe(true)
    }
  })

  test('les nœuds de ce lot ne sont plus scellés', () => {
    const open = ['roll.s1', 'roll.s2', 'retreat.s2', 'disarm.s1', 'camouflage.nA', 'camouflage.s1', 'camouflage.nB', 'camouflage.s2', 'camouflage.k1', 'camouflage.k2',
      'bind.s1', 'bind.nC', 'bind.k1', 'bind.s2', 'bind.k2', 'volley.s1', 'thunder.nA', 'thunder.s1', 'thunder.nB', 'thunder.s2', 'thunder.k1', 'thunder.k2',
      'poison.nC', 'poison.k1', 'poison.k2', 'disarm.k1', 'disarm.s2']
    for (const id of open) expect(isSealed('archer', TALENTS.archer.find((n) => n.id === id)!), id).toBe(false)
  })

  test('un bonus propre ne compte que si la compétence qui le porte est équipée', () => {
    const awake = applyBuild(HEROES.archer, build(['roll.s1']))
    expect(extraOf(awake, 'haste')).toBe(10)
    // Retreat équipé à la place de Roulade : le bonus de Roulade dort (ici la compétence n'existe pas encore équipée, on vérifie avec Salve).
    expect(extraOf(applyBuild(HEROES.archer, build(['bind.s1'])), 'bindDamage')).toBe(0)
  })
})

describe('célérité après une compétence, et prochaine flèche plus forte', () => {
  function afterRoll(talents: string[], row = '......5') {
    const raid = archer(HALL(row), build(talents))
    at(raid.state, 2, 2)
    return raid
  }

  test('après une Roulade : +10 % de vitesse pendant 2 s, puis plus rien', () => {
    const plain = afterRoll([], '')
    const fast = afterRoll(['roll.s1'], '')
    for (const r of [plain, fast]) runTicks(r.room, r.state, skill(1), 1)
    expect(fast.state.hero.hasteTicks).toBeGreaterThan(0)
    expect(fast.state.hero.hastePercent).toBe(10)
    expect(plain.state.hero.hasteTicks).toBe(0)
    // La roulade finie, on court : le héros rapide va plus loin.
    for (const r of [plain, fast]) runTicks(r.room, r.state, IDLE, 6)
    const start = [plain, fast].map((r) => r.state.hero.x)
    for (const r of [plain, fast]) runTicks(r.room, r.state, RIGHT, 20)
    const [a, b] = [plain, fast].map((r, i) => r.state.hero.x - (start[i] as number)) as [number, number]
    expect(b).toBeGreaterThan(a)
    runTicks(fast.room, fast.state, IDLE, HASTE_TICKS)
    expect([fast.state.hero.hasteTicks, fast.state.hero.hastePercent]).toEqual([0, 0])
  })

  test('après une Roulade : la prochaine flèche fait un dégât de plus, une seule fois', () => {
    const { room, state } = afterRoll(['roll.s2'])
    const g = state.guardians[0]!
    at(state, 4, 2)
    runTicks(room, state, skill(1), 1)
    expect(state.hero.nextArrow).toBe(1)
    runTicks(room, state, IDLE, 10)
    const hp = g.hp
    runTicks(room, state, ATTACK, 1)
    expect(hp - g.hp).toBe(20)
    expect(state.hero.nextArrow).toBe(0)
    runTicks(room, state, IDLE, 20)
    const next = g.hp
    runTicks(room, state, ATTACK, 1)
    expect(next - g.hp).toBe(10)
  })
})

describe('camouflage : tir, vitesse et premier coup', () => {
  const CAMO = ['roll.cd']
  function sneaking(talents: string[]) {
    const raid = archer(HALL('....5'), build([...CAMO, ...talents], [2, 0, 0]))
    at(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    return { ...raid, g: raid.state.guardians[0]! }
  }
  // Un build qui équipe vraiment le Camouflage.
  const equipCamo = (talents: string[]) => build(['roll.cd', 'roll.p1', 'roll.p2', 'roll.nB', 'camouflage', ...talents], [2, 0, 0])
  function camo(talents: string[]) {
    const raid = archer(HALL('....5'), equipCamo(talents))
    at(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    return { ...raid, g: raid.state.guardians[0]! }
  }
  void sneaking

  test('Ombre longue : un tir ne brise plus le camouflage', () => {
    const { room, state } = camo(['camouflage.nA'])
    runTicks(room, state, ATTACK, 1)
    expect(state.hero.camoTicks).toBeGreaterThan(0)
    expect(camo([]).state.hero.camoTicks).toBeGreaterThan(0)
    const plain = camo([])
    runTicks(plain.room, plain.state, ATTACK, 1)
    expect(plain.state.hero.camoTicks).toBe(0)
  })

  test('le premier tir sous un camouflage tout neuf : ×2 avec Coup dans le dos, +1 dégât avec le nœud du même nom, ×4 avec Assassin', () => {
    const shot = (talents: string[]) => {
      const { room, state, g } = camo(talents)
      const hp = g.hp
      runTicks(room, state, ATTACK, 1)
      return hp - g.hp
    }
    expect(shot([])).toBe(10)
    expect(shot(['camouflage.nB'])).toBe(20)
    expect(shot(['camouflage.s2'])).toBe(20)
    expect(shot(['camouflage.k2'])).toBe(40)
  })

  test('seul le premier tir en profite, même quand le camouflage tient encore', () => {
    const { room, state, g } = camo(['camouflage.nA', 'camouflage.nB'])
    const hp = g.hp
    runTicks(room, state, ATTACK, 1)
    expect(hp - g.hp).toBe(20)
    runTicks(room, state, IDLE, 20)
    const after = g.hp
    runTicks(room, state, ATTACK, 1)
    expect(after - g.hp).toBe(10)
  })

  test('+10 % de vitesse tant qu’il est camouflé', () => {
    const run = (talents: string[]) => {
      const raid = archer(HALL('..........5'), equipCamo(talents))
      at(raid.state, 2, 2)
      runTicks(raid.room, raid.state, skill(1), 1)
      const x = raid.state.hero.x
      runTicks(raid.room, raid.state, RIGHT, 10)
      return raid.state.hero.x - x
    }
    expect(run(['camouflage.s1'])).toBeGreaterThan(run([]))
  })

  test('Chasseur invisible : 8 s au lieu de 4, recharge doublée, mais le héros ne tire plus', () => {
    const { room, state, g } = camo(['camouflage.k1'])
    expect(state.hero.camoTicks).toBe(sec(8))
    expect(state.hero.skillCooldowns[0]).toBeGreaterThan(sec(27))
    const hp = g.hp
    runTicks(room, state, ATTACK, 3)
    expect(g.hp).toBe(hp)
    expect(state.hero.camoTicks).toBeGreaterThan(0)
  })

  test('Assassin : la durée est réduite de moitié', () => {
    expect(camo(['camouflage.k2']).state.hero.camoTicks).toBe(sec(2))
  })
})

describe('flèche entravante : plus de dégâts, fragilité, dernière flèche, portée, filet', () => {
  const BIND = ['volley.cd', 'volley.p1', 'bind']
  function bound(talents: string[], row = '....5') {
    const raid = archer(HALL(row), build([...BIND, ...talents], [0, 1, 0]))
    at(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(2), 1)
    return { ...raid, g: raid.state.guardians[0]! }
  }

  test('+1 dégât par flèche entravante', () => {
    const { room, state, g } = bound(['bind.s1'])
    const hp = g.hp
    runTicks(room, state, ATTACK, 1)
    expect(hp - g.hp).toBe(20)
  })

  test('un gardien immobilisé subit +20 % de dégâts', () => {
    const { room, state, g } = bound(['bind.nC'])
    rootGuardian(g, 200)
    const hp = g.hp
    runTicks(room, state, ATTACK, 1)
    expect(hp - g.hp).toBe(12)
  })

  test('la dernière flèche frappe 8 dégâts de plus', () => {
    const { room, state, g } = bound(['bind.k1'])
    for (let i = 0; i < 4; i++) {
      runTicks(room, state, ATTACK, 1)
      runTicks(room, state, IDLE, 20)
    }
    const hp = g.hp
    runTicks(room, state, ATTACK, 1)
    expect(state.hero.bindArrows).toBe(0)
    expect(hp - g.hp).toBe(10 + 80)
  })

  test('la portée de tir grandit de 10 % tant que les flèches durent', () => {
    const far = (talents: string[]) => {
      const raid = archer(HALL('.......5'), build([...BIND, ...talents], [0, 1, 0]))
      at(raid.state, 4, 2)
      raid.state.guardians[0]!.x = raid.state.hero.x + 4200
      runTicks(raid.room, raid.state, skill(2), 1)
      const hp = raid.state.guardians[0]!.hp
      runTicks(raid.room, raid.state, ATTACK, 1)
      return hp - raid.state.guardians[0]!.hp
    }
    expect(far([])).toBe(0)
    expect(far(['bind.s2'])).toBe(10)
  })

  test('Filet : les voisins de la cible sont aussi immobilisés, mais il n’y a que 3 flèches', () => {
    const { room, state } = bound(['bind.k2'], '....55')
    expect(state.hero.bindArrows).toBe(3)
    const [a, b] = state.guardians as [(typeof state.guardians)[0], (typeof state.guardians)[0]]
    a.rootTicks = 0
    b.rootTicks = 0
    runTicks(room, state, ATTACK, 1)
    expect(a.rootTicks).toBeGreaterThan(0)
    expect(b.rootTicks).toBeGreaterThan(0)
  })
})

describe('Salve : bonus de dégâts', () => {
  test('+10 % de dégâts sur les gardiens', () => {
    const run = (talents: string[]) => {
      const { room, state } = archer(HALL('....5'), build(talents))
      at(state, 2, 2)
      const g = state.guardians[0]!
      runTicks(room, state, skill(2), 1)
      runTicks(room, state, IDLE, sec(0.5) + 1)
      return GUARDIANS.chief.hp - g.hp
    }
    expect(run([])).toBe(10)
    expect(run(['volley.s1'])).toBe(11)
  })
})

describe('colère de foudre : barricades, étourdissement, chaîne, tempête, jugement', () => {
  const THUNDER = ['volley.cd', 'volley.p1', 'volley.p2', 'volley.nB', 'thunder']
  function bolt(row: string, talents: string[], rows?: string[]) {
    const raid = archer(rows ?? HALL(row), build([...THUNDER, ...talents], [0, 2, 0]))
    at(raid.state, 1, 2)
    return raid
  }
  const dmg = (state: RaidState, i: number) => GUARDIANS.chief.hp - state.guardians[i]!.hp

  test('Tonnerre : les gardiens touchés sont étourdis 1 s', () => {
    const { room, state } = bolt('..5', ['thunder.nB'])
    state.guardians[0]!.stunTicks = 0
    runTicks(room, state, skill(2), 1)
    expect(state.guardians[0]!.stunTicks).toBeGreaterThanOrEqual(sec(1) - 1)
  })

  test('+10 % de dégâts sur un gardien étourdi', () => {
    const { room, state } = bolt('..5', ['thunder.s2'])
    runTicks(room, state, skill(2), 1)
    expect(dmg(state, 0)).toBe(110)
  })

  test('sans ce nœud, une barricade arrête l’éclair ; avec « touche aussi les barricades », il la détruit et continue', () => {
    const rows = HALL('..B..5')
    const plain = bolt('', [], rows)
    runTicks(plain.room, plain.state, skill(2), 1)
    expect(dmg(plain.state, 0)).toBe(0)
    const pierce = bolt('', ['thunder.s1'], rows)
    runTicks(pierce.room, pierce.state, skill(2), 1)
    expect(dmg(pierce.state, 0)).toBe(100)
    expect(pierce.state.barricades.every((b) => b.hp <= 0)).toBe(true)
  })

  test('Foudre en chaîne : l’éclair saute sur un gardien voisin, même hors de la ligne', () => {
    const { room, state } = bolt('..5', ['thunder.nA'])
    const side = state.guardians[0]!
    expect(side.kind).toBe('chief')
    // Un second gardien à 2 cases de la ligne.
    const other = { ...side, x: side.x + 1000, y: tiles(3) + 1500 > 3500 ? tiles(3) : tiles(3) }
    state.guardians.push(other)
    runTicks(room, state, skill(2), 1)
    expect(dmg(state, 0)).toBe(100)
    expect(GUARDIANS.chief.hp - other.hp).toBe(100)
  })

  test('Jugement : dégâts ×3 mais recharge doublée', () => {
    const { room, state } = bolt('..5', ['thunder.k1'])
    runTicks(room, state, skill(2), 1)
    expect(dmg(state, 0)).toBe(180)
    expect(state.hero.skillCooldowns[1]).toBeGreaterThan(sec(59))
  })

  test('Tempête : cinq éclairs au hasard dans la pièce, 4 dégâts chacun à ceux qui sont tout près', () => {
    const W = 21
    const rows = ['#'.repeat(W), `#S${'.'.repeat(W - 3)}#`, `#..${'5'.repeat(13)}${'.'.repeat(W - 17)}#`, `#${'.'.repeat(W - 3)}T#`, '#'.repeat(W)]
    const run = () => {
      const raid = archer(rows, build([...THUNDER, 'thunder.k2'], [0, 2, 0]))
      at(raid.state, 1, 2)
      runTicks(raid.room, raid.state, skill(2), 1)
      return raid.state.guardians.map((g) => GUARDIANS.chief.hp - g.hp)
    }
    const a = run()
    expect(a.some((d) => d > 0)).toBe(true)
    expect(a.every((d) => d % 40 === 0)).toBe(true)
    expect(run()).toEqual(a)
  })
})

describe('flèche de poison : contagion, poison mortel, épidémie', () => {
  const POISON = ['disarm.cd', 'disarm.p1', 'disarm.p2', 'disarm.nB', 'poison']
  function toxic(row: string, talents: string[]) {
    const raid = archer(HALL(row), build([...POISON, ...talents], [0, 0, 2]))
    at(raid.state, 1, 2)
    return raid
  }

  test('Poison mortel : une seule flèche, 10 s, et un prêtre ne le soigne plus', () => {
    const { room, state } = toxic('.5', ['poison.k1'])
    runTicks(room, state, skill(3), 1)
    const g = state.guardians[0]!
    expect(g.poisonTicks).toBeGreaterThan(sec(9))
    expect(state.guardians.filter((x) => x.poisonTicks > 0)).toHaveLength(1)

    const heal = (talents: string[]) => {
      const raid = toxic('.13', talents)
      const [soldier, priest] = raid.state.guardians as [(typeof raid.state.guardians)[0], (typeof raid.state.guardians)[0]]
      stunGuardian(soldier, 0)
      soldier.stunTicks = 0
      priest.stunTicks = 0
      priest.alerted = true
      soldier.hp = 25
      poisonGuardian(soldier, sec(5), 0)
      soldier.poisonTenths = 0
      raid.state.guardians[0]!.rootTicks = 400
      runTicks(raid.room, raid.state, IDLE, 40)
      return soldier.hp
    }
    expect(heal(['poison.k1'])).toBe(25)
    expect(heal([])).toBeGreaterThan(25)
  })

  test('Contagion : un gardien qui meurt du poison empoisonne ses voisins', () => {
    const { room, state } = toxic('..11.', ['poison.nC'])
    const [first, second] = state.guardians as [(typeof state.guardians)[0], (typeof state.guardians)[0]]
    first.hp = 10
    poisonGuardian(first, sec(2), 10)
    runTicks(room, state, IDLE, sec(1))
    expect(first.hp).toBe(0)
    expect(second.poisonTicks).toBeGreaterThan(0)
    const plain = toxic('..11.', [])
    plain.state.guardians[0]!.hp = 10
    poisonGuardian(plain.state.guardians[0]!, sec(2), 10)
    runTicks(plain.room, plain.state, IDLE, sec(1))
    expect(plain.state.guardians[1]!.poisonTicks).toBe(0)
  })

  test('Épidémie : le poison saute d’un gardien à l’autre chaque seconde, avec moitié moins de dégâts', () => {
    const { room, state } = toxic('.5.5.5', ['poison.k2'])
    runTicks(room, state, skill(3), 1)
    const tenths = state.guardians.find((g) => g.poisonTicks > 0)!.poisonTenths
    expect(tenths).toBe(5)
    state.guardians[0]!.poisonTicks = 0
    state.guardians[0]!.poisonTenths = 0
    state.guardians[1]!.poisonTicks = 0
    state.guardians[1]!.poisonTenths = 0
    state.guardians[2]!.poisonTicks = 0
    state.guardians[2]!.poisonTenths = 0
    poisonGuardian(state.guardians[0]!, sec(4), 5)
    runTicks(room, state, IDLE, sec(1))
    expect(state.guardians[1]!.poisonTicks).toBeGreaterThan(0)
  })
})

describe('désamorçage : clé de voûte et portée', () => {
  const DISARM = ['disarm.cd']
  function trapRoom(talents: string[]) {
    const raid = archer(['#################', '#S....^.........#', '#...............#', '#..............T#', '#################'], build([...DISARM, ...talents]))
    at(raid.state, 1, 2)
    return raid
  }

  test('Maître des pièges : tous les pièges de la pièce, mais 1 s seulement', () => {
    const plain = trapRoom([])
    runTicks(plain.room, plain.state, skill(3), 1)
    expect(plain.state.traps[0]!.disabledTicks).toBe(0)

    const master = trapRoom(['disarm.k1'])
    runTicks(master.room, master.state, skill(3), 1)
    expect(master.state.traps[0]!.disabledTicks).toBeGreaterThan(0)
    expect(master.state.traps[0]!.disabledTicks).toBeLessThanOrEqual(sec(1))
  })

  test('+10 % de rayon', () => {
    // Un piège à 3,16 cases : hors de portée (3 cases), dans celle du nœud (3,3 cases).
    const reach = (talents: string[]) => {
      const raid = trapRoom(talents)
      at(raid.state, 1, 1)
      raid.state.traps[0]!.x = 4
      raid.state.traps[0]!.y = 2
      runTicks(raid.room, raid.state, skill(3), 1)
      return raid.state.traps[0]!.disabledTicks
    }
    expect(reach([])).toBe(0)
    expect(reach(['disarm.s2'])).toBeGreaterThan(0)
  })
})

describe('les nœuds de ce lot dans un raid rejoué', () => {
  function recorded(b: HeroBuild, slot: number) {
    const rows = ['###############', '#S............#', '#..5....1...2.#', '#.....3......T#', '###############']
    const room = parseRoom(rows)
    const state = createRaid(room, 21, 'archer', b)
    const rec = createInputRecorder()
    while (state.status === 'running' && state.tick < 900) {
      const input: RaidInput = state.tick % 75 === 5 ? { mx: 0, my: 0, attack: false, skill: slot } : state.tick % 3 === 0 ? { mx: 90, my: 50, attack: true } : { mx: -70, my: 60, attack: state.tick % 2 === 0 }
      rec.record(state.tick, input)
      step(room, state, input)
    }
    return { room, state, replay: { version: REPLAY_VERSION, hero: 'archer' as const, seed: 21, build: b, inputs: rec.changes() } }
  }

  test.each([
    ['camouflage fort', build(['roll.cd', 'roll.p1', 'roll.p2', 'roll.nB', 'camouflage', 'camouflage.nA', 'camouflage.nB', 'camouflage.s1', 'camouflage.s2'], [2, 0, 0]), 1],
    ['flèche entravante', build(['volley.cd', 'volley.p1', 'bind', 'bind.s1', 'bind.nC', 'bind.k1'], [0, 1, 0]), 2],
    ['foudre en chaîne et tonnerre', build(['volley.cd', 'volley.p1', 'volley.p2', 'volley.nB', 'thunder', 'thunder.nA', 'thunder.nB', 'thunder.s2'], [0, 2, 0]), 2],
    ['poison contagieux', build(['disarm.cd', 'disarm.p1', 'disarm.p2', 'disarm.nB', 'poison', 'poison.nC', 'poison.k2'], [0, 0, 2]), 3],
  ] as [string, HeroBuild, number][])('%s : le serveur rejoue la même partie, empreinte comprise', (_name, b, slot) => {
    const played = recorded(b, slot)
    const result = runRaid(played.room, played.replay)
    expect(result.hash).toBe(hashState(played.state))
    expect(result.hp).toBe(played.state.hero.hp)
  })

  test('chaque raid garde son empreinte : sans compétence, rien de nouveau n’y entre', () => {
    const a = newRaid(HALL('..5'), 3, 'archer')
    const b = newRaid(HALL('..5'), 3, 'archer', build([]))
    expect(hashState(a.state)).toBe(hashState(b.state))
  })
})
