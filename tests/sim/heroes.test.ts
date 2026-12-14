import { describe, expect, test } from 'vitest'
import {
  HERO_IDS, HEROES, RAID_MAX_TICKS, TICK_RATE, TRAP_DAMAGE, UNIT, createInputRecorder, createRaid, createRng, demoRoom, hashState,
  isTrapActive, nextInt, runRaid, step,
} from '@pylfaur/sim'
import type { HeroId, RaidInput, RaidState, Replay, Room } from '@pylfaur/sim'
import { IDLE, newRaid, runTicks } from './helpers.ts'

const skill = (n: number): RaidInput => ({ mx: 0, my: 0, attack: false, skill: n })
const attack: RaidInput = { mx: 0, my: 0, attack: true }
const hp = (state: RaidState) => state.barricades.map((b) => b.hp)
const sec = (s: number) => s * TICK_RATE

// Salle avec un piège sous le héros, actif pendant les ticks [0, 30) puis [60, 90)…
function onTrap(hero: HeroId, rows = ['######', '#S^.T#', '######']) {
  const raid = newRaid(rows, 1, hero)
  const trap = raid.state.traps[0]
  if (!trap) throw new Error('piège absent')
  trap.phase = 0
  raid.state.hero.x = 2500
  return raid
}

describe('définitions des héros', () => {
  test('trois classes : épéiste, archer, mage', () => {
    expect([...HERO_IDS]).toEqual(['sword', 'archer', 'mage'])
  })

  test.each(HERO_IDS)('%s : valeurs entières et positives, trois compétences avec temps de recharge', (id) => {
    const def = HEROES[id]
    expect(def.id).toBe(id)
    for (const value of [def.maxHp, def.speed, def.half, def.attack.range, def.attack.damage, def.attack.cooldown]) {
      expect(Number.isInteger(value) && value > 0).toBe(true)
    }
    expect(def.skills).toHaveLength(3)
    for (const s of def.skills) {
      expect(Number.isInteger(s.cooldown) && s.cooldown > 0).toBe(true)
      expect(s.fxRadius).toBeGreaterThanOrEqual(0)
    }
    expect(new Set(def.skills.map((s) => s.id)).size).toBe(3)
  })

  test('profils validés : épéiste solide et lent, archer fragile et rapide, mage entre les deux', () => {
    expect(HEROES.sword.maxHp).toBeGreaterThan(HEROES.mage.maxHp)
    expect(HEROES.mage.maxHp).toBeGreaterThan(HEROES.archer.maxHp)
    expect(HEROES.archer.speed).toBeGreaterThan(HEROES.mage.speed)
    expect(HEROES.mage.speed).toBeGreaterThan(HEROES.sword.speed)
    expect(HEROES.archer.attack.range).toBeGreaterThan(HEROES.mage.attack.range)
    expect(HEROES.mage.attack.range).toBeGreaterThan(HEROES.sword.attack.range)
    expect(HEROES.mage.attack.splash).toBeGreaterThan(0)
  })

  test.each(HERO_IDS)('%s démarre avec tous ses points de vie, sans recharge ni effet', (id) => {
    const { state } = newRaid(['#####', '#S.T#', '#####'], 1, id)
    expect(state.heroId).toBe(id)
    expect(state.hero).toMatchObject({ hp: HEROES[id].maxHp, skillCooldowns: [0, 0, 0], dashTicks: 0, barrier: 0, barrierTicks: 0, fxTick: -1 })
  })

  test.each(HERO_IDS)('%s : la vitesse de déplacement vient de sa définition', (id) => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'], 1, id)
    runTicks(room, state, { mx: 127, my: 0, attack: false }, 5)
    expect(state.hero.x).toBe(1500 + 5 * HEROES[id].speed)
  })
})

describe('attaques', () => {
  test('épéiste : touche toutes les barricades au contact, pas celles qui sont plus loin', () => {
    const { room, state } = newRaid(['#SBB..T#'], 1, 'sword')
    runTicks(room, state, attack, 1)
    expect(hp(state)).toEqual([1, 2])
  })

  test('archer : tire de loin sur la plus proche seulement, puis sur la suivante, cadence de 18 ticks', () => {
    const { room, state } = newRaid(['###########', '#S.B.B...T#', '###########'], 1, 'archer')
    runTicks(room, state, attack, 1)
    expect(hp(state)).toEqual([1, 2])
    runTicks(room, state, attack, 17)
    expect(hp(state)).toEqual([1, 2])
    runTicks(room, state, attack, 1)
    expect(hp(state)).toEqual([0, 2])
    runTicks(room, state, attack, 18)
    expect(hp(state)).toEqual([0, 1])
  })

  test('archer : rien au-delà de 4 cases', () => {
    const { room, state } = newRaid(['############', '#S....B...T#', '############'], 1, 'archer')
    runTicks(room, state, attack, 40)
    expect(hp(state)).toEqual([2])
  })

  test('mage : la zone touche les barricades voisines de la cible, pas les lointaines', () => {
    const { room, state } = newRaid(['###########', '#S.BB..B.T#', '###########'], 1, 'mage')
    runTicks(room, state, attack, 1)
    expect(hp(state)).toEqual([1, 1, 2])
  })

  test('mage : portée de 3 cases', () => {
    const { room, state } = newRaid(['############', '#S...B....T#', '############'], 1, 'mage')
    runTicks(room, state, attack, 40)
    expect(hp(state)).toEqual([2])
  })

  test('une attaque ne fait jamais descendre une barricade sous 0 point de vie', () => {
    const { room, state } = newRaid(['#SBT#'], 1, 'sword')
    state.barricades[0]!.hp = 1
    runTicks(room, state, { mx: 0, my: 0, attack: true, skill: 1 }, 20)
    expect(hp(state)[0]).toBe(0)
  })
})

describe('compétences : recharge', () => {
  test('une compétence utilisée se recharge exactement le temps prévu ; maintenue, elle se relance dès qu’elle est prête', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'], 1, 'sword')
    const guard = HEROES.sword.skills[1]
    const fired: number[] = []
    for (let i = 0; i < guard.cooldown + 5; i++) {
      const before = state.hero.fxTick
      step(room, state, skill(2))
      if (state.hero.fxTick !== before) fired.push(state.hero.fxTick)
    }
    expect(fired).toEqual([0, guard.cooldown])
    expect(guard.cooldown).toBe(sec(12))
  })

  test('une compétence qui n’a aucun effet ne se recharge pas', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'], 1, 'sword')
    runTicks(room, state, skill(1), 5) // tourbillon sans barricade
    expect(state.hero.skillCooldowns).toEqual([0, 0, 0])
    expect(state.hero.fxTick).toBe(-1)
  })

  test('chaque compétence a sa propre recharge', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'], 1, 'sword')
    step(room, state, skill(2))
    step(room, state, skill(3))
    expect(state.hero.skillCooldowns[0]).toBe(0)
    expect(state.hero.skillCooldowns[1]).toBe(HEROES.sword.skills[1].cooldown - 1)
    expect(state.hero.skillCooldowns[2]).toBe(HEROES.sword.skills[2].cooldown)
  })

  test('une compétence inconnue est ignorée', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'], 1, 'sword')
    runTicks(room, state, { mx: 0, my: 0, attack: false, skill: 4 }, 10)
    expect(state.hero.skillCooldowns).toEqual([0, 0, 0])
  })
})

describe('épéiste', () => {
  test('Tourbillon : 2 dégâts aux barricades à 1,5 case, pas plus loin', () => {
    const { room, state } = newRaid(['#SBB..T#'], 1, 'sword')
    step(room, state, skill(1))
    expect(hp(state)).toEqual([0, 2])
    expect(state.hero.skillCooldowns[0]).toBe(sec(5))
  })

  test('Garde : invulnérable 1,5 s, puis de nouveau vulnérable', () => {
    const { room, state } = onTrap('sword')
    const max = state.hero.hp
    step(room, state, skill(2))
    runTicks(room, state, IDLE, 58) // jusqu'au tick 59 compris : 45 ticks de garde, le piège est actif de 0 à 29
    expect(state.hero.hp).toBe(max)
    runTicks(room, state, IDLE, 2) // le piège se réactive au tick 60
    expect(state.hero.hp).toBe(max - TRAP_DAMAGE)
  })

  test('sans garde, le piège blesse tout de suite', () => {
    const { room, state } = onTrap('sword')
    step(room, state, IDLE)
    expect(state.hero.hp).toBe(HEROES.sword.maxHp - TRAP_DAMAGE)
  })

  test('Charge : fonce de 3 cases en 6 ticks, sans qu’on touche à rien, dans la direction du regard', () => {
    const { room, state } = newRaid(['############', '#S.......T.#', '############'], 1, 'sword')
    step(room, state, skill(3))
    expect(state.hero.dashTicks).toBe(5)
    runTicks(room, state, IDLE, 5)
    expect(state.hero.x).toBe(1500 + 3000)
    expect(state.hero.dashTicks).toBe(0)
    step(room, state, IDLE)
    expect(state.hero.x).toBe(4500)
  })

  test('Charge : les commandes de déplacement sont ignorées pendant le bond, et un mur l’arrête', () => {
    const { room, state } = newRaid(['#####', '#S.#T', '#####'], 1, 'sword')
    step(room, state, { mx: 127, my: 0, attack: false, skill: 3 })
    runTicks(room, state, { mx: 0, my: 127, attack: false }, 5) // le bond dure 6 ticks : on ne descend pas pendant ce temps
    expect(state.hero.x).toBe(3 * UNIT - 300)
    expect(state.hero.y).toBe(1500)
  })
})

describe('archer', () => {
  test('Roulade : bond de 2 cases dans la dernière direction prise, même sans la tenir', () => {
    const { room, state } = newRaid(['#################', '#...............#', '#.......S.....T.#', '#################'], 1, 'archer')
    step(room, state, { mx: -127, my: 0, attack: false })
    const x = state.hero.x
    runTicks(room, state, skill(1), 1)
    runTicks(room, state, IDLE, 3)
    expect(state.hero.x).toBe(x - 2000)
  })

  test('Roulade : invulnérable 0,5 s en traversant un piège actif, vulnérable ensuite', () => {
    const { room, state } = newRaid(['##########', '#S.^....T#', '##########'], 1, 'archer')
    state.traps[0]!.phase = 0
    const max = state.hero.hp
    step(room, state, skill(1))
    runTicks(room, state, IDLE, 3) // fin du bond : x = 3500, sur la case du piège
    expect(Math.floor(state.hero.x / UNIT)).toBe(3)
    expect(state.hero.hp).toBe(max)
    runTicks(room, state, IDLE, 10) // tick 14 : encore protégé
    expect(state.hero.hp).toBe(max)
    runTicks(room, state, IDLE, 3)
    expect(state.hero.hp).toBe(max - TRAP_DAMAGE)
  })

  test('Salve : après une demi-seconde de charge, 1 dégât à toutes les barricades dans les 5 cases', () => {
    const { room, state } = newRaid(['############', '#S.B..B.B.T#', '############'], 1, 'archer')
    step(room, state, skill(2))
    expect(hp(state)).toEqual([2, 2, 2])
    runTicks(room, state, IDLE, sec(0.5))
    expect(hp(state)).toEqual([1, 1, 2])
  })

  test('Désamorçage : les pièges proches sont inactifs 3 s, les lointains non', () => {
    const { room, state } = newRaid(['############', '#S.^...^..T#', '############'], 1, 'archer')
    for (const t of state.traps) t.phase = 0
    step(room, state, skill(3))
    const [near, far] = state.traps
    expect(near?.disabledTicks).toBe(sec(3))
    expect(far?.disabledTicks).toBe(0)
    expect(isTrapActive(near!, 1)).toBe(false)
    expect(isTrapActive(far!, 1)).toBe(true)
  })

  test('Désamorçage : un héros sur le piège désarmé ne souffre pas, le piège se réarme après 3 s', () => {
    const { room, state } = onTrap('archer')
    const max = state.hero.hp
    step(room, state, skill(3))
    runTicks(room, state, IDLE, 110)
    expect(state.hero.hp).toBe(max)
    runTicks(room, state, IDLE, 15)
    expect(state.hero.hp).toBe(max - TRAP_DAMAGE)
  })

  test('Désamorçage sans piège à portée : aucune recharge consommée', () => {
    const { room, state } = newRaid(['############', '#S........T#', '############'], 1, 'archer')
    step(room, state, skill(3))
    expect(state.hero.skillCooldowns[2]).toBe(0)
  })
})

describe('mage', () => {
  test('Boule de feu : 3 dégâts autour de la barricade la plus proche', () => {
    const { room, state } = newRaid(['############', '#S..BB.B..T#', '############'], 1, 'mage')
    step(room, state, skill(1))
    expect(hp(state)).toEqual([0, 0, 2])
    expect(state.hero.skillCooldowns[0]).toBe(sec(7))
  })

  test('Boule de feu : hors de portée, rien ne part et la recharge reste intacte', () => {
    const { room, state } = newRaid(['##############', '#S.......B..T#', '##############'], 1, 'mage')
    step(room, state, skill(1))
    expect(hp(state)).toEqual([2])
    expect(state.hero.skillCooldowns[0]).toBe(0)
  })

  test('Éclair : déplacement instantané de 4 cases dans la direction du regard', () => {
    const { room, state } = newRaid(['##############', '#S.........T.#', '##############'], 1, 'mage')
    step(room, state, skill(2))
    expect(state.hero.x).toBe(1500 + 4000)
  })

  test('Éclair : s’arrête contre un mur ou une barricade', () => {
    const wall = newRaid(['######', '#S.#T#', '######'], 1, 'mage')
    step(wall.room, wall.state, skill(2))
    expect(wall.state.hero.x).toBe(3 * UNIT - 300)
    const barricade = newRaid(['########', '#S.B..T#', '########'], 1, 'mage')
    step(barricade.room, barricade.state, skill(2))
    expect(barricade.state.hero.x).toBe(3 * UNIT - 300)
  })

  test('Éclair : saute par-dessus un piège sans le déclencher, mais pas sur place', () => {
    const { room, state } = newRaid(['###########', '#S.^.....T#', '###########'], 1, 'mage')
    state.traps[0]!.phase = 0
    const max = state.hero.hp
    step(room, state, skill(2))
    expect(state.hero.x).toBe(5500)
    expect(state.hero.hp).toBe(max)
  })

  test('Éclair collé à un mur : rien ne bouge, aucune recharge consommée', () => {
    const { room, state } = newRaid(['#####', '#S#T#', '#####'], 1, 'mage')
    state.hero.x = 2 * UNIT - 300 // déjà collé au mur
    step(room, state, skill(2))
    expect(state.hero.skillCooldowns[1]).toBe(0)
  })

  test('Barrière : absorbe 30 dégâts (trois coups de piège), le suivant blesse, puis elle disparaît au bout de 5 s', () => {
    const { room, state } = onTrap('mage')
    const max = state.hero.hp
    step(room, state, skill(3))
    expect(state.hero.barrier).toBe(20) // la barrière se lève avant les pièges du même tick : le coup du tick 0 est déjà absorbé
    runTicks(room, state, IDLE, 61) // coups aux ticks 0, 15 et 60 : tous absorbés
    expect(state.hero.hp).toBe(max)
    expect(state.hero.barrier).toBe(0)
    runTicks(room, state, IDLE, 15) // coup du tick 75 : la barrière est épuisée
    expect(state.hero.hp).toBe(max - TRAP_DAMAGE)
  })

  test('Barrière : une barrière qui n’absorbe rien s’éteint toute seule après 5 s', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'], 1, 'mage')
    step(room, state, skill(3))
    runTicks(room, state, IDLE, sec(5) - 1)
    expect(state.hero.barrier).toBe(30)
    step(room, state, IDLE)
    expect(state.hero.barrier).toBe(0)
    expect(state.hero.barrierTicks).toBe(0)
  })

  test('Barrière : un coup plus gros que ce qui reste est absorbé en partie', () => {
    const { room, state } = onTrap('mage')
    state.hero.barrier = 4
    state.hero.barrierTicks = 100
    const max = state.hero.hp
    step(room, state, IDLE)
    expect(state.hero.hp).toBe(max - (TRAP_DAMAGE - 4))
    expect(state.hero.barrier).toBe(0)
  })
})

describe('point d’effet de l’éclat', () => {
  test('la boule de feu éclate sur la barricade visée, les autres compétences sur le héros', () => {
    const fire = newRaid(['############', '#S..BB.B..T#', '############'], 1, 'mage')
    step(fire.room, fire.state, skill(1))
    expect([fire.state.hero.fxX, fire.state.hero.fxY]).toEqual([4500, 1500])
    const guard = newRaid(['##########', '#S......T#', '##########'], 1, 'sword')
    step(guard.room, guard.state, skill(2))
    expect([guard.state.hero.fxX, guard.state.hero.fxY]).toEqual([guard.state.hero.x, guard.state.hero.y])
  })

  test('une compétence sans effet ne déplace pas l’éclat de la précédente', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'], 1, 'sword')
    step(room, state, skill(2))
    const where = [state.hero.fxX, state.hero.fxY]
    runTicks(room, state, { mx: 127, my: 0, attack: false }, 5)
    step(room, state, skill(1)) // tourbillon sans barricade : rien
    expect([state.hero.fxX, state.hero.fxY]).toEqual(where)
    expect(state.hero.fxSkill).toBe(2)
  })
})

describe('regard', () => {
  test('part vers la droite, puis suit la dernière direction demandée', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'], 1, 'sword')
    expect([state.hero.faceX, state.hero.faceY]).toEqual([127, 0])
    step(room, state, { mx: 0, my: -90, attack: false })
    expect([state.hero.faceX, state.hero.faceY]).toEqual([0, -90])
    step(room, state, IDLE)
    expect([state.hero.faceX, state.hero.faceY]).toEqual([0, -90])
  })
})

describe('déterminisme avec compétences', () => {
  function randomInputs(seed: number): RaidInput[] {
    const rng = createRng(seed)
    const inputs: RaidInput[] = []
    let current: RaidInput = IDLE
    for (let t = 0; t < RAID_MAX_TICKS; t++) {
      if (nextInt(rng, 6) === 0) {
        current = { mx: nextInt(rng, 255) - 127, my: nextInt(rng, 255) - 127, attack: nextInt(rng, 2) === 1, skill: nextInt(rng, 4) }
      }
      inputs.push(current)
    }
    return inputs
  }

  function play(room: Room, hero: HeroId, seed: number, script: RaidInput[]): { replay: Replay; hash: number; status: string } {
    const state = createRaid(room, seed, hero)
    const recorder = createInputRecorder()
    while (state.status === 'running') {
      const input = script[state.tick] ?? IDLE
      recorder.record(state.tick, input)
      step(room, state, input)
    }
    return { replay: { version: 2, hero, seed, inputs: recorder.changes() }, hash: hashState(state), status: state.status }
  }

  test.each(HERO_IDS)('%s : jouer en direct, puis rejouer le replay enregistré, donne la même empreinte (30 raids au hasard)', (hero) => {
    const room = demoRoom()
    const statuses = new Set<string>()
    for (let seed = 0; seed < 30; seed++) {
      const live = play(room, hero, seed, randomInputs(seed + 1000))
      const replayed = runRaid(room, live.replay)
      expect(replayed.hash, `${hero} graine ${seed}`).toBe(live.hash)
      statuses.add(live.status)
    }
    expect(statuses.size).toBeGreaterThan(0)
  })

  test('une compétence en jeu change l’empreinte, même si le héros est au même endroit', () => {
    const rows = ['##########', '#S......T#', '##########']
    const a = newRaid(rows, 1, 'sword')
    const b = newRaid(rows, 1, 'sword')
    step(a.room, a.state, IDLE)
    step(b.room, b.state, skill(2))
    expect(hashState(a.state)).not.toBe(hashState(b.state))
  })

  test('les compétences sont bien rejouées par le serveur (replay v2 avec compétences)', () => {
    const room = newRaid(['##########', '#S.B....T#', '##########']).room
    const script: RaidInput[] = [
      { mx: 127, my: 0, attack: false },
      ...Array.from({ length: 40 }, () => ({ mx: 127, my: 0, attack: false, skill: 1 })),
      ...Array.from({ length: 60 }, () => ({ mx: 127, my: 0, attack: false })),
    ]
    const live = play(room, 'sword', 3, script)
    expect(live.replay.inputs.some((c) => c.skill === 1)).toBe(true)
    expect(runRaid(room, live.replay).hash).toBe(live.hash)
  })
})
