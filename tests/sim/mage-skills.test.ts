import { describe, expect, test } from 'vitest'
import {
  GUARDIANS, HEROES, HERO_SKILLS, REPLAY_VERSION, TALENTS, TALENT_ROOTS, TICK_RATE, UNIT, applyBuild, createInputRecorder, createRaid, createReplayPlayer, hashState, isSealed, parseRoom,
  pathTo, rootGuardian, runRaid, skillOptions, step, stunGuardian, talentNeighbors, talentNode, validateBuild,
} from '@pylfaur/sim'
import type { HeroBuild, RaidInput, RaidState } from '@pylfaur/sim'
import { IDLE, newRaid, runTicks } from './helpers.ts'

const tiles = (x: number) => x * UNIT + UNIT / 2
const skill = (n: number): RaidInput => ({ mx: 0, my: 0, attack: false, skill: n })
const sec = (s: number) => s * TICK_RATE
const HALL = (row: string) => ['###############', '#S............#', `#${row.padEnd(13, '.')}#`, '#............T#', '###############']

function made(goals: string[], slots: [number, number, number] = [0, 0, 0]): HeroBuild {
  const talents = new Set<string>()
  for (const goal of goals) for (const id of pathTo('mage', goal)) talents.add(id)
  return { slots, talents: [...talents] }
}
const NOVA = made(['frostnova'], [1, 0, 0])
const CHAIN = made(['chainlightning'], [2, 0, 0])
const RIFT = made(['rift'], [0, 1, 0])
const DOMINATE = made(['dominate'], [0, 2, 0])
const SANCTUARY = made(['sanctuary'], [0, 0, 1])
const TIMEBREAK = made(['timebreak'], [0, 0, 2])

// Le mage dans cette salle ; les gardiens sont étourdis (ils ne bougent ni ne frappent) ou immobilisés (ils frappent encore).
function mage(rows: string[], b: HeroBuild, freeze: 'stun' | 'root' | false = 'stun', seed = 1) {
  const raid = newRaid(rows, seed, 'mage', b)
  for (const g of raid.state.guardians) {
    if (freeze === 'stun') stunGuardian(g, 100_000)
    else if (freeze === 'root') rootGuardian(g, 100_000)
  }
  return raid
}
const place = (state: RaidState, x: number, y: number) => {
  state.hero.x = tiles(x)
  state.hero.y = tiles(y)
}
const lost = (state: RaidState, i: number) => GUARDIANS[state.guardians[i]!.kind].hp - state.guardians[i]!.hp
const dist = (state: RaidState, i: number) => Math.hypot(state.guardians[i]!.x - state.hero.x, state.guardians[i]!.y - state.hero.y)

describe('rayon d’impact de l’attaque de base', () => {
  test.each([
    [[], 1000, false],
    [['impactWide'], 1250, false],
    [['impactWave'], 1500, true],
  ] as const)('le build %j donne un rayon de %i unités', (goals, radius, hitsDiagonal) => {
    const build = made([...goals])
    expect(validateBuild('mage', build, 10).ok).toBe(true)
    const raid = mage(['########', '#S.1...#', '#...1.T#', '########'], build)
    expect(raid.state.def.attack.splash).toBe(radius)
    expect(raid.state.def.attack.range).toBe(HEROES.mage.attack.range)
    runTicks(raid.room, raid.state, { mx: 0, my: 0, attack: true }, 1)
    expect(lost(raid.state, 0)).toBeGreaterThan(0)
    expect(lost(raid.state, 1) > 0).toBe(hitsDiagonal)
  })

  test('les nœuds de portée conservent le rayon de base de l’archer', () => {
    const build: HeroBuild = { slots: [0, 0, 0], talents: ['g2L0'] }
    expect(applyBuild(HEROES.archer, build).attack.splash).toBe(0)
  })
})

describe('le mage : catalogue et arbre', () => {
  test('chaque emplacement a trois compétences : la base, puis les deux à débloquer', () => {
    expect([0, 1, 2].map((slot) => skillOptions('mage', slot as 0 | 1 | 2).map((s) => s.id))).toEqual([
      ['fireball', 'frostnova', 'chainlightning'], ['blink', 'rift', 'dominate'], ['barrier', 'sanctuary', 'timebreak'],
    ])
    expect(HERO_SKILLS.mage.every((options) => options.length === 3)).toBe(true)
  })

  test('aucun nœud du mage n’est scellé, et tous s’atteignent depuis le centre', () => {
    expect(TALENTS.mage.filter((n) => isSealed('mage', n)).map((n) => n.id)).toEqual([])
    const reached = new Set<string>(TALENT_ROOTS)
    const queue = [...TALENT_ROOTS]
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      for (const next of talentNeighbors('mage', id)) {
        if (!reached.has(next) && talentNode('mage', next)) {
          reached.add(next)
          queue.push(next)
        }
      }
    }
    expect(TALENTS.mage.filter((n) => !reached.has(n.id)).map((n) => n.id)).toEqual([])
  })

  test('les builds types sont valides', () => {
    for (const b of [NOVA, CHAIN, RIFT, DOMINATE, SANCTUARY, TIMEBREAK]) expect(validateBuild('mage', b, 50).ok, JSON.stringify(b.slots)).toBe(true)
  })

  test('équipée, la compétence prend la place de celle de base', () => {
    expect(applyBuild(HEROES.mage, NOVA).skills[0].id).toBe('frostnova')
    expect(applyBuild(HEROES.mage, TIMEBREAK).skills[2].id).toBe('timebreak')
  })
})

describe('Nova de givre', () => {
  // Un soldat est de mêlée : face à lui le mage perd 20 % (triangle des affinités), d'où 16 et non 20.
  test('2 dégâts (16 dixièmes face à un soldat) et un ralentissement de 3 s dans 2,5 cases', () => {
    const raid = mage(HALL('.1'), NOVA)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(lost(raid.state, 0)).toBe(16)
    expect(raid.state.guardians[0]!.slowTicks).toBeGreaterThan(sec(2.8))
  })

  test('rien à portée : elle ne part pas', () => {
    const raid = mage(HALL('.......1'), NOVA)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(raid.state.hero.skillCooldowns[0]).toBe(0)
  })

  test('le gel étourdit, le champ de givre ne blesse pas mais ralentit', () => {
    const frozen = mage(HALL('.1'), made(['frostnova.nA'], [1, 0, 0]), false)
    place(frozen.state, 2, 2)
    runTicks(frozen.room, frozen.state, skill(1), 1)
    expect(frozen.state.guardians[0]!.stunTicks).toBeGreaterThan(sec(0.9))
    const field = mage(HALL('.1'), made(['frostnova.k1'], [1, 0, 0]))
    place(field.state, 2, 2)
    runTicks(field.room, field.state, skill(1), 1)
    expect(lost(field.state, 0)).toBe(0)
    expect(field.state.guardians[0]!.slowTicks).toBeGreaterThan(0)
    expect(field.state.zones.some((z) => z.slow > 0)).toBe(true)
  })
})

describe('Chaîne d’éclair', () => {
  test('4, 3 puis 2 dégâts sur trois gardiens qui se suivent', () => {
    const raid = mage(HALL('.1.1.1'), CHAIN)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect([lost(raid.state, 0), lost(raid.state, 1), lost(raid.state, 2)]).toEqual([32, 24, 16])
    expect(raid.state.hero.fxPath.length).toBe(8)
  })

  test('un gardien trop loin du précédent n’est pas touché', () => {
    const raid = mage(HALL('.1......1'), CHAIN)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(lost(raid.state, 1)).toBe(0)
  })

  test('« Court-circuit » frappe tous les gardiens de la pièce, un dégât chacun', () => {
    const raid = mage(HALL('.1.1.1'), made(['chainlightning.k1'], [2, 0, 0]))
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect([0, 1, 2].map((i) => lost(raid.state, i))).toEqual([8, 8, 8])
  })

  test('des rebonds en plus avec l’arbre', () => {
    const more = mage(HALL('.1.1.1.1'), made(['chainlightning.nA'], [2, 0, 0]))
    place(more.state, 2, 2)
    runTicks(more.room, more.state, skill(1), 1)
    expect(lost(more.state, 3)).toBeGreaterThan(0)
  })
})

describe('Faille', () => {
  test('attire les gardiens proches vers le héros', () => {
    const raid = mage(HALL('....1'), RIFT)
    place(raid.state, 2, 2)
    const before = dist(raid.state, 0)
    runTicks(raid.room, raid.state, skill(2), 1)
    runTicks(raid.room, raid.state, IDLE, sec(2))
    expect(dist(raid.state, 0)).toBeLessThan(before - 1500)
  })

  test('personne à portée : elle ne part pas', () => {
    const raid = mage(HALL(''), RIFT)
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.skillCooldowns[1]).toBe(0)
  })

  test('« Singularité » : dégâts à chaque seconde, mais le héros est cloué', () => {
    const raid = mage(HALL('..1'), made(['rift.k1'], [0, 1, 0]))
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.rootTicks).toBeGreaterThan(sec(3))
    runTicks(raid.room, raid.state, IDLE, sec(2))
    expect(lost(raid.state, 0)).toBeGreaterThan(0)
  })

  test('une boule de feu dans la faille frappe plus fort', () => {
    const plain = mage(HALL('..1'), made(['rift'], [0, 1, 0]))
    const rifted = mage(HALL('..1'), made(['rift.nB'], [0, 1, 0]))
    for (const raid of [plain, rifted]) {
      place(raid.state, 2, 2)
      runTicks(raid.room, raid.state, skill(2), 1)
      runTicks(raid.room, raid.state, skill(1), 1)
    }
    expect(lost(rifted.state, 0)).toBeGreaterThan(lost(plain.state, 0))
  })
})

describe('Emprise', () => {
  test('le gardien contrôlé frappe un autre gardien, pas le héros', () => {
    const raid = mage(HALL('..1.1'), DOMINATE)
    place(raid.state, 1, 2)
    // Le gardien contrôlé agit librement ; l'autre reste étourdi sur place.
    raid.state.guardians[0]!.stunTicks = 0
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.guardians[0]!.dominateTicks).toBeGreaterThan(sec(9))
    const hp = raid.state.hero.hp
    runTicks(raid.room, raid.state, IDLE, sec(6))
    expect(lost(raid.state, 1)).toBeGreaterThan(0)
    expect(raid.state.hero.hp).toBe(hp)
  })

  test('le mage ne tire pas sur son gardien contrôlé', () => {
    const raid = mage(HALL('.1'), DOMINATE)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(2), 1)
    runTicks(raid.room, raid.state, { mx: 0, my: 0, attack: true }, 40)
    expect(lost(raid.state, 0)).toBe(0)
  })

  test('elle prend fin au bout de 10 s ; le gardien reprend sa place d’ennemi', () => {
    const raid = mage(HALL('.1'), DOMINATE)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(2), 1)
    runTicks(raid.room, raid.state, IDLE, sec(10) + 2)
    expect(raid.state.guardians[0]!.dominateTicks).toBe(0)
  })

  test('personne en vue : elle ne part pas', () => {
    const raid = mage(HALL(''), DOMINATE)
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.skillCooldowns[1]).toBe(0)
  })

  test('« Kamikaze » : le gardien explose sur ses alliés et y laisse la vie', () => {
    const raid = mage(HALL('.1.1'), made(['dominate.k2'], [0, 2, 0]))
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(2), 1)
    runTicks(raid.room, raid.state, IDLE, sec(8))
    expect(raid.state.guardians[0]!.hp).toBe(0)
    expect(raid.state.guardians[1]!.hp).toBe(0)
  })
})

describe('Sanctuaire', () => {
  test('une zone qui soigne le héros et ralentit les gardiens', () => {
    const raid = mage(HALL('.1'), SANCTUARY)
    place(raid.state, 2, 2)
    raid.state.hero.hp = 60
    runTicks(raid.room, raid.state, skill(3), 1)
    runTicks(raid.room, raid.state, IDLE, sec(2))
    expect(raid.state.hero.hp).toBeGreaterThan(62)
    expect(raid.state.guardians[0]!.slowTicks).toBeGreaterThan(0)
  })

  test('la zone dure 5 s puis disparaît', () => {
    const raid = mage(HALL(''), SANCTUARY)
    runTicks(raid.room, raid.state, skill(3), 1)
    expect(raid.state.zones.length).toBe(1)
    runTicks(raid.room, raid.state, IDLE, sec(5) + 2)
    expect(raid.state.zones.length).toBe(0)
  })

  test('la zone peut suivre le héros', () => {
    const raid = mage(HALL(''), made(['sanctuary.k1'], [0, 0, 1]))
    runTicks(raid.room, raid.state, skill(3), 1)
    raid.state.hero.x += 3000
    runTicks(raid.room, raid.state, IDLE, 2)
    expect(raid.state.zones[0]!.x).toBe(raid.state.hero.x)
  })
})

describe('Brise-temps', () => {
  test('fige les gardiens de la pièce pendant 3 s', () => {
    const raid = mage(HALL('.1.1'), TIMEBREAK, false)
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(3), 1)
    for (const g of raid.state.guardians) expect(g.stunTicks).toBeGreaterThan(sec(2.8))
  })

  test('personne dans la pièce : il ne part pas', () => {
    const raid = mage(HALL(''), TIMEBREAK)
    runTicks(raid.room, raid.state, skill(3), 1)
    expect(raid.state.hero.skillCooldowns[2]).toBe(0)
  })

  test('« Accélération » : les compétences se rechargent plus vite pendant l’effet', () => {
    const slow = mage(HALL('.1'), TIMEBREAK, false)
    const quick = mage(HALL('.1'), made(['timebreak.k2'], [0, 0, 2]), false)
    for (const raid of [slow, quick]) {
      place(raid.state, 2, 2)
      raid.state.hero.skillCooldowns[0] = 300
      runTicks(raid.room, raid.state, skill(3), 1)
      runTicks(raid.room, raid.state, IDLE, 50)
    }
    expect(quick.state.hero.skillCooldowns[0]).toBeLessThan(slow.state.hero.skillCooldowns[0]!)
  })
})

describe('Boule de feu et Flash enrichis', () => {
  test('une zone de feu reste au sol', () => {
    const raid = mage(HALL('.1'), made(['fireball.nA'], [0, 0, 0]))
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(raid.state.zones.some((z) => z.damage > 0)).toBe(true)
  })

  test('la boule fait brûler, et un brûlé qui meurt explose', () => {
    const raid = mage(HALL('.1.1'), made(['fireball.k2'], [0, 0, 0]))
    place(raid.state, 2, 2)
    raid.state.guardians[0]!.hp = 1
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(raid.state.guardians[0]!.hp).toBe(0)
    runTicks(raid.room, raid.state, IDLE, 2)
    expect(lost(raid.state, 1)).toBeGreaterThan(0)
  })

  test('le Flash de base traverse un gardien-bouclier sans le blesser', () => {
    const raid = newRaid(['#########', '#S.4...T#', '#########'], 1, 'mage')
    stunGuardian(raid.state.guardians[0]!, 100)
    raid.state.hero.faceX = 127
    raid.state.hero.faceY = 0
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.x).toBe(tiles(5))
    expect(lost(raid.state, 0)).toBe(0)
  })

  test('le Flash s’arrête sur la dernière position libre si un gardien occupe l’arrivée', () => {
    const raid = newRaid(['#########', '#S...4.T#', '#########'], 1, 'mage')
    stunGuardian(raid.state.guardians[0]!, 100)
    raid.state.hero.faceX = 127
    raid.state.hero.faceY = 0
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(raid.state.hero.x).toBe(tiles(4))
  })

  test('les replays v3 avec talents gardent le Flash arrêté par un bouclier', () => {
    const { room } = newRaid(['#########', '#S.4...T#', '#########'], 1, 'mage')
    const replay = {
      version: 3, seed: 1, hero: 'mage' as const, build: made(['blink.nC']),
      inputs: [{ tick: 0, mx: 127, my: 0, attack: false, skill: 2 }],
    }
    const legacy = createReplayPlayer(room, replay)
    const current = createReplayPlayer(room, { ...replay, version: REPLAY_VERSION })
    legacy.step()
    current.step()
    expect(legacy.state.hero.x).toBeLessThan(tiles(3))
    expect(current.state.hero.x).toBeGreaterThan(tiles(3))
    expect(lost(current.state, 0)).toBeGreaterThan(0)
  })

  test('le Flash traverse les murs avec « Passe-muraille »', () => {
    const rows = ['#########', '#S..#...#', '#.......#', '#......T#', '#########']
    const wall = newRaid(rows, 1, 'mage', made(['blink.nB'], [0, 0, 0]))
    wall.state.hero.faceX = 127
    wall.state.hero.faceY = 0
    runTicks(wall.room, wall.state, skill(2), 1)
    expect(wall.state.hero.x).toBeGreaterThan(tiles(4))
    const plain = newRaid(rows, 1, 'mage')
    plain.state.hero.faceX = 127
    plain.state.hero.faceY = 0
    runTicks(plain.room, plain.state, skill(2), 1)
    expect(plain.state.hero.x).toBeLessThan(tiles(4))
  })

  test('le Flash blesse ceux qu’il frôle, et laisse une image qui attire', () => {
    // Le gardien est sur la rangée voisine : le Flash le frôle sans qu'il barre le chemin.
    const raid = mage(HALL('..2'), made(['blink.nC'], [0, 0, 0]))
    place(raid.state, 1, 3)
    raid.state.hero.faceX = 127
    raid.state.hero.faceY = 0
    runTicks(raid.room, raid.state, skill(2), 1)
    expect(lost(raid.state, 0)).toBeGreaterThan(0)
    const decoy = mage(HALL('....2'), made(['blink.k2'], [0, 0, 0]))
    decoy.state.hero.faceX = 127
    decoy.state.hero.faceY = 0
    runTicks(decoy.room, decoy.state, skill(2), 1)
    expect(decoy.state.zones.some((z) => z.pull > 0)).toBe(true)
  })
})

describe('Barrière améliorée', () => {
  test('quand elle cède, une onde blesse et la vie remonte', () => {
    const raid = mage(HALL('.1'), made(['barrier.nC', 'barrier.s2'], [0, 0, 0]), 'root')
    place(raid.state, 2, 2)
    raid.state.hero.hp = 50
    runTicks(raid.room, raid.state, skill(3), 1)
    raid.state.hero.barrier = 1
    runTicks(raid.room, raid.state, IDLE, 40)
    expect(raid.state.hero.barrier).toBe(0)
    expect(lost(raid.state, 0)).toBeGreaterThan(0)
  })

  test('« Muraille » : aucun sort tant qu’elle tient', () => {
    const raid = mage(HALL('.1'), made(['barrier.k1'], [0, 0, 0]))
    place(raid.state, 2, 2)
    runTicks(raid.room, raid.state, skill(3), 1)
    expect(raid.state.hero.barrier).toBeGreaterThan(60)
    runTicks(raid.room, raid.state, skill(1), 1)
    expect(raid.state.hero.skillCooldowns[0]).toBe(0)
  })

  test('« Rempart vivant » : elle se reforme toute seule', () => {
    const raid = mage(HALL(''), made(['barrier.k2'], [0, 0, 0]))
    expect(raid.state.hero.barrier).toBe(0)
    runTicks(raid.room, raid.state, IDLE, sec(8) + 2)
    expect(raid.state.hero.barrier).toBeGreaterThan(0)
  })
})

describe('déterminisme', () => {
  const builds: [string, HeroBuild][] = [['nova', NOVA], ['chaîne', CHAIN], ['faille', RIFT], ['emprise', DOMINATE], ['sanctuaire', SANCTUARY], ['brise-temps', TIMEBREAK]]
  test.each(builds)('%s : le rejeu donne le même résultat que le direct, deux fois de suite', (_name, b) => {
    const room = parseRoom(HALL('.1..2.1'))
    const state = createRaid(room, 5, 'mage', b)
    const recorder = createInputRecorder()
    for (let t = 0; state.status === 'running'; t++) {
      const input: RaidInput = { mx: t % 90 < 60 ? 100 : -40, my: 0, attack: true, skill: 1 + (t % 3) }
      recorder.record(t, input)
      step(room, state, input)
    }
    const replay = { version: REPLAY_VERSION, hero: 'mage' as const, seed: 5, inputs: recorder.changes(), build: b }
    const a = runRaid(room, replay)
    expect(runRaid(room, replay).hash).toBe(a.hash)
    expect(a.hash).toBe(hashState(state))
  })
})
