import { describe, expect, test } from 'vitest'
import { GUARDIANS, POISON_PERIOD, burnGuardian, TICK_RATE, UNIT, damageGuardian, hasStatus, hashState, poisonGuardian, rootGuardian, slowGuardian, stunGuardian } from '@pylfaur/sim'
import type { GuardianKind, HeroId } from '@pylfaur/sim'
import { IDLE, newRaid, runTicks } from './helpers.ts'

const tiles = (x: number) => x * UNIT + UNIT / 2
// Salle de 13 cases de large : départ en (1,1), trésor en (13,3) ; la rangée du milieu (y = 2) reçoit `row`.
const HALL = (row: string) => ['###############', '#S............#', `#${row.padEnd(13, '.')}#`, '#............T#', '###############']

// Un seul gardien, alerté, le héros collé à lui (700 unités, à portée du coup au contact).
function faceToFace(kind: GuardianKind, hero: HeroId = 'sword') {
  const raid = newRaid(HALL('..' + GUARDIANS[kind].char), 1, hero)
  const g = raid.state.guardians[0]!
  g.alerted = true
  raid.state.hero.x = g.x - 700
  raid.state.hero.y = g.y
  return { ...raid, g }
}

describe('statuts de gardien : poser', () => {
  test('un gardien neuf n’a aucun statut', () => {
    const { g } = faceToFace('soldier')
    expect([g.stunTicks, g.rootTicks, g.slowTicks, g.poisonTicks, g.poisonTenths, g.burnTicks, g.burnTenths]).toEqual([0, 0, 0, 0, 0, 0, 0])
    expect(hasStatus(g)).toBe(false)
  })

  test('chaque statut se pose, et un nouveau statut garde le plus long : ils ne s’additionnent pas', () => {
    const { g } = faceToFace('soldier')
    stunGuardian(g, 10)
    stunGuardian(g, 5)
    expect(g.stunTicks).toBe(10)
    stunGuardian(g, 20)
    expect(g.stunTicks).toBe(20)
    rootGuardian(g, 12)
    rootGuardian(g, 3)
    expect(g.rootTicks).toBe(12)
    slowGuardian(g, 7)
    slowGuardian(g, 9)
    expect(g.slowTicks).toBe(9)
    poisonGuardian(g, 60, 10)
    poisonGuardian(g, 30, 20)
    expect([g.poisonTicks, g.poisonTenths]).toEqual([60, 20])
    expect(hasStatus(g)).toBe(true)
  })

  test('les statuts se décomptent d’un tick à la fois et finissent par disparaître', () => {
    const { room, state, g } = faceToFace('chief')
    stunGuardian(g, 5)
    rootGuardian(g, 8)
    slowGuardian(g, 3)
    runTicks(room, state, IDLE, 3)
    expect([g.stunTicks, g.rootTicks, g.slowTicks]).toEqual([2, 5, 0])
    runTicks(room, state, IDLE, 10)
    expect(hasStatus(g)).toBe(false)
  })
})

describe('étourdi : il ne fait rien', () => {
  test('un gardien étourdi n’attaque pas, puis reprend quand l’étourdissement finit', () => {
    const { room, state, g } = faceToFace('soldier')
    const hp = state.hero.hp
    stunGuardian(g, 30)
    runTicks(room, state, IDLE, 30)
    expect(state.hero.hp).toBe(hp)
    runTicks(room, state, IDLE, 2)
    expect(state.hero.hp).toBeLessThan(hp)
  })

  test('un gardien étourdi ne voit pas le héros : il reste au calme', () => {
    const raid = newRaid(HALL('..1'), 1, 'sword')
    const g = raid.state.guardians[0]!
    stunGuardian(g, 20)
    runTicks(raid.room, raid.state, IDLE, 10)
    expect(g.alerted).toBe(false)
    runTicks(raid.room, raid.state, IDLE, 20)
    expect(g.alerted).toBe(true)
  })

  test('un prêtre étourdi ne soigne pas', () => {
    const wounded = (stun: boolean) => {
      const raid = newRaid(HALL('..31'), 1, 'sword')
      const [priest, soldier] = raid.state.guardians as [(typeof raid.state.guardians)[0], (typeof raid.state.guardians)[0]]
      priest.alerted = true
      soldier.alerted = true
      soldier.hp = 20
      if (stun) stunGuardian(priest, 90)
      runTicks(raid.room, raid.state, IDLE, 40)
      return soldier.hp
    }
    expect(wounded(false)).toBeGreaterThan(20)
    expect(wounded(true)).toBe(20)
  })

  test('un gardien étourdi peut être blessé', () => {
    const { state, g } = faceToFace('chief')
    stunGuardian(g, 60)
    const hp = g.hp
    damageGuardian(state, g, 2)
    expect(g.hp).toBeLessThan(hp)
  })
})

describe('immobilisé : il ne bouge plus mais attaque encore', () => {
  const FAR = 2500
  function chaser(root: number) {
    const raid = newRaid(HALL('..1'), 1, 'sword')
    const g = raid.state.guardians[0]!
    g.alerted = true
    raid.state.hero.x = g.x - FAR
    raid.state.hero.y = g.y
    if (root) rootGuardian(g, root)
    return { ...raid, g }
  }

  test('un gardien immobilisé reste sur place, puis reprend la poursuite', () => {
    const { room, state, g } = chaser(30)
    const x = g.x
    runTicks(room, state, IDLE, 25)
    expect(g.x).toBe(x)
    runTicks(room, state, IDLE, 20)
    expect(g.x).toBeLessThan(x)
  })

  test('un gardien immobilisé frappe quand le héros est à portée', () => {
    const { room, state, g } = faceToFace('soldier')
    const hp = state.hero.hp
    rootGuardian(g, 90)
    runTicks(room, state, IDLE, 5)
    expect(state.hero.hp).toBeLessThan(hp)
  })

  test('un archer immobilisé tire encore', () => {
    const { room, state, g } = faceToFace('bowman')
    const hp = state.hero.hp
    rootGuardian(g, 90)
    runTicks(room, state, IDLE, 4)
    expect(state.hero.hp).toBeLessThan(hp)
  })
})

describe('ralenti : de moitié', () => {
  function approachAfter(ticks: number, slow: number) {
    const raid = newRaid(HALL('..1'), 1, 'sword')
    const g = raid.state.guardians[0]!
    g.alerted = true
    raid.state.hero.x = g.x - 2900
    raid.state.hero.y = g.y
    if (slow) slowGuardian(g, slow)
    const x = g.x
    runTicks(raid.room, raid.state, IDLE, ticks)
    return x - g.x
  }

  test('un gardien ralenti avance deux fois moins vite', () => {
    const normal = approachAfter(10, 0)
    const slowed = approachAfter(10, 100)
    expect(normal).toBe(GUARDIANS.soldier.speed * 10)
    expect(slowed).toBe(Math.trunc(GUARDIANS.soldier.speed / 2) * 10)
  })

  test('le ralentissement finit : la vitesse revient', () => {
    expect(approachAfter(20, 10)).toBe(Math.trunc(GUARDIANS.soldier.speed / 2) * 10 + GUARDIANS.soldier.speed * 10)
  })
})

describe('empoisonné : de la vie perdue chaque seconde', () => {
  test('un coup de poison à chaque seconde écoulée, pas avant', () => {
    const { room, state, g } = faceToFace('chief')
    rootGuardian(g, 400)
    poisonGuardian(g, POISON_PERIOD * 3, 10)
    const hp = g.hp
    runTicks(room, state, IDLE, TICK_RATE - 1)
    expect(g.hp).toBe(hp)
    runTicks(room, state, IDLE, 1)
    expect(g.hp).toBe(hp - 10)
    runTicks(room, state, IDLE, TICK_RATE * 2)
    expect(g.hp).toBe(hp - 30)
    runTicks(room, state, IDLE, TICK_RATE * 2)
    expect(g.hp).toBe(hp - 30)
    expect([g.poisonTicks, g.poisonTenths]).toEqual([0, 0])
  })

  test('le poison peut tuer, et il alerte le gardien', () => {
    const raid = newRaid(HALL('..1'), 1, 'sword')
    const g = raid.state.guardians[0]!
    expect(g.alerted).toBe(false)
    stunGuardian(g, 200)
    poisonGuardian(g, POISON_PERIOD * 2, 20)
    runTicks(raid.room, raid.state, IDLE, POISON_PERIOD * 2)
    expect(g.hp).toBe(0)
    expect(g.alerted).toBe(true)
  })

  test('le poison ignore le triangle des affinités', () => {
    const run = (hero: HeroId) => {
      const raid = newRaid(HALL('..1'), 1, hero)
      const g = raid.state.guardians[0]!
      stunGuardian(g, 200)
      poisonGuardian(g, POISON_PERIOD, 10)
      runTicks(raid.room, raid.state, IDLE, POISON_PERIOD)
      return GUARDIANS.soldier.hp - g.hp
    }
    expect([run('sword'), run('archer'), run('mage')]).toEqual([10, 10, 10])
  })

  test('un gardien vaincu ne perd plus rien et n’agit pas', () => {
    const { room, state, g } = faceToFace('soldier')
    g.hp = 0
    poisonGuardian(g, 60, 10)
    runTicks(room, state, IDLE, 70)
    expect(g.hp).toBe(0)
  })
})

describe('brûlé, et des statuts qui se cumulent', () => {
  test('la brûlure ronge chaque seconde comme le poison, et se renouvelle sans se doubler', () => {
    const { room, state, g } = faceToFace('chief')
    rootGuardian(g, 400)
    burnGuardian(g, POISON_PERIOD * 2, 10)
    burnGuardian(g, POISON_PERIOD * 2, 10)
    const hp = g.hp
    runTicks(room, state, IDLE, TICK_RATE * 2)
    expect(hp - g.hp).toBe(20)
    expect([g.burnTicks, g.burnTenths]).toEqual([0, 0])
  })

  test('poison, brûlure, ralentissement et étourdissement se cumulent : chacun a son minuteur et ses dégâts s’ajoutent', () => {
    const { room, state, g } = faceToFace('chief')
    rootGuardian(g, 400)
    poisonGuardian(g, POISON_PERIOD * 3, 10)
    burnGuardian(g, POISON_PERIOD * 2, 20)
    slowGuardian(g, 45)
    stunGuardian(g, 10)
    const hp = g.hp
    runTicks(room, state, IDLE, TICK_RATE)
    // Une seconde : un coup de poison et un coup de brûlure.
    expect(hp - g.hp).toBe(30)
    expect([g.stunTicks, g.slowTicks, g.poisonTicks, g.burnTicks]).toEqual([0, 15, 60, 30])
    runTicks(room, state, IDLE, TICK_RATE)
    expect(hp - g.hp).toBe(60)
    runTicks(room, state, IDLE, TICK_RATE)
    // La brûlure est finie : il ne reste que le poison.
    expect(hp - g.hp).toBe(70)
    expect([g.stunTicks, g.slowTicks, g.poisonTicks, g.burnTicks]).toEqual([0, 0, 0, 0])
  })
})

describe('statuts : empreinte et déterminisme', () => {
  test('un statut actif change l’empreinte ; sans statut, elle est celle d’avant', () => {
    const a = newRaid(HALL('..1'), 1, 'sword')
    const b = newRaid(HALL('..1'), 1, 'sword')
    const base = hashState(a.state)
    expect(hashState(b.state)).toBe(base)
    stunGuardian(b.state.guardians[0]!, 10)
    expect(hashState(b.state)).not.toBe(base)
    b.state.guardians[0]!.stunTicks = 0
    expect(hashState(b.state)).toBe(base)
  })

  test('deux raids qui posent les mêmes statuts aux mêmes ticks finissent avec la même empreinte', () => {
    const play = () => {
      const raid = newRaid(HALL('..1.2'), 7, 'sword')
      for (let tick = 0; tick < 150; tick++) {
        if (tick === 5) stunGuardian(raid.state.guardians[0]!, 40)
        if (tick === 10) slowGuardian(raid.state.guardians[1]!, 60)
        if (tick === 20) poisonGuardian(raid.state.guardians[1]!, 90, 10)
        if (tick === 30) rootGuardian(raid.state.guardians[0]!, 30)
        runTicks(raid.room, raid.state, tick % 2 ? { mx: 127, my: 0, attack: true } : IDLE, 1)
      }
      return hashState(raid.state)
    }
    expect(play()).toBe(play())
  })

  test('les nouveaux champs ne changent pas la position de départ d’un gardien', () => {
    const { g } = faceToFace('soldier')
    expect([g.x, g.y]).toEqual([tiles(3), tiles(2)])
  })
})
