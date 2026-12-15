import { describe, expect, test } from 'vitest'
import { GUARDIANS, MAX_ZONES, UNIT, hashState, rootGuardian, spawnZone } from '@pylfaur/sim'
import type { GuardianKind } from '@pylfaur/sim'
import { IDLE, newRaid, runTicks } from './helpers.ts'

const tiles = (x: number) => x * UNIT + UNIT / 2
// Salle de 13 cases de large : départ en (1,1), trésor en (13,3) ; la rangée du milieu (y = 2) reçoit `row`.
const HALL = (row: string) => ['###############', '#S............#', `#${row.padEnd(13, '.')}#`, '#............T#', '###############']
const char = (kind: GuardianKind) => GUARDIANS[kind].char

// Un seul gardien en (3, 2), immobilisé longtemps pour qu'il reste dans la zone ; le héros loin de lui.
function withGuardian(kind: GuardianKind = 'chief') {
  const raid = newRaid(HALL('..' + char(kind)), 1, 'sword')
  const g = raid.state.guardians[0]!
  rootGuardian(g, 10_000)
  return { ...raid, g }
}

describe('zones au sol : poser et vieillir', () => {
  test('une zone posée a ses valeurs par défaut, et disparaît quand sa durée est écoulée', () => {
    const { room, state } = withGuardian()
    const zone = spawnZone(state, { x: tiles(3), y: tiles(2), radius: 1000, ticks: 5 })
    expect(zone).toMatchObject({ period: 30, damage: 0, slow: 0, root: 0, stun: 0, heal: 0, pull: 0, trap: false, timer: 0 })
    expect(state.zones).toHaveLength(1)
    runTicks(room, state, IDLE, 4)
    expect(state.zones).toHaveLength(1)
    runTicks(room, state, IDLE, 1)
    expect(state.zones).toHaveLength(0)
  })

  test('trop de zones : la plus ancienne disparaît', () => {
    const { state } = withGuardian()
    for (let i = 0; i < MAX_ZONES + 3; i++) spawnZone(state, { x: i, y: 0, radius: 100, ticks: 100 })
    expect(state.zones).toHaveLength(MAX_ZONES)
    expect(state.zones[0]!.x).toBe(3)
  })

  test('une zone qui ne touche personne ne fait rien', () => {
    const { room, state, g } = withGuardian()
    const hp = g.hp
    spawnZone(state, { x: tiles(10), y: tiles(2), radius: 1500, ticks: 90, damage: 3, slow: 30 })
    runTicks(room, state, IDLE, 90)
    expect([g.hp, g.slowTicks]).toEqual([hp, 0])
  })
})

describe('zones au sol : effets sur les gardiens', () => {
  test('des dégâts à chaque période, la première fois tout de suite', () => {
    const { room, state, g } = withGuardian()
    const hp = g.hp
    spawnZone(state, { x: g.x, y: g.y, radius: 1500, ticks: 60, period: 15, damage: 1 })
    runTicks(room, state, IDLE, 1)
    expect(g.hp).toBe(hp - 10)
    runTicks(room, state, IDLE, 14)
    expect(g.hp).toBe(hp - 10)
    runTicks(room, state, IDLE, 1)
    expect(g.hp).toBe(hp - 20)
    runTicks(room, state, IDLE, 60)
    expect(g.hp).toBe(hp - 40)
  })

  test('les bonus de dégâts de la compétence et du héros comptent comme pour un coup', () => {
    const { room, state, g } = withGuardian()
    const hp = g.hp
    spawnZone(state, { x: g.x, y: g.y, radius: 1500, ticks: 1, damage: 2, damagePercent: 50 })
    runTicks(room, state, IDLE, 1)
    expect(hp - g.hp).toBe(30)
  })

  test('ralentissement, immobilisation et étourdissement sont posés sur chaque gardien dedans', () => {
    const raid = newRaid(HALL('..1.1'), 1, 'sword')
    const [near, far] = raid.state.guardians as [(typeof raid.state.guardians)[0], (typeof raid.state.guardians)[0]]
    spawnZone(raid.state, { x: near.x, y: near.y, radius: 1200, ticks: 1, slow: 40, root: 20, stun: 10 })
    runTicks(raid.room, raid.state, IDLE, 1)
    expect([near.slowTicks, near.rootTicks, near.stunTicks]).toEqual([39, 19, 9])
    expect([far.slowTicks, far.rootTicks, far.stunTicks]).toEqual([0, 0, 0])
  })

  test('un gardien vaincu n’est plus touché', () => {
    const { room, state, g } = withGuardian('soldier')
    g.hp = 0
    spawnZone(state, { x: g.x, y: g.y, radius: 1500, ticks: 30, damage: 5, slow: 30 })
    runTicks(room, state, IDLE, 30)
    expect([g.hp, g.slowTicks]).toEqual([0, 0])
  })
})

describe('zones au sol : soin du héros', () => {
  test('le héros dans la zone est soigné à chaque période, sans dépasser sa vie maximale', () => {
    const { room, state } = withGuardian()
    state.hero.hp = state.def.maxHp - 12
    spawnZone(state, { x: state.hero.x, y: state.hero.y, radius: 1500, ticks: 60, period: 15, heal: 5 })
    runTicks(room, state, IDLE, 1)
    expect(state.hero.hp).toBe(state.def.maxHp - 7)
    runTicks(room, state, IDLE, 15)
    expect(state.hero.hp).toBe(state.def.maxHp - 2)
    runTicks(room, state, IDLE, 15)
    expect(state.hero.hp).toBe(state.def.maxHp)
  })

  test('hors de la zone, pas de soin', () => {
    const { room, state } = withGuardian()
    state.hero.hp = 50
    spawnZone(state, { x: tiles(12), y: tiles(3), radius: 800, ticks: 60, period: 15, heal: 5 })
    runTicks(room, state, IDLE, 60)
    expect(state.hero.hp).toBe(50)
  })
})

describe('zones au sol : piège', () => {
  test('il attend un gardien, agit une seule fois, puis disparaît', () => {
    const { room, state, g } = withGuardian()
    const hp = g.hp
    spawnZone(state, { x: tiles(9), y: tiles(2), radius: 800, ticks: 300, trap: true, damage: 3, slow: 60 })
    runTicks(room, state, IDLE, 40)
    expect(state.zones).toHaveLength(1)
    expect(g.hp).toBe(hp)
    g.x = tiles(9)
    g.y = tiles(2)
    runTicks(room, state, IDLE, 1)
    expect(g.hp).toBe(hp - 30)
    expect(g.slowTicks).toBeGreaterThan(0)
    expect(state.zones).toHaveLength(0)
    runTicks(room, state, IDLE, 30)
    expect(g.hp).toBe(hp - 30)
  })

  test('un piège qui n’a rien attrapé finit par s’éteindre', () => {
    const { room, state } = withGuardian()
    spawnZone(state, { x: tiles(12), y: tiles(3), radius: 500, ticks: 20, trap: true, damage: 3 })
    runTicks(room, state, IDLE, 20)
    expect(state.zones).toHaveLength(0)
  })
})

describe('zones au sol : attraction', () => {
  test('les gardiens dedans sont tirés vers le centre, jusqu’à l’atteindre', () => {
    const raid = newRaid(HALL('..........1'), 1, 'sword')
    const g = raid.state.guardians[0]!
    expect(g.x).toBe(tiles(11))
    rootGuardian(g, 10_000)
    spawnZone(raid.state, { x: tiles(6), y: tiles(2), radius: 6000, ticks: 100, pull: 100, period: 1000 })
    runTicks(raid.room, raid.state, IDLE, 10)
    expect(g.x).toBe(tiles(11) - 1000)
    runTicks(raid.room, raid.state, IDLE, 80)
    expect(g.x).toBe(tiles(6))
  })

  test('l’attraction ne traverse pas un mur', () => {
    const raid = newRaid(HALL('........#..1'), 1, 'sword')
    const g = raid.state.guardians[0]!
    rootGuardian(g, 10_000)
    spawnZone(raid.state, { x: tiles(5), y: tiles(2), radius: 9000, ticks: 100, pull: 150, period: 1000 })
    runTicks(raid.room, raid.state, IDLE, 90)
    expect(g.x).toBeGreaterThan(9 * UNIT)
  })

  test('un gardien tiré n’entre pas dans le héros', () => {
    const raid = newRaid(HALL('......1'), 1, 'sword')
    const g = raid.state.guardians[0]!
    rootGuardian(g, 10_000)
    raid.state.hero.x = tiles(3)
    raid.state.hero.y = tiles(2)
    spawnZone(raid.state, { x: raid.state.hero.x, y: raid.state.hero.y, radius: 6000, ticks: 100, pull: 100, period: 1000 })
    runTicks(raid.room, raid.state, IDLE, 80)
    expect(Math.abs(g.x - raid.state.hero.x)).toBeGreaterThanOrEqual(GUARDIANS.soldier.half + raid.state.def.half)
  })
})

describe('zones au sol : empreinte et déterminisme', () => {
  test('une zone active change l’empreinte, sans zone elle est celle d’avant', () => {
    const a = withGuardian()
    const b = withGuardian()
    const base = hashState(a.state)
    expect(hashState(b.state)).toBe(base)
    spawnZone(b.state, { x: 1000, y: 1000, radius: 500, ticks: 10 })
    expect(hashState(b.state)).not.toBe(base)
    b.state.zones = []
    expect(hashState(b.state)).toBe(base)
  })

  test('deux raids qui posent les mêmes zones aux mêmes ticks finissent avec la même empreinte', () => {
    const play = () => {
      const raid = newRaid(HALL('..1.2'), 3, 'sword')
      for (let tick = 0; tick < 200; tick++) {
        const g = raid.state.guardians[0]!
        if (tick === 3) spawnZone(raid.state, { x: g.x, y: g.y, radius: 2500, ticks: 90, period: 10, damage: 1, slow: 20 })
        if (tick === 40) spawnZone(raid.state, { x: tiles(6), y: tiles(2), radius: 4000, ticks: 60, pull: 80, period: 1000 })
        if (tick === 60) spawnZone(raid.state, { x: raid.state.hero.x, y: raid.state.hero.y, radius: 3000, ticks: 60, heal: 2, trap: true })
        runTicks(raid.room, raid.state, tick % 3 ? { mx: 127, my: 0, attack: true } : IDLE, 1)
      }
      return hashState(raid.state)
    }
    expect(play()).toBe(play())
  })
})
