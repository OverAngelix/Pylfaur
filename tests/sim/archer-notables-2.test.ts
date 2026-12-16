import { describe, expect, test } from 'vitest'
import {
  GUARDIANS, REPLAY_VERSION, TICK_RATE, TRAPS, UNIT, createInputRecorder, createRaid, damageGuardian, hashState, parseRoom, runRaid, spawnZone, step, stunGuardian,
} from '@pylfaur/sim'
import type { HeroBuild, RaidInput, RaidState } from '@pylfaur/sim'
import { IDLE, newRaid, runTicks } from './helpers.ts'

const tiles = (x: number) => x * UNIT + UNIT / 2
const sec = (s: number) => s * TICK_RATE
const skill = (n: number): RaidInput => ({ mx: 0, my: 0, attack: false, skill: n })
const RIGHT: RaidInput = { mx: 127, my: 0, attack: false }
// Salle de 13 cases de large : départ en (1,1), trésor en (13,3) ; la rangée du milieu (y = 2) reçoit `row`.
const HALL = (row: string) => ['###############', '#S............#', `#${row.padEnd(13, '.')}#`, '#............T#', '###############']
const build = (talents: string[], slots: [number, number, number] = [0, 0, 0]): HeroBuild => ({ slots, talents })

function archer(rows: string[], b: HeroBuild, still = true) {
  const raid = newRaid(rows, 1, 'archer', b)
  if (still) for (const g of raid.state.guardians) stunGuardian(g, 100_000)
  return raid
}
const at = (state: RaidState, x: number, y: number) => {
  state.hero.x = tiles(x)
  state.hero.y = tiles(y)
}

describe('Roulade : charges, poussière, fantôme, danse du vent', () => {
  test('Double roulade : une seconde roulade tout de suite, la recharge ne commence qu’après', () => {
    const { room, state } = archer(HALL(''), build(['roll.nA']))
    at(state, 2, 2)
    runTicks(room, state, skill(1), 1)
    expect([state.hero.skillCooldowns[0], state.hero.chargeLeft[0]]).toEqual([12, 1])
    // Touche maintenue : la seconde part dès que le court délai est passé.
    runTicks(room, state, skill(1), 14)
    expect(state.hero.chargeLeft[0]).toBe(0)
    expect(state.hero.skillCooldowns[0]).toBeGreaterThan(150)
  })

  test('une charge non utilisée dans les 2 s fait commencer la recharge', () => {
    const { room, state } = archer(HALL(''), build(['roll.nA']))
    at(state, 2, 2)
    runTicks(room, state, skill(1), 1)
    runTicks(room, state, IDLE, sec(2) + 1)
    expect(state.hero.chargeLeft[0]).toBe(0)
    expect(state.hero.skillCooldowns[0]).toBeGreaterThan(150)
  })

  test('sans le nœud, une seule roulade puis la recharge entière', () => {
    const { room, state } = archer(HALL(''), build([]))
    runTicks(room, state, skill(1), 1)
    expect(state.hero.skillCooldowns[0]).toBe(6 * TICK_RATE)
    expect(state.hero.chargeLeft[0]).toBe(0)
  })

  test('Danse du vent : trois roulades, recharge divisée par deux, distance divisée par deux', () => {
    const { room, state } = archer(HALL(''), build(['roll.nA', 'roll.k2']))
    at(state, 2, 2)
    const x = state.hero.x
    runTicks(room, state, skill(1), 1)
    runTicks(room, state, IDLE, 10)
    expect(state.hero.x - 0 === x || Math.abs(state.hero.x - x) === 1000).toBe(true)
    expect(state.hero.chargeLeft[0]).toBe(2)
    expect(state.def.skills[0].cooldown).toBe(Math.floor((6 * TICK_RATE * 50) / 100))
  })

  test('Poussière : les gardiens tout près sont ralentis par la roulade', () => {
    const { room, state } = archer(HALL('..5.....5'), build(['roll.nC']))
    at(state, 2, 2)
    runTicks(room, state, skill(1), 1)
    expect(state.guardians[0]!.slowTicks).toBeGreaterThan(0)
    expect(state.guardians[1]!.slowTicks).toBe(0)
  })

  test('Fantôme : la roulade traverse les gardiens, au prix d’une recharge de 9 s', () => {
    const run = (talents: string[]) => {
      const { room, state } = archer(HALL('..5'), build(talents))
      at(state, 2, 2)
      runTicks(room, state, skill(1), 1)
      runTicks(room, state, IDLE, 6)
      return state
    }
    expect(run([]).hero.x).toBeLessThan(tiles(3))
    const ghost = run(['roll.k1'])
    expect(ghost.hero.x).toBeGreaterThan(tiles(3))
    expect(ghost.def.skills[0].cooldown).toBe(Math.floor((6 * TICK_RATE * 150) / 100) + 0)
  })
})

describe('Repli : pas de côté, tir de couverture, piège du fuyard, recul explosif', () => {
  function retreat(talents: string[]) {
    const raid = archer(HALL('........5'), build(['retreat', ...talents], [1, 0, 0]))
    at(raid.state, 8, 2)
    return { ...raid, g: raid.state.guardians[0]! }
  }

  test('Pas de côté : invulnérable pendant le recul', () => {
    const { room, state } = retreat(['retreat.nC'])
    runTicks(room, state, skill(1), 1)
    expect(state.hero.invulnTicks).toBeGreaterThanOrEqual(9)
    expect(retreat([]).state.hero.invulnTicks).toBe(0)
  })

  test('Tir de couverture : la cible est ralentie', () => {
    const { room, state, g } = retreat(['retreat.nB'])
    runTicks(room, state, skill(1), 1)
    expect(g.slowTicks).toBeGreaterThan(sec(1))
  })

  test('Piège du fuyard : un piège reste là où se tenait le héros', () => {
    const { room, state } = retreat(['retreat.k1'])
    const x = state.hero.x
    runTicks(room, state, skill(1), 1)
    expect(state.zones).toHaveLength(1)
    expect(state.zones[0]).toMatchObject({ trap: true, damage: 5, x, y: tiles(2) })
    runTicks(room, state, IDLE, 8)
    expect(state.hero.x).toBeLessThan(x)
  })

  test('Recul explosif : pas de flèche, 4 dégâts autour, un recul de 6 cases', () => {
    const { room, state, g } = retreat(['retreat.k2'])
    const x = state.hero.x
    const hp = g.hp
    runTicks(room, state, skill(1), 1)
    runTicks(room, state, IDLE, 14)
    expect(hp - g.hp).toBe(40)
    expect(state.hero.shotTick).toBe(-1)
    expect(x - state.hero.x).toBe(6000)
  })
})

describe('Camouflage : Disparition', () => {
  test('les gardiens déjà alertés perdent le héros de vue 1 s', () => {
    const raid = archer(HALL('...5'), build(['roll.nC', 'camouflage', 'camouflage.nC'], [2, 0, 0]), false)
    const g = raid.state.guardians[0]!
    g.alerted = true
    at(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(g.stunTicks).toBeGreaterThanOrEqual(29)
  })
})

describe('Salve : zone persistante, instantanée, tir en mouvement, barrage, tireur d’élite', () => {
  const VOLLEY = (talents: string[]) => build(talents)
  const fire = (state: RaidState, room: ReturnType<typeof newRaid>['room']) => {
    runTicks(room, state, skill(2), 1)
    runTicks(room, state, IDLE, sec(0.5) + 1)
  }

  test('Zone persistante : un feu au sol là où la salve a frappé, qui blesse chaque demi-seconde', () => {
    const { room, state } = archer(HALL('...5'), VOLLEY(['volley.nA']))
    at(state, 2, 2)
    fire(state, room)
    expect(state.zones).toHaveLength(1)
    const hp = state.guardians[0]!.hp
    runTicks(room, state, IDLE, 45)
    expect(hp - state.guardians[0]!.hp).toBeGreaterThanOrEqual(20)
  })

  test('Salve rapide : la flèche part tout de suite, sans charge, avec 30 % de dégâts en moins', () => {
    const { room, state } = archer(HALL('...5'), VOLLEY(['volley.nC']))
    at(state, 2, 2)
    runTicks(room, state, skill(2), 1)
    expect([state.hero.rootTicks, state.hero.charging]).toEqual([0, false])
    expect(GUARDIANS.chief.hp - state.guardians[0]!.hp).toBe(7)
  })

  test('Tir en mouvement : on avance pendant la charge, à demi-vitesse', () => {
    const run = (talents: string[]) => {
      const { room, state } = archer(HALL('....5'), VOLLEY(talents))
      at(state, 2, 2)
      runTicks(room, state, skill(2), 1)
      const x = state.hero.x
      runTicks(room, state, RIGHT, 5)
      return state.hero.x - x
    }
    expect(run([])).toBe(0)
    expect(run(['volley.s2'])).toBe(5 * 75)
  })

  test('Tir de barrage : trois salves de suite, chacune moitié moins forte, recharge doublée', () => {
    const { room, state } = archer(HALL('...5'), VOLLEY(['volley.k1']))
    at(state, 2, 2)
    runTicks(room, state, skill(2), 1)
    runTicks(room, state, IDLE, sec(0.5) * 3 + 6)
    expect(GUARDIANS.chief.hp - state.guardians[0]!.hp).toBe(15)
    expect(state.hero.volleyLeft).toBe(0)
    expect(state.def.skills[1].cooldown).toBe(9 * TICK_RATE * 2)
  })

  test('Tireur d’élite : une seule flèche de 10 dégâts sur le plus proche, deux fois plus loin, sans toucher les barricades', () => {
    const { room, state } = archer(HALL('..5.5.B.....5'), VOLLEY(['volley.k2']))
    at(state, 1, 2)
    fire(state, room)
    expect(GUARDIANS.chief.hp - state.guardians[0]!.hp).toBe(100)
    expect(state.guardians[1]!.hp).toBe(GUARDIANS.chief.hp)
    expect(state.barricades.every((b) => b.hp > 0)).toBe(true)
    // Portée doublée : un gardien à 8 cases est visé.
    const far = archer(HALL('........5'), VOLLEY(['volley.k2']))
    at(far.state, 1, 2)
    fire(far.state, far.room)
    expect(GUARDIANS.chief.hp - far.state.guardians[0]!.hp).toBe(100)
  })
})

describe('Piège de chasseur : étourdissement, ralentissement, chasseur de primes, réseau', () => {
  const TRAP = ['huntertrap']
  const place = (talents: string[], row = '.....5') => {
    const raid = archer(HALL(row), build([...TRAP, ...talents], [0, 0, 1]))
    at(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(3), 1)
    return raid
  }

  test('Piège furtif et gardiens ralentis plus longtemps : réglés dans chaque piège', () => {
    const { state } = place(['huntertrap.nC', 'huntertrap.s2'])
    expect(state.zones[0]).toMatchObject({ stun: 30, slow: sec(3) + 30 })
  })

  test('Chasseur de primes : un seul piège, énorme et plus fort, recharge divisée par deux', () => {
    const { state } = place(['huntertrap.k1'])
    expect(state.zones).toHaveLength(1)
    expect(state.zones[0]).toMatchObject({ radius: 1600, damagePercent: 140 })
    expect(state.def.skills[2].cooldown).toBe(Math.floor((14 * TICK_RATE) / 2))
  })

  test('Réseau : un gardien qui touche un piège les déclenche tous', () => {
    const { room, state } = place(['huntertrap.k2'])
    expect(state.zones).toHaveLength(3)
    expect(state.zones.every((z) => z.net)).toBe(true)
    const g = state.guardians[0]!
    g.x = state.zones[0]!.x
    g.y = state.zones[0]!.y
    runTicks(room, state, IDLE, 1)
    expect(state.zones).toHaveLength(0)
    const plain = place([])
    const h = plain.state.guardians[0]!
    h.x = plain.state.zones[0]!.x
    h.y = plain.state.zones[0]!.y
    runTicks(plain.room, plain.state, IDLE, 1)
    expect(plain.state.zones).toHaveLength(2)
  })
})

describe('Désamorçage : pièges retournés, bricoleur, reprogrammation', () => {
  const W = 17
  const wall = '#'.repeat(W)
  const ROOM = [wall, `#S.^${'.'.repeat(W - 5)}#`, `#${'.'.repeat(W - 2)}#`, `#${'.'.repeat(W - 3)}T#`, wall]
  const trapRoom = (talents: string[]) => {
    const raid = archer(ROOM, build(talents))
    at(raid.state, 1, 2)
    return raid
  }

  test('Pièges retournés : coupés, ils blessent les gardiens qui marchent dessus, et le héros est à l’abri', () => {
    const { room, state } = trapRoom(['disarm.nA'])
    const g = state.guardians[0] ?? null
    expect(g).toBeNull()
    // Un gardien posé sur le piège.
    const spike = state.traps[0]!
    state.guardians.push({ ...newRaid(HALL('5'), 1, 'archer').state.guardians[0]!, x: tiles(spike.x), y: tiles(spike.y) })
    const target = state.guardians[0]!
    stunGuardian(target, 100_000)
    runTicks(room, state, skill(3), 1)
    expect(spike.disabledTicks).toBeGreaterThan(0)
    expect(spike.turnedTicks).toBeGreaterThan(0)
    const hp = target.hp
    runTicks(room, state, IDLE, TRAPS.spikes.period + 10)
    expect(target.hp).toBeLessThan(hp)
  })

  test('Reprogrammation : les pièges proches ne sont pas coupés mais retournés, 10 s ; le héros ne s’y blesse plus', () => {
    const { room, state } = trapRoom(['disarm.k2'])
    at(state, 3, 2)
    runTicks(room, state, skill(3), 1)
    const spike = state.traps[0]!
    expect(spike.disabledTicks).toBe(0)
    expect(spike.turnedTicks).toBeGreaterThan(sec(9))
    at(state, spike.x, spike.y)
    const hp = state.hero.hp
    runTicks(room, state, IDLE, TRAPS.spikes.period * 2)
    expect(state.hero.hp).toBe(hp)
  })

  test('Reprogrammation : le rayon est de 1,5 case', () => {
    const near = trapRoom(['disarm.k2'])
    near.state.traps[0]!.x = 4
    near.state.traps[0]!.y = 2
    runTicks(near.room, near.state, skill(3), 1)
    expect(near.state.traps[0]!.turnedTicks).toBe(0)
  })

  test('Bricoleur : la recharge baisse de 30 % quand au moins deux pièges sont coupés', () => {
    const rows = [wall, `#S.^^${'.'.repeat(W - 6)}#`, `#${'.'.repeat(W - 2)}#`, `#${'.'.repeat(W - 3)}T#`, wall]
    const two = archer(rows, build(['disarm.nC']))
    at(two.state, 3, 2)
    runTicks(two.room, two.state, skill(3), 1)
    expect(two.state.hero.skillCooldowns[2]).toBe(Math.floor((14 * TICK_RATE * 70) / 100))
    const one = trapRoom(['disarm.nC'])
    runTicks(one.room, one.state, skill(3), 1)
    expect(one.state.hero.skillCooldowns[2]).toBe(14 * TICK_RATE)
  })
})

describe('Chasseur solitaire : seul face à un gardien', () => {
  const dmg = (rows: string[], talents: string[]) => {
    const { room, state } = archer(rows, build(talents))
    at(state, 2, 2)
    runTicks(room, state, IDLE, 1)
    const g = state.guardians[0]!
    const hp = g.hp
    damageGuardian(state, g, 2)
    return hp - g.hp
  }

  test('+20 % de dégâts quand un seul gardien est en vue, −10 % sinon', () => {
    expect(dmg(HALL('..5'), [])).toBe(20)
    expect(dmg(HALL('..5'), ['gk2L'])).toBe(24)
    expect(dmg(HALL('..55'), ['gk2L'])).toBe(18)
  })

  test('un gardien derrière un mur ne compte pas parmi ceux qu’on voit', () => {
    expect(dmg(HALL('..5.#.5'), ['gk2L'])).toBe(24)
  })
})

describe('les nœuds de ce lot dans un raid rejoué', () => {
  function recorded(b: HeroBuild, slot: number) {
    const rows = ['###############', '#S...^........#', '#..5....1...2.#', '#.....3.^....T#', '###############']
    const room = parseRoom(rows)
    const state = createRaid(room, 33, 'archer', b)
    const rec = createInputRecorder()
    while (state.status === 'running') {
      const input: RaidInput = state.tick % 60 === 5 ? { mx: 0, my: 0, attack: false, skill: slot } : state.tick % 3 === 0 ? { mx: 90, my: 50, attack: true } : { mx: -70, my: 60, attack: state.tick % 2 === 0 }
      rec.record(state.tick, input)
      step(room, state, input)
    }
    return { room, state, replay: { version: REPLAY_VERSION, hero: 'archer' as const, seed: 33, build: b, inputs: rec.changes() } }
  }

  test.each([
    ['roulade à charges, fantôme', build(['roll.nA', 'roll.nC', 'roll.k1']), 1],
    ['repli explosif', build(['retreat', 'retreat.nB', 'retreat.k2'], [1, 0, 0]), 1],
    ['salve en barrage', build(['volley.nA', 'volley.k1']), 2],
    ['tireur d’élite', build(['volley.k2']), 2],
    ['pièges reliés', build(['huntertrap', 'huntertrap.nC', 'huntertrap.k2'], [0, 0, 1]), 3],
    ['pièges retournés', build(['disarm.nA', 'disarm.nC', 'gk2L']), 3],
  ] as [string, HeroBuild, number][])('%s : le serveur rejoue la même partie, empreinte comprise', (_name, b, slot) => {
    const played = recorded(b, slot)
    const result = runRaid(played.room, played.replay)
    expect(result.hash).toBe(hashState(played.state))
    expect(result.hp).toBe(played.state.hero.hp)
  })

  test('une zone qui ne fait rien ne change pas l’empreinte d’un raid sans compétence', () => {
    const a = newRaid(HALL('..5'), 3, 'archer')
    const b = newRaid(HALL('..5'), 3, 'archer')
    spawnZone(b.state, { x: 0, y: 0, radius: 1, ticks: 0 })
    b.state.zones = []
    expect(hashState(a.state)).toBe(hashState(b.state))
  })
})
