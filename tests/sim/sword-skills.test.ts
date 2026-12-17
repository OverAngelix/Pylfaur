import { describe, expect, test } from 'vitest'
import {
  GUARDIANS, HEROES, HERO_SKILLS, REPLAY_VERSION, TALENTS, TALENT_ROOTS, TICK_RATE, UNIT, applyBuild, createInputRecorder, createRaid, hashState, isSealed, parseRoom,
  pathTo, rootGuardian, runRaid, skillOptions, step, stunGuardian, talentNeighbors, talentNode, validateBuild,
} from '@pylfaur/sim'
import type { GuardianKind, HeroBuild, RaidInput, RaidState } from '@pylfaur/sim'
import { IDLE, newRaid, runTicks } from './helpers.ts'

const tiles = (x: number) => x * UNIT + UNIT / 2
const skill = (n: number): RaidInput => ({ mx: 0, my: 0, attack: false, skill: n })
const ATTACK: RaidInput = { mx: 0, my: 0, attack: true }
const sec = (s: number) => s * TICK_RATE
const HALL = (row: string) => ['###############', '#S............#', `#${row.padEnd(13, '.')}#`, '#............T#', '###############']
const char = (kind: GuardianKind) => GUARDIANS[kind].char

// Un build : les nœuds sur le chemin de chaque objectif, et la compétence équipée à chaque emplacement.
function made(goals: string[], slots: [number, number, number] = [0, 0, 0]): HeroBuild {
  const talents = new Set<string>()
  for (const goal of goals) for (const id of pathTo('sword', goal)) talents.add(id)
  return { slots, talents: [...talents] }
}
const QUAKE = made(['quake'], [1, 0, 0])
const DEATHBLOW = made(['deathblow'], [2, 0, 0])
const WIND = made(['secondwind'], [0, 1, 0])
const LUST = made(['bloodlust'], [0, 2, 0])
const FURY = made(['fury'], [0, 0, 1])
const DIVINE = made(['divine'], [0, 0, 2])

// L'épéiste dans cette salle : les gardiens sont cloués sur place (immobilisés, ils frappent encore) ou étourdis (ils ne font rien).
function sword(rows: string[], b: HeroBuild, seed = 1, freeze: 'root' | 'stun' | false = 'root') {
  const raid = newRaid(rows, seed, 'sword', b)
  for (const g of raid.state.guardians) {
    if (freeze === 'root') rootGuardian(g, 100_000)
    else if (freeze === 'stun') stunGuardian(g, 100_000)
  }
  return raid
}
const place = (state: RaidState, x: number, y: number) => {
  state.hero.x = tiles(x)
  state.hero.y = tiles(y)
}
const lost = (state: RaidState, i: number) => GUARDIANS[state.guardians[i]!.kind].hp - state.guardians[i]!.hp
const fire = (n: number, build: HeroBuild, row = '.1', seed = 1) => {
  const raid = sword(HALL(row), build, seed)
  place(raid.state, 2, 2)
  runTicks(raid.room, raid.state, skill(n), 1)
  return raid
}

describe('l’épéiste : catalogue et arbre', () => {
  test('chaque emplacement a trois compétences : la base, puis les deux à débloquer', () => {
    expect([0, 1, 2].map((slot) => skillOptions('sword', slot as 0 | 1 | 2).map((s) => s.id))).toEqual([
      ['whirlwind', 'quake', 'deathblow'], ['guard', 'secondwind', 'bloodlust'], ['charge', 'fury', 'divine'],
    ])
    expect(HERO_SKILLS.sword.every((options) => options.length === 3)).toBe(true)
  })

  test('les builds types sont valides, les six nœuds de déblocage ne sont plus scellés', () => {
    for (const id of ['quake', 'deathblow', 'secondwind', 'bloodlust', 'fury', 'divine']) expect(isSealed('sword', talentNode('sword', id)!), id).toBe(false)
    for (const b of [QUAKE, DEATHBLOW, WIND, LUST, FURY, DIVINE]) expect(validateBuild('sword', b, 50).ok, JSON.stringify(b.slots)).toBe(true)
  })

  test('trois nœuds seulement restent scellés, dont la liste est connue', () => {
    expect(TALENTS.sword.filter((n) => isSealed('sword', n)).map((n) => n.id).sort()).toEqual(['fury.k2', 'guard.k2', 'whirlwind.k1'])
  })

  test('tout nœud actif est atteignable depuis le centre par des nœuds actifs', () => {
    const reached = new Set<string>(TALENT_ROOTS)
    const queue = [...TALENT_ROOTS]
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      for (const next of talentNeighbors('sword', id)) {
        const node = talentNode('sword', next)
        if (node && !reached.has(next) && !isSealed('sword', node)) {
          reached.add(next)
          queue.push(next)
        }
      }
    }
    expect(TALENTS.sword.filter((n) => !isSealed('sword', n) && !reached.has(n.id)).map((n) => n.id)).toEqual([])
  })

  test('équipée, la compétence prend la place de celle de base', () => {
    expect(applyBuild(HEROES.sword, QUAKE).skills[0].id).toBe('quake')
    expect(applyBuild(HEROES.sword, FURY).skills[2].id).toBe('fury')
  })
})

describe('Séisme', () => {
  test('2 dégâts et 1,5 s d’étourdissement aux gardiens dans 3 cases', () => {
    const { state } = fire(1, QUAKE, '.1')
    expect(lost(state, 0)).toBe(20)
    expect(state.guardians[0]!.stunTicks).toBeGreaterThanOrEqual(sec(1.5) - 1)
  })

  test('un gardien trop loin n’est pas touché', () => {
    const raid = sword(HALL('.......1'), QUAKE)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(lost(raid.state, 0)).toBe(0)
  })

  test('l’onde lourde allonge l’étourdissement, la réplique frappe une seconde plus tard', () => {
    const long = fire(1, made(['quake', 'quake.nA'], [1, 0, 0])).state.guardians[0]!.stunTicks
    expect(long).toBeGreaterThan(fire(1, QUAKE).state.guardians[0]!.stunTicks)
    const echo = fire(1, made(['quake.nC'], [1, 0, 0]))
    const first = lost(echo.state, 0)
    runTicks(echo.room, echo.state, IDLE, sec(1) + 2)
    expect(lost(echo.state, 0)).toBeGreaterThan(first)
  })

  test('Cataclysme : rayon et étourdissement ×2, mais le héros est cloué', () => {
    const raid = sword(HALL('.......1'), made(['quake.k1'], [1, 0, 0]))
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(lost(raid.state, 0)).toBeGreaterThan(0)
    expect(raid.state.hero.rootTicks).toBeGreaterThan(20)
  })

  test('Fissure : une ligne de 8 cases, 4 dégâts', () => {
    const raid = sword(HALL('.1....1....1'), made(['quake.k2'], [1, 0, 0]))
    place(raid.state, 2, 2)
    raid.state.hero.faceX = 127
    raid.state.hero.faceY = 0
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(lost(raid.state, 0)).toBe(40)
    expect(lost(raid.state, 1)).toBe(40)
    expect(lost(raid.state, 2)).toBe(0)
  })

  test('« Failles » : un gardien étourdi prend plus de dégâts', () => {
    const plain = fire(1, QUAKE)
    const weak = fire(1, made(['quake.nB'], [1, 0, 0]))
    expect(lost(weak.state, 0)).toBeGreaterThanOrEqual(lost(plain.state, 0))
    stunGuardian(weak.state.guardians[0]!, 100)
    const before = weak.state.guardians[0]!.hp
    runTicks(weak.room, weak.state, ATTACK, 1)
    expect(before - weak.state.guardians[0]!.hp).toBeGreaterThan(10)
  })
})

describe('Frappe fatale', () => {
  const FIRST = 'x'
  void FIRST
  test('la lame se charge 0,4 s, puis 12 dégâts : un soldat tombe, le chef survit', () => {
    const raid = sword(HALL('.1'), DEATHBLOW)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(raid.state.guardians[0]!.hp).toBe(GUARDIANS.soldier.hp)
    expect(raid.state.hero.rootTicks).toBeGreaterThan(0)
    runTicks(raid.room, raid.state, IDLE, 13)
    expect(raid.state.guardians[0]!.hp).toBe(0)

    const boss = sword(HALL(`.${char('chief')}`), DEATHBLOW)
    place(boss.state, 2, 2)
    runTicks(boss.room, boss.state, skill(1), 14)
    expect(lost(boss.state, 0)).toBe(120)
    expect(boss.state.guardians[0]!.hp).toBeGreaterThan(0)
  })

  test('rien devant : elle ne part pas', () => {
    const raid = sword(HALL('.......1'), DEATHBLOW)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(raid.state.hero.skillCooldowns[0]).toBe(0)
  })

  test('« Coup du destin » double les dégâts', () => {
    const raid = sword(HALL(`.${char('chief')}`), made(['deathblow.k1'], [2, 0, 0]))
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 14)
    expect(lost(raid.state, 0)).toBe(180)
  })

  test('l’exécution tue un gardien sous 15 % de vie, chef compris', () => {
    const raid = sword(HALL(`.${char('chief')}`), made(['deathblow.k2'], [2, 0, 0]))
    place(raid.state, 2, 2)
    raid.state.guardians[0]!.hp = 20
    runTicks(raid.room, raid.state, skill(1), 14)
    expect(raid.state.guardians[0]!.hp).toBe(0)
  })

  test('un gardien tué rend la moitié de la recharge', () => {
    const raid = sword(HALL('.1'), made(['deathblow.nC'], [2, 0, 0]))
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 14)
    expect(raid.state.hero.skillCooldowns[0]).toBeLessThan(sec(10) * 0.6)
  })
})

describe('Second souffle', () => {
  test('rend 30 % de la vie maximale, sans la dépasser', () => {
    const raid = sword(HALL(''), WIND)
    raid.state.hero.hp = 40
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.hp).toBe(40 + 36)
    raid.state.hero.hp = HEROES.sword.maxHp - 5
    raid.state.hero.skillCooldowns[1] = 0
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.hp).toBe(HEROES.sword.maxHp)
  })

  test('les soins sont plus forts avec l’arbre', () => {
    const raid = sword(HALL(''), made(['secondwind', 'g2L0', 'g2L1'], [0, 1, 0]))
    raid.state.hero.hp = 40
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.hp).toBeGreaterThan(40 + 36)
  })

  test('le soin en trop devient une barrière', () => {
    const raid = sword(HALL(''), made(['secondwind.nC'], [0, 1, 0]))
    raid.state.hero.hp = HEROES.sword.maxHp - 10
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.hp).toBe(HEROES.sword.maxHp)
    expect(raid.state.hero.barrier).toBeGreaterThan(0)
  })

  test('un soin étalé sur 8 s, 50 % plus fort', () => {
    const raid = sword(HALL(''), made(['secondwind.k2'], [0, 1, 0]))
    raid.state.hero.hp = 10
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.hp).toBeLessThan(25)
    runTicks(raid.room, raid.state, IDLE, sec(8) + 5)
    expect(raid.state.hero.hp).toBeGreaterThanOrEqual(10 + 50)
  })

  test('se lance seul sous 25 % de vie, une seule fois', () => {
    const raid = sword(HALL(''), made(['secondwind.k1'], [0, 1, 0]))
    raid.state.hero.hp = 20
    runTicks(raid.room, raid.state, IDLE, 1)
    expect(raid.state.hero.hp).toBeGreaterThan(40)
    expect(raid.state.hero.skillCooldowns[1]).toBeGreaterThan(0)
    raid.state.hero.hp = 20
    runTicks(raid.room, raid.state, IDLE, 1)
    expect(raid.state.hero.hp).toBe(20)
  })
})

describe('Soif de sang', () => {
  test('chaque coup donné rend 2 PV pendant 8 s, puis plus rien', () => {
    const raid = sword(HALL('.1'), LUST, 1, 'stun')
    place(raid.state, 2, 2)
    raid.state.hero.hp = 50
    runTicks(raid.room, raid.state, skill(2), 1)
    runTicks(raid.room, raid.state, ATTACK, 1)
    expect(raid.state.hero.hp).toBe(52)
    runTicks(raid.room, raid.state, IDLE, sec(8) + 5)
    const hp = raid.state.hero.hp
    runTicks(raid.room, raid.state, ATTACK, 20)
    expect(raid.state.hero.hp).toBe(hp)
  })

  test('un gardien tué rend des PV en plus', () => {
    const raid = sword(HALL('.1'), made(['bloodlust.s2'], [0, 2, 0]), 1, 'stun')
    place(raid.state, 2, 2)
    raid.state.guardians[0]!.hp = 5
    raid.state.hero.hp = 50
    runTicks(raid.room, raid.state, skill(2), 1)
    runTicks(raid.room, raid.state, ATTACK, 1)
    expect(raid.state.hero.hp).toBeGreaterThanOrEqual(50 + 2 + 3)
  })

  test('la cruauté : plus de dégâts, mais chaque coup coûte 1 PV', () => {
    const raid = sword(HALL('.1'), made(['bloodlust.k2'], [0, 2, 0]), 1, 'stun')
    place(raid.state, 2, 2)
    raid.state.hero.hp = 50
    runTicks(raid.room, raid.state, skill(2), 1)
    runTicks(raid.room, raid.state, ATTACK, 1)
    expect(raid.state.hero.hp).toBe(50 + 2 - 1)
  })
})

describe('Fureur', () => {
  test('attaque plus rapide et +1 dégât par coup pendant 6 s', () => {
    const plain = sword(HALL('.1'), FURY)
    place(plain.state, 2, 2)
    runTicks(plain.room, plain.state, ATTACK, 1)
    expect(lost(plain.state, 0)).toBe(10)
    const angry = sword(HALL('.1'), FURY)
    place(angry.state, 2, 2)
    runTicks(angry.room, angry.state, skill(3), 1)
    runTicks(angry.room, angry.state, ATTACK, 1)
    expect(lost(angry.state, 0)).toBe(20)
    expect(angry.state.hero.attackCooldown).toBeLessThan(plain.state.hero.attackCooldown)
  })

  test('elle prend fin au bout de 6 s', () => {
    const raid = sword(HALL('.1'), FURY)
    runTicks(raid.room, raid.state, skill(3), 1)
    expect(raid.state.hero.buffs.furyTicks).toBeGreaterThan(0)
    runTicks(raid.room, raid.state, IDLE, sec(6) + 2)
    expect(raid.state.hero.buffs.furyTicks).toBe(0)
  })

  test('« Frénésie » : plus de vitesse d’attaque, mais ni Garde ni Second souffle', () => {
    const raid = sword(HALL('.1'), made(['fury.k1'], [0, 0, 1]))
    runTicks(raid.room, raid.state, skill(3), 1)
    expect(raid.state.hero.buffs.furySpeed).toBe(100)
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.invulnTicks).toBe(0)
  })

  test('le troisième coup frappe plus fort', () => {
    const raid = sword(HALL(`.${char('chief')}`), made(['fury.nB'], [0, 0, 1]))
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(3), 1)
    const taken: number[] = []
    let last = raid.state.guardians[0]!.hp
    for (let i = 0; i < 90 && taken.length < 3; i++) {
      runTicks(raid.room, raid.state, ATTACK, 1)
      const now = raid.state.guardians[0]!.hp
      if (now < last) taken.push(last - now)
      last = now
    }
    expect(taken[2]).toBeGreaterThan(taken[0]!)
  })
})

describe('Charge', () => {
  test('traverse les gardiens et leur inflige des dégâts', () => {
    const raid = sword(HALL('.1.'), made(['charge.nA', 'fury'], [0, 0, 0]))
    place(raid.state, 1, 2)
    raid.state.hero.faceX = 127
    raid.state.hero.faceY = 0
    runTicks(raid.room, raid.state, skill(3), 8)
    expect(lost(raid.state, 0)).toBeGreaterThanOrEqual(20)
  })

  test('sans le nœud, la charge ne blesse personne', () => {
    const raid = sword(HALL('.1.'), DEFAULT_PLAIN)
    place(raid.state, 1, 2)
    runTicks(raid.room, raid.state, skill(3), 8)
    expect(lost(raid.state, 0)).toBe(0)
  })

  test('après une charge, le prochain coup fait plus de dégâts (k2)', () => {
    const raid = sword(HALL('.1'), made(['charge.k2'], [0, 0, 0]))
    place(raid.state, 4, 1)
    runTicks(raid.room, raid.state, skill(3), 8)
    expect(raid.state.hero.buffs.boom).toBeGreaterThan(0)
  })
})

const DEFAULT_PLAIN: HeroBuild = { slots: [0, 0, 0], talents: [] }

describe('Éveil des sentinelles', () => {
  test('invoque un allié qui frappe un gardien, puis disparaît au bout de 10 s', () => {
    const raid = sword(HALL('.....1'), DIVINE)
    runTicks(raid.room, raid.state, skill(3), 1)
    expect(raid.state.allies.length).toBe(1)
    runTicks(raid.room, raid.state, IDLE, sec(6))
    expect(lost(raid.state, 0)).toBeGreaterThan(0)
    runTicks(raid.room, raid.state, IDLE, sec(5))
    expect(raid.state.allies.length).toBe(0)
  })

  test('deux sentinelles avec « Renfort », quatre avec le dernier choix', () => {
    const two = sword(HALL(''), made(['divine.nA'], [0, 0, 2]))
    runTicks(two.room, two.state, skill(3), 1)
    expect(two.state.allies.length).toBe(2)
    const four = sword(HALL(''), made(['divine.k2'], [0, 0, 2]))
    runTicks(four.room, four.state, skill(3), 1)
    expect(four.state.allies.length).toBe(4)
  })

  test('une seule sentinelle 4 fois plus forte', () => {
    const raid = sword(HALL(''), made(['divine.k1'], [0, 0, 2]))
    runTicks(raid.room, raid.state, skill(3), 1)
    expect(raid.state.allies.length).toBe(1)
    expect(raid.state.allies[0]!.power).toBe(4)
  })
})

describe('Tourbillon et Garde améliorés', () => {
  test('le Tourbillon achève les gardiens affaiblis et rend de la vie', () => {
    const weak = sword(HALL('.1'), made(['whirlwind.s1'], [0, 0, 0]))
    place(weak.state, 2, 2)
    weak.state.guardians[0]!.hp = 10
    runTicks(weak.room, weak.state, skill(1), 1)
    expect(weak.state.guardians[0]!.hp).toBe(0)
    const leech = sword(HALL('.1'), made(['whirlwind.k2'], [0, 0, 0]), 1, 'stun')
    place(leech.state, 2, 2)
    leech.state.hero.hp = 50
    runTicks(leech.room, leech.state, skill(1), 1)
    expect(leech.state.hero.hp).toBe(51)
  })

  test('la riposte renvoie une part des coups pendant la garde', () => {
    const raid = sword(HALL('.1'), made(['guard.s1', 'guard.nC'], [0, 0, 0]), 1, false)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(2), 1)
    const hp = raid.state.hero.hp
    runTicks(raid.room, raid.state, IDLE, 20)
    expect(raid.state.hero.hp).toBe(hp)
    expect(raid.state.guardians[0]!.hp).toBeLessThan(GUARDIANS.soldier.hp)
  })

  test('« Mur de fer » : invulnérable 3 s, mais cloué sur place', () => {
    const raid = sword(HALL(''), made(['guard.k1'], [0, 0, 0]))
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.invulnTicks).toBeGreaterThan(sec(2.5))
    expect(raid.state.hero.rootTicks).toBeGreaterThan(sec(2.5))
  })
})

describe('Acharnement', () => {
  test('un coup mortel laisse 1 PV, une seule fois par raid', () => {
    const b = made(['gk2L'], [0, 0, 0])
    const raid = sword(HALL('.1'), b, 1, false)
    place(raid.state, 2, 2)
    raid.state.hero.hp = 1
    runTicks(raid.room, raid.state, IDLE, 6)
    expect(raid.state.hero.hp).toBeGreaterThan(0)
    expect(raid.state.status).toBe('running')
    raid.state.hero.hp = 1
    raid.state.hero.invulnTicks = 0
    runTicks(raid.room, raid.state, IDLE, 80)
    expect(raid.state.status).toBe('dead')
  })
})

describe('déterminisme', () => {
  const builds: [string, HeroBuild][] = [['séisme', QUAKE], ['frappe fatale', DEATHBLOW], ['second souffle', WIND], ['soif de sang', LUST], ['fureur', FURY], ['éveil', DIVINE]]
  test.each(builds)('%s : le rejeu donne le même résultat que le direct, deux fois de suite', (_name, b) => {
    const room = parseRoom(HALL('.1..2.1'))
    const state = createRaid(room, 5, 'sword', b)
    const recorder = createInputRecorder()
    for (let t = 0; state.status === 'running'; t++) {
      const input: RaidInput = { mx: t % 90 < 60 ? 100 : -40, my: 0, attack: true, skill: 1 + (t % 3) }
      recorder.record(t, input)
      step(room, state, input)
    }
    const replay = { version: REPLAY_VERSION, hero: 'sword' as const, seed: 5, inputs: recorder.changes(), build: b }
    const a = runRaid(room, replay)
    expect(runRaid(room, replay).hash).toBe(a.hash)
    expect(a.hash).toBe(hashState(state))
  })
})
