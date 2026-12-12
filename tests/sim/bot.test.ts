import { describe, expect, test } from 'vitest'
import { BARRICADE_HP, HERO_IDS, RAID_MAX_TICKS, createRng, demoRoom, emptyCastle, nextU32, playBot, runRaid, validateCastle } from '@burgle-burg/sim'
import type { CastlePlan, Room } from '@burgle-burg/sim'

function roomOf(plan: CastlePlan): Room {
  const v = validateCastle(plan)
  if (!v.ok) throw new Error(v.errors[0]?.message)
  return v.room
}

function put(plan: CastlePlan, cells: [number, number, string][]): CastlePlan {
  const rows = plan.rows.map((r) => r.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return { version: plan.version, rows: rows.map((r) => r.join('')) }
}

describe('robot joueur', () => {
  test('gagne la salle de démonstration (barricade comprise)', () => {
    const { result } = playBot(demoRoom(), 1)
    expect(result.status).toBe('won')
    expect(result.ticks).toBeLessThan(RAID_MAX_TICKS)
  })

  test('gagne un château vide et un château avec pièges et barricades', () => {
    for (const plan of [emptyCastle(), put(emptyCastle(), [[10, 2, '^'], [11, 2, '^'], [3, 6, 'B'], [4, 6, 'B']])]) {
      expect(playBot(roomOf(plan), 7).result.status).toBe('won')
    }
  })

  test('son replay, rejoué par le serveur, redonne exactement son résultat', () => {
    const room = demoRoom()
    for (const seed of [0, 1, 42, 123456, 4294967295]) {
      const { replay, result } = playBot(room, seed)
      expect(runRaid(room, replay)).toEqual(result)
    }
  })

  test('déterministe : même salle, même graine, même replay', () => {
    expect(playBot(demoRoom(), 9)).toEqual(playBot(demoRoom(), 9))
  })

  test('le replay annonce le héros joué', () => {
    expect(playBot(demoRoom(), 1).replay).toMatchObject({ version: 2, hero: 'sword', seed: 1 })
  })

  test('détruit une barricade qui bloque l’unique passage', () => {
    // mur complet sauf une porte fermée par une barricade
    const walled = put(emptyCastle(), [1, 2, 3, 4, 5, 6, 7].map((y): [number, number, string] => [7, y, y === 4 ? 'B' : '#']))
    const { result } = playBot(roomOf(walled), 3)
    expect(result.status).toBe('won')
    // il a fallu BARRICADE_HP coups, donc plus de ticks qu'en terrain libre
    expect(result.ticks).toBeGreaterThan(playBot(roomOf(emptyCastle()), 3).result.ticks)
    expect(BARRICADE_HP).toBeGreaterThan(0)
  })

  test('traverse un piège quand il bloque l’unique passage', () => {
    const corridor = put(emptyCastle(), [1, 2, 3, 4, 5, 6, 7].flatMap((y): [number, number, string][] => (y === 4 ? [[7, y, '^']] : [[7, y, '#']])))
    const { result } = playBot(roomOf(corridor), 5)
    expect(result.status).toBe('won')
  })

  test('gagne sur 200 graines différentes : les pièges ne l’arrêtent pas', () => {
    const room = roomOf(put(emptyCastle(), [[3, 4, '^'], [4, 4, '^'], [5, 4, '^'], [9, 2, '^'], [9, 3, '^'], [9, 5, '^']]))
    const rng = createRng(77)
    for (let i = 0; i < 200; i++) expect(playBot(room, nextU32(rng)).result.status, `graine ${i}`).toBe('won')
  })

  test.each(HERO_IDS)('%s : gagne la démo et un château à pièges et barricades, et son replay est rejoué à l’identique', (hero) => {
    const castle = roomOf(put(emptyCastle(), [[10, 2, '^'], [11, 2, '^'], [3, 6, 'B'], [4, 6, 'B'], [7, 4, 'B']]))
    for (const room of [demoRoom(), castle]) {
      const { replay, result } = playBot(room, 11, hero)
      expect(result.status, hero).toBe('won')
      expect(replay.hero).toBe(hero)
      expect(runRaid(room, replay)).toEqual(result)
    }
  })

  describe('gardiens', () => {
    const door = (kind: string) => put(emptyCastle(), [1, 2, 3, 4, 5, 6, 7].map((y): [number, number, string] => [7, y, y === 4 ? kind : '#']))

    test('perce un couloir barré par un soldat avec chaque héros, par un bouclier avec l’épéiste et l’archer', () => {
      const cases: [string, string][] = [['1', 'sword'], ['1', 'archer'], ['1', 'mage'], ['4', 'sword'], ['4', 'archer']]
      for (const [kind, hero] of cases) {
        const room = roomOf(door(kind))
        const { replay, result } = playBot(room, 3, hero as 'sword')
        expect(result.status, `${kind} ${hero}`).toBe('won')
        expect(runRaid(room, replay)).toEqual(result)
      }
    })

    test('un chef dans la porte : quelle que soit l’issue, le replay reste rejouable', () => {
      for (const hero of HERO_IDS) {
        const room = roomOf(door('5'))
        const { replay, result } = playBot(room, 3, hero)
        expect(runRaid(room, replay)).toEqual(result)
      }
    })

    test('le bouclier dans la porte coûte du temps : il faut le détruire', () => {
      const free = playBot(roomOf(put(emptyCastle(), [1, 2, 3, 4, 5, 6, 7].map((y): [number, number, string] => [7, y, y === 4 ? '.' : '#']))), 3)
      const blocked = playBot(roomOf(door('4')), 3)
      expect(blocked.result.ticks).toBeGreaterThan(free.result.ticks + 60)
    })

    test('traverse un château garni de tous les types, avec chaque héros', () => {
      const plan = put(emptyCastle(), [[6, 3, '1'], [7, 5, '2'], [9, 4, '3']])
      for (const hero of HERO_IDS) expect(playBot(roomOf(plan), 11, hero).result.status).toBe('won')
    })
  })
})
