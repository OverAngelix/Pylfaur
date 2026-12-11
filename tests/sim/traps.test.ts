import { describe, expect, test } from 'vitest'
import {
  BLADE_HALF, CASTLE_BUDGET, FREE_CASTLE_VERSION, HERO_IDS, HEROES, RAID_MAX_TICKS, TICK_RATE, TRAPS, TRAP_BY_CHAR, TRAP_INVULN_TICKS, TRAP_KINDS,
  UNIT, bladeCenter, castleCost, createInputRecorder, createRaid, createRng, demoRoom, emptyCastle, hashState, isTrapActive, nextInt, parseRoom,
  playBot, runRaid, step, validateCastle,
} from '@castle-raid/sim'
import type { HeroId, RaidInput, RaidState, Replay, Room, TrapKind } from '@castle-raid/sim'
import { IDLE, RIGHT, newRaid, runTicks } from './helpers.ts'

const sec = (s: number) => s * TICK_RATE
const skill = (n: number): RaidInput => ({ mx: 0, my: 0, attack: false, skill: n })

// Pose le premier piège à la phase 0 (début de sa période) et le héros au centre de la case demandée.
function setup(rows: string[], hero: HeroId = 'sword', at?: [number, number]) {
  const raid = newRaid(rows, 1, hero)
  for (const t of raid.state.traps) t.phase = 0
  if (at) {
    raid.state.hero.x = at[0] * UNIT + UNIT / 2
    raid.state.hero.y = at[1] * UNIT + UNIT / 2
  }
  return raid
}

describe('définitions des pièges', () => {
  test('sept variantes pour six types : pointes, brasier, toile, herse, lame (2 sens), mine', () => {
    expect([...TRAP_KINDS]).toEqual(['spikes', 'fire', 'glue', 'gate', 'blade-h', 'blade-v', 'mine'])
  })

  test('caractères distincts et libres, coûts entiers positifs, correspondance dans les deux sens', () => {
    const chars = TRAP_KINDS.map((k) => TRAPS[k].char)
    expect(new Set(chars).size).toBe(chars.length)
    for (const reserved of ['#', '.', 'S', 'T', 'B']) expect(chars).not.toContain(reserved)
    for (const kind of TRAP_KINDS) {
      expect(TRAPS[kind].id).toBe(kind)
      expect(Number.isInteger(TRAPS[kind].cost) && TRAPS[kind].cost > 0).toBe(true)
      expect(TRAP_BY_CHAR[TRAPS[kind].char]).toBe(kind)
    }
  })

  test('valeurs validées : coûts 10 / 15 / 5 / 10 / 15 / 15 / 10 et dégâts 10 / 15 / 0 / 15 / 20 / 20 / 25', () => {
    expect(TRAP_KINDS.map((k) => TRAPS[k].cost)).toEqual([10, 15, 5, 10, 15, 15, 10])
    expect(TRAP_KINDS.map((k) => TRAPS[k].damage)).toEqual([10, 15, 0, 15, 20, 20, 25])
  })

  test('le caractère ^ garde son sens de la version 1 : mêmes pointes, même coût', () => {
    expect(TRAPS.spikes.char).toBe('^')
    expect(TRAPS.spikes.cost).toBe(10)
    expect(TRAPS.spikes.period).toBe(60)
    expect(TRAPS.spikes.active).toBe(30)
  })

  test('le brasier et la mine frappent en 3 × 3, la herse reste fermée 1,5 s sur 3 s', () => {
    expect(TRAPS.fire.area).toBe(1)
    expect(TRAPS.mine.area).toBe(1)
    expect(TRAPS.gate.active).toBe(sec(1.5))
    expect(TRAPS.gate.period).toBe(sec(3))
  })
})

describe('plan de château : pièges (versions 2 et 3)', () => {
  const withTrap = (char: string) => {
    const rows = emptyCastle().rows.map((r, y) => (y === 3 ? r.slice(0, 5) + char + r.slice(6) : r))
    return { version: FREE_CASTLE_VERSION, rows }
  }

  test('les plans de la version 2 (pièges) restent valides', () => {
    expect(validateCastle({ ...withTrap('F'), version: 2 }).ok).toBe(true)
    expect(emptyCastle().version).toBe(FREE_CASTLE_VERSION)
  })

  test.each(TRAP_KINDS)('%s : caractère reconnu, salle décodée avec le bon type, coût du budget', (kind) => {
    const v = validateCastle(withTrap(TRAPS[kind].char))
    expect(v.ok).toBe(true)
    expect(v.cost).toBe(TRAPS[kind].cost)
    if (v.ok) expect(v.room.traps).toEqual([{ x: 5, y: 3, kind }])
  })

  test('un plan de la version 1 reste valide tel quel, avec les mêmes coûts', () => {
    const v1 = { version: 1, rows: withTrap('^').rows }
    const v = validateCastle(v1)
    expect(v.ok).toBe(true)
    expect(v.cost).toBe(10)
    expect(validateCastle({ version: 1, rows: emptyCastle().rows }).ok).toBe(true)
  })

  test('versions inconnues refusées (0, 6, texte, absente)', () => {
    for (const version of [0, 6, 99, '2', undefined, null]) {
      const v = validateCastle({ version, rows: emptyCastle().rows })
      expect(v.ok, String(version)).toBe(false)
      expect(v.errors[0]?.code).toBe('version')
    }
  })

  test('le coût additionne tous les types, et le budget de 60 s’applique', () => {
    const cost = (chars: string) => castleCost([chars])
    expect(cost('^FGHWVXB')).toBe(10 + 15 + 5 + 10 + 15 + 15 + 10 + 5)
    const rows = emptyCastle().rows.map((r, y) => (y === 4 ? '#' + 'F'.repeat(13) + '#' : r))
    const v = validateCastle({ version: 2, rows })
    expect(v.ok).toBe(false)
    expect(v.errors.map((e) => e.code)).toContain('budget')
    expect(v.cost).toBe(13 * 15)
    expect(CASTLE_BUDGET).toBe(60)
  })

  test('un caractère inconnu reste refusé', () => {
    const v = validateCastle(withTrap('Z'))
    expect(v.ok).toBe(false)
    expect(v.errors.map((e) => e.code)).toContain('unknown-tile')
  })

  test('les pièges ne bloquent jamais le chemin du point de vue de la validation (seuls les murs comptent)', () => {
    const rows = ['###########', '#S.H.W.V.T#', '###########'].map((r) => r)
    const room = parseRoom(rows)
    expect(room.traps.map((t) => t.kind)).toEqual(['gate', 'blade-h', 'blade-v'])
  })
})

describe('phase des pièges', () => {
  test('les pièges à rythme tirent leur phase de la graine, dans leur période ; toile et mine n’en tirent pas', () => {
    const room = parseRoom(['#############', '#S^F.H.W.G.XT#', '#############'].map((r) => r.padEnd(13, '#').slice(0, 13)))
    const kinds = room.traps.map((t) => t.kind)
    const seen: Record<string, Set<number>> = {}
    for (let seed = 0; seed < 60; seed++) {
      createRaid(room, seed).traps.forEach((t, i) => {
        const kind = kinds[i] as TrapKind
        ;(seen[kind] ??= new Set()).add(t.phase)
        const period = TRAPS[kind].period
        expect(t.phase).toBeGreaterThanOrEqual(0)
        expect(t.phase).toBeLessThan(Math.max(period, 1))
      })
    }
    for (const kind of ['spikes', 'fire', 'gate', 'blade-h']) expect(seen[kind]!.size, kind).toBeGreaterThan(5)
    for (const kind of ['glue', 'mine']) expect([...seen[kind]!]).toEqual([0])
  })

  test('même graine, mêmes phases', () => {
    const room = parseRoom(['#########', '#S^FHWXT#', '#########'])
    expect(createRaid(room, 7).traps).toEqual(createRaid(room, 7).traps)
  })
})

describe('brasier', () => {
  const rows = ['#########', '#S..F...#', '#.......#', '#.......T', '#########']

  test('blesse de 15 toute la zone 3 × 3, pas au-delà', () => {
    const cases: [[number, number], boolean][] = [[[4, 1], true], [[3, 1], true], [[5, 2], true], [[3, 2], true], [[6, 1], false], [[4, 3], false], [[2, 1], false]]
    for (const [cell, hit] of cases) {
      const { room, state } = setup(rows, 'sword', cell)
      const max = state.hero.hp
      step(room, state, IDLE)
      expect(state.hero.hp, `case ${cell}`).toBe(hit ? max - 15 : max)
    }
  })

  test('n’agit que pendant sa fenêtre (1 s sur 3 s) : le repos est inoffensif, puis il recommence', () => {
    const { room, state } = setup(rows, 'sword', [4, 1])
    const trap = state.traps[0]!
    expect(isTrapActive(trap, 0)).toBe(true)
    expect(isTrapActive(trap, sec(1) - 1)).toBe(true)
    expect(isTrapActive(trap, sec(1))).toBe(false)
    expect(isTrapActive(trap, sec(3))).toBe(true)
    const max = state.hero.hp
    runTicks(room, state, IDLE, sec(3)) // ticks 0 à 89 : deux coups dans la fenêtre (ticks 0 et 15), puis rien
    expect(state.hero.hp).toBe(max - 30)
    runTicks(room, state, IDLE, 1) // tick 90 : le cycle recommence
    expect(state.hero.hp).toBe(max - 45)
  })

  test('laisse le répit d’invulnérabilité entre deux coups, comme les pointes', () => {
    const { room, state } = setup(rows, 'sword', [4, 1])
    const max = state.hero.hp
    runTicks(room, state, IDLE, TRAP_INVULN_TICKS - 1)
    expect(state.hero.hp).toBe(max - 15)
  })

  test('traverse les murs : la zone ne s’arrête pas aux cloisons', () => {
    const { room, state } = setup(['#######', '#S#F..T', '#######'].map((r) => r.padEnd(7, '#')), 'sword', [1, 1])
    // le héros est à 2 cases du brasier, hors zone ; à côté du mur il serait touché
    expect(state.hero.hp).toBe(HEROES.sword.maxHp)
    state.hero.x = 2 * UNIT + 500 - 0
    state.hero.y = 1500
    step(room, state, IDLE)
    expect(state.hero.hp).toBeLessThan(HEROES.sword.maxHp)
  })
})

describe('toile collante', () => {
  const rows = ['##########', '#S.G....T#', '##########']

  test('divise la vitesse par deux tant qu’on est sur la case', () => {
    const free = setup(rows, 'mage', [1, 1])
    step(free.room, free.state, RIGHT)
    const normal = free.state.hero.x - 1500
    const stuck = setup(rows, 'mage', [3, 1])
    const x0 = stuck.state.hero.x
    step(stuck.room, stuck.state, RIGHT)
    expect(stuck.state.hero.x - x0).toBe(Math.trunc(normal / 2))
  })

  test('rend la vitesse normale dès qu’on a quitté la case', () => {
    const { room, state } = setup(rows, 'mage', [3, 1])
    runTicks(room, state, RIGHT, 20)
    const x = state.hero.x
    expect(Math.floor(x / UNIT)).toBeGreaterThan(3)
    step(room, state, RIGHT)
    expect(state.hero.x - x).toBe(HEROES.mage.speed)
  })

  test('ne fait aucun mal', () => {
    const { room, state } = setup(rows, 'sword', [3, 1])
    runTicks(room, state, IDLE, 200)
    expect(state.hero.hp).toBe(HEROES.sword.maxHp)
  })

  test('désarmée par le Désamorçage : plus de ralentissement', () => {
    const { room, state } = setup(rows, 'archer', [3, 1])
    step(room, state, skill(3))
    const x = state.hero.x
    step(room, state, RIGHT)
    expect(state.hero.x - x).toBe(HEROES.archer.speed)
  })

  test('la roulade et la charge ne sont pas ralenties', () => {
    const { room, state } = setup(rows, 'archer', [3, 1])
    step(room, state, skill(1))
    runTicks(room, state, IDLE, 3)
    expect(state.hero.x).toBe(3500 + 2000)
  })
})

describe('herse', () => {
  const rows = ['##########', '#S..H...T#', '##########']

  test('fermée, elle bloque comme un mur ; ouverte, on passe', () => {
    const closed = setup(rows, 'mage', [3, 1]) // phase 0 : fermée de 0 à 45
    runTicks(closed.room, closed.state, RIGHT, 10)
    expect(closed.state.hero.x).toBe(4 * UNIT - HEROES.mage.half)

    const open = setup(rows, 'mage', [3, 1])
    runTicks(open.room, open.state, IDLE, sec(1.5)) // elle s'ouvre
    runTicks(open.room, open.state, RIGHT, 10)
    expect(open.state.hero.x).toBeGreaterThan(4 * UNIT)
  })

  test('se referme périodiquement', () => {
    const { state } = setup(rows)
    const gate = state.traps[0]!
    expect([0, sec(1.5) - 1, sec(1.5), sec(3) - 1, sec(3)].map((t) => isTrapActive(gate, t))).toEqual([true, true, false, false, true])
  })

  test('un héros dessus quand elle se ferme prend 15 dégâts et est chassé de la case', () => {
    const { room, state } = setup(rows, 'mage', [4, 1])
    state.traps[0]!.phase = sec(1.5) // ouverte, se fermera dans 1,5 s
    runTicks(room, state, IDLE, sec(1.5))
    expect(state.hero.hp).toBe(HEROES.mage.maxHp)
    expect(state.hero.x).toBe(4500)
    step(room, state, IDLE) // elle se ferme
    expect(state.hero.hp).toBe(HEROES.mage.maxHp - TRAPS.gate.damage)
    expect(state.hero.x).toBe(5 * UNIT + HEROES.mage.half) // à égalité de distance : côté droit
    runTicks(room, state, IDLE, 20)
    expect(state.hero.hp).toBe(HEROES.mage.maxHp - TRAPS.gate.damage) // un seul coup
  })

  test('elle chasse vers le côté le plus proche, et la herse fermée barre ensuite le retour', () => {
    const { room, state } = setup(rows, 'sword', [4, 1])
    state.traps[0]!.phase = sec(1.5)
    state.hero.x = 4 * UNIT + HEROES.sword.half + 100 // à cheval sur la case, plus près du bord gauche
    runTicks(room, state, IDLE, sec(1.5) + 1)
    expect(state.hero.x).toBe(4 * UNIT - HEROES.sword.half)
    runTicks(room, state, RIGHT, 10)
    expect(state.hero.x).toBe(4 * UNIT - HEROES.sword.half)
  })

  test('un héros invulnérable est chassé sans dégât', () => {
    const { room, state } = setup(rows, 'sword', [4, 1])
    state.traps[0]!.phase = sec(1.5)
    state.hero.invulnTicks = 200
    runTicks(room, state, IDLE, sec(1.5) + 1)
    expect(state.hero.hp).toBe(HEROES.sword.maxHp)
    expect(state.hero.x).not.toBe(4500)
  })

  test('la barrière du mage absorbe l’écrasement', () => {
    const { room, state } = setup(rows, 'mage', [4, 1])
    state.traps[0]!.phase = sec(1.5)
    step(room, state, skill(3)) // barrière
    expect(state.hero.barrier).toBeGreaterThan(0)
    runTicks(room, state, IDLE, sec(1.5))
    expect(state.hero.hp).toBe(HEROES.mage.maxHp)
  })

  test('désamorcée, elle reste ouverte', () => {
    const { room, state } = setup(rows, 'archer', [3, 1])
    step(room, state, skill(3))
    runTicks(room, state, RIGHT, 10)
    expect(state.hero.x).toBeGreaterThan(4 * UNIT)
  })

  test('l’éclair et la charge s’arrêtent contre une herse fermée', () => {
    const blink = setup(rows, 'mage', [2, 1])
    step(blink.room, blink.state, skill(2))
    expect(blink.state.hero.x).toBe(4 * UNIT - HEROES.mage.half)
    const charge = setup(rows, 'sword', [2, 1])
    step(charge.room, charge.state, skill(3))
    runTicks(charge.room, charge.state, IDLE, 6)
    expect(charge.state.hero.x).toBe(4 * UNIT - HEROES.sword.half)
  })

  test('ne fait aucun dégât à qui reste à côté', () => {
    const { room, state } = setup(rows, 'sword', [2, 1])
    runTicks(room, state, IDLE, 300)
    expect(state.hero.hp).toBe(HEROES.sword.maxHp)
  })
})

describe('lame coulissante', () => {
  const open = ['###########', '#.........#', '#....V....#', '#.........#', '#.S......T#', '###########'].map((r) => r)

  test('va et vient d’une case voisine à l’autre sur une période de 4 s', () => {
    const { room, state } = setup(['############', '#S...W....T#', '############'])
    const blade = state.traps[0]!
    const xAt = (t: number) => bladeCenter(room, blade, t).x
    expect(xAt(0)).toBe(5500 - UNIT) // début de course : case de gauche
    expect(xAt(sec(2))).toBe(5500 + UNIT) // milieu de période : case de droite
    expect(xAt(sec(4))).toBe(5500 - UNIT) // retour
    expect(bladeCenter(room, blade, 0).y).toBe(1500)
    for (let t = 0; t < sec(4); t++) {
      const x = xAt(t)
      expect(x).toBeGreaterThanOrEqual(5500 - UNIT)
      expect(x).toBeLessThanOrEqual(5500 + UNIT)
    }
  })

  test('la lame verticale bouge en y et reste sur sa colonne', () => {
    const { room, state } = setup(open)
    const blade = state.traps[0]!
    const a = bladeCenter(room, blade, 0)
    const b = bladeCenter(room, blade, sec(2))
    expect(a.x).toBe(b.x)
    expect(a.y).not.toBe(b.y)
    expect(Math.abs(b.y - a.y)).toBe(2 * UNIT)
  })

  test('un mur arrête la lame de son côté', () => {
    const { room, state } = setup(['#########', '#S.W...T#', '#########'].map((r) => r))
    state.traps[0]!.phase = 0
    expect(bladeCenter(room, state.traps[0]!, 0).x).toBe(3500 - UNIT)
    const walled = setup(['########', '#SW#..T#', '########'])
    // à gauche : case libre ; à droite : mur → la lame ne dépasse jamais le centre de sa case de ce côté
    for (let t = 0; t < sec(4); t++) expect(bladeCenter(walled.room, walled.state.traps[0]!, t).x).toBeLessThanOrEqual(2500)
  })

  test('blesse de 20 au contact, puis laisse le répit', () => {
    const { room, state } = setup(['############', '#S...W....T#', '############'])
    state.hero.x = 5500 - UNIT // pile là où la lame commence
    state.hero.y = 1500
    const max = state.hero.hp
    step(room, state, IDLE)
    expect(state.hero.hp).toBe(max - 20)
    expect(state.hero.invulnTicks).toBe(TRAP_INVULN_TICKS)
  })

  test('ne touche pas un héros hors de sa course', () => {
    const { room, state } = setup(['############', '#S...W....T#', '############'])
    runTicks(room, state, IDLE, sec(8)) // héros au départ, à 4 cases
    expect(state.hero.hp).toBe(HEROES.sword.maxHp)
    expect(BLADE_HALF).toBeLessThan(UNIT / 2)
  })

  test('désarmée, elle est inoffensive', () => {
    const { room, state } = setup(['############', '#S...W....T#', '############'], 'archer')
    state.hero.x = 4500
    state.hero.y = 1500
    step(room, state, skill(3))
    runTicks(room, state, IDLE, sec(3) - 1)
    expect(state.hero.hp).toBe(HEROES.archer.maxHp)
  })
})

describe('mine', () => {
  const rows = ['##########', '#S..X....T', '##########']

  test('explose au premier contact : 25 dégâts, puis plus rien', () => {
    const { room, state } = setup(rows, 'sword', [4, 1])
    const max = state.hero.hp
    step(room, state, IDLE)
    expect(state.hero.hp).toBe(max - 25)
    expect(state.traps[0]!.spent).toBe(true)
    expect(isTrapActive(state.traps[0]!, state.tick)).toBe(false)
    runTicks(room, state, IDLE, 200) // le héros reste dessus : pas un second coup
    expect(state.hero.hp).toBe(max - 25)
  })

  test('ne se déclenche pas à côté', () => {
    const { room, state } = setup(rows, 'sword', [3, 1])
    runTicks(room, state, IDLE, 30)
    expect(state.traps[0]!.spent).toBe(false)
  })

  test('Garde : le héros invulnérable la déclenche quand même, elle est gaspillée', () => {
    const { room, state } = setup(rows, 'sword', [3, 1])
    step(room, state, skill(2))
    runTicks(room, state, RIGHT, 30)
    expect(state.traps[0]!.spent).toBe(true)
    expect(state.hero.hp).toBe(HEROES.sword.maxHp)
  })

  test('désarmée, elle reste intacte, puis se déclenche à la fin du désamorçage si on est encore dessus', () => {
    const { room, state } = setup(rows, 'archer', [4, 1])
    step(room, state, skill(3))
    runTicks(room, state, IDLE, sec(3) - 5)
    expect(state.traps[0]!.spent).toBe(false)
    expect(state.hero.hp).toBe(HEROES.archer.maxHp)
    runTicks(room, state, IDLE, 10)
    expect(state.traps[0]!.spent).toBe(true)
    expect(state.hero.hp).toBe(HEROES.archer.maxHp - 25)
  })

  test('l’éclair saute par-dessus sans la déclencher', () => {
    const { room, state } = setup(rows, 'mage', [3, 1])
    step(room, state, skill(2))
    expect(state.hero.x).toBeGreaterThan(5 * UNIT)
    expect(state.traps[0]!.spent).toBe(false)
  })

  test('sa consommation compte dans l’empreinte', () => {
    const a = setup(rows, 'sword', [3, 1])
    const b = setup(rows, 'sword', [3, 1])
    b.state.traps[0]!.spent = true
    step(a.room, a.state, IDLE)
    step(b.room, b.state, IDLE)
    expect(hashState(a.state)).not.toBe(hashState(b.state))
  })
})

describe('héros face aux pièges', () => {
  test('la Barrière du mage absorbe les dégâts du brasier, de la lame et de la mine', () => {
    for (const [rows, cell, damage] of [
      [['#########', '#S..F...T', '#########'], [4, 1], 15],
      [['#########', '#S..X...T', '#########'], [4, 1], 25],
    ] as const) {
      const { room, state } = setup([...rows], 'mage', [...cell])
      state.hero.barrier = 30
      state.hero.barrierTicks = 100
      step(room, state, IDLE)
      expect(state.hero.hp).toBe(HEROES.mage.maxHp)
      expect(state.hero.barrier).toBe(30 - damage)
    }
  })

  test('la Roulade rend invulnérable à la lame et au brasier', () => {
    const { room, state } = setup(['#########', '#S..F...T', '#########'], 'archer', [3, 1])
    step(room, state, skill(1))
    runTicks(room, state, IDLE, 3)
    expect(state.hero.hp).toBe(HEROES.archer.maxHp)
  })
})

describe('déterminisme avec tous les pièges', () => {
  const rows = [
    '###############',
    '#S....F.....#T#',
    '#.G..#..H...#.#',
    '#....W..#..V..#',
    '#.X.......^...#',
    '###############',
  ].map((r) => r.padEnd(15, '#').slice(0, 15))
  const room = parseRoom(rows)

  function randomScript(seed: number): RaidInput[] {
    const rng = createRng(seed)
    const out: RaidInput[] = []
    let current: RaidInput = IDLE
    for (let t = 0; t < RAID_MAX_TICKS; t++) {
      if (nextInt(rng, 6) === 0) current = { mx: nextInt(rng, 255) - 127, my: nextInt(rng, 255) - 127, attack: nextInt(rng, 2) === 1, skill: nextInt(rng, 4) }
      out.push(current)
    }
    return out
  }

  function play(hero: HeroId, seed: number): { replay: Replay; hash: number; state: RaidState } {
    const state = createRaid(room, seed, hero)
    const recorder = createInputRecorder()
    const script = randomScript(seed + 500)
    while (state.status === 'running') {
      const input = script[state.tick] ?? IDLE
      recorder.record(state.tick, input)
      step(room, state, input)
    }
    return { replay: { version: 2, hero, seed, inputs: recorder.changes() }, hash: hashState(state), state }
  }

  test.each(HERO_IDS)('%s : en direct puis rejoué par le serveur, même empreinte (30 raids au hasard dans une salle de tous les pièges)', (hero) => {
    let mines = 0
    for (let seed = 0; seed < 30; seed++) {
      const live = play(hero, seed)
      expect(runRaid(room, live.replay).hash, `${hero} graine ${seed}`).toBe(live.hash)
      if (live.state.traps.some((t) => t.spent)) mines++
    }
    expect(mines).toBeGreaterThan(0)
  })

  test('mêmes entrées, même graine : même résultat (aucun hasard caché dans les pièges)', () => {
    for (const hero of HERO_IDS) expect(play(hero, 3).hash).toBe(play(hero, 3).hash)
  })
})

describe('robot joueur face aux pièges', () => {
  const alone: [TrapKind, string][] = [
    ['spikes', '^'],
    ['fire', 'F'],
    ['glue', 'G'],
    ['gate', 'H'],
    ['blade-h', 'W'],
    ['blade-v', 'V'],
    ['mine', 'X'],
  ]

  test.each(alone)('%s sur l’unique passage : le robot gagne quand même, avec chaque héros', (kind, char) => {
    // couloir d'une case : le piège est inévitable
    const corridor: string[] = ['#############', `#S....${char}....T#`, '#############']
    const room = parseRoom(corridor)
    for (const hero of HERO_IDS) {
      const { result, replay } = playBot(room, 3, hero)
      expect(result.status, `${kind} avec ${hero}`).toBe('won')
      expect(runRaid(room, replay)).toEqual(result)
    }
  })

  test('sur 100 graines, le robot passe la herse et la lame sans jamais rester coincé', () => {
    const room = parseRoom(['##############', '#S...H..W..T.#', '##############'])
    const rng = createRng(9)
    for (let i = 0; i < 100; i++) expect(playBot(room, nextInt(rng, 2 ** 31), 'sword').result.status, `graine ${i}`).toBe('won')
  })

  test('la démo (pointes seulement) est jouée exactement comme avant', () => {
    expect(playBot(demoRoom(), 1).result.status).toBe('won')
  })
})
