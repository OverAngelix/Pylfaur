import { describe, expect, test } from 'vitest'
import {
  CASTLE_LEVELS, CONTENT_UNLOCKS, GUARDIANS, GUARDIAN_KINDS, MAX_LEVEL, MODULAR_SLOTS, TRAPS, TRAP_KINDS, emptyCastle, emptyModularCastle, isValidLevel,
  levelDef, limitsForLevel, newContentAt, nextUpgrade, treasureCapOf, unlockedChars, validateCastle,
} from '@pylfaur/sim'
import type { CastlePlan, RoomSlot } from '@pylfaur/sim'

function put(plan: CastlePlan, cells: [number, number, string][]): CastlePlan {
  const rows = plan.rows.map((r) => r.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return { ...plan, rows: rows.map((r) => r.join('')) }
}
const codes = (plan: unknown, level: number) => validateCastle(plan, limitsForLevel(level)).errors.map((e) => e.code)
const S = 'square' as const

describe('table des niveaux', () => {
  test('dix niveaux numérotés de 1 à 10', () => {
    expect(MAX_LEVEL).toBe(10)
    expect(CASTLE_LEVELS.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect([1, 10, 5].every(isValidLevel)).toBe(true)
    for (const bad of [0, 11, 1.5, '2', null, Number.NaN]) expect(isValidLevel(bad), String(bad)).toBe(false)
    expect(() => levelDef(0)).toThrow(RangeError)
    expect(() => levelDef(11)).toThrow(RangeError)
  })

  test('salles : de 6 à 16 ; jamais plus que la grille', () => {
    expect(CASTLE_LEVELS.map((l) => l.rooms)).toEqual([6, 6, 8, 8, 10, 10, 12, 12, 14, 16])
    expect(Math.max(...CASTLE_LEVELS.map((l) => l.rooms))).toBe(MODULAR_SLOTS)
  })

  test('plafond du trésor : 1 000, 3 000, 6 000, 10 000, 15 000 par tranche de deux niveaux', () => {
    expect(CASTLE_LEVELS.map((l) => l.treasureCap)).toEqual([1000, 1000, 3000, 3000, 6000, 6000, 10000, 10000, 15000, 15000])
    expect(treasureCapOf(1)).toBe(1000)
    expect(treasureCapOf(7)).toBe(10000)
  })

  test('budget et prix croissent à chaque niveau ; pas de prix au niveau 1', () => {
    const budgets = CASTLE_LEVELS.map((l) => l.budget)
    expect(budgets).toEqual([250, 290, 340, 390, 450, 510, 580, 650, 720, 800])
    for (let i = 1; i < budgets.length; i++) expect(budgets[i]!, `niveau ${i + 1}`).toBeGreaterThan(budgets[i - 1]!)
    expect(CASTLE_LEVELS[0]!.upgrade).toBeUndefined()
    const prices = CASTLE_LEVELS.slice(1).map((l) => l.upgrade!)
    expect(prices.every((p) => Number.isInteger(p.gold) && p.gold > 0 && Number.isInteger(p.wood) && p.wood > 0 && Number.isInteger(p.stone) && p.stone > 0)).toBe(true)
    for (let i = 1; i < prices.length; i++) {
      expect(prices[i]!.gold).toBeGreaterThan(prices[i - 1]!.gold)
      expect(prices[i]!.wood).toBeGreaterThan(prices[i - 1]!.wood)
      expect(prices[i]!.stone).toBeGreaterThan(prices[i - 1]!.stone)
    }
  })

  test('prix du niveau suivant, et rien au niveau maximum', () => {
    expect(nextUpgrade(1)).toEqual({ level: 2, gold: 600, wood: 40, stone: 70 })
    expect(nextUpgrade(9)).toEqual({ level: 10, ...CASTLE_LEVELS[9]!.upgrade })
    expect(nextUpgrade(10)).toBeNull()
  })
})

describe('déblocages', () => {
  const everyChar = ['B', ...TRAP_KINDS.map((k) => TRAPS[k].char), ...GUARDIAN_KINDS.map((k) => GUARDIANS[k].char)]

  test('chaque contenu a un niveau de déblocage, entre 1 et 10', () => {
    expect(Object.keys(CONTENT_UNLOCKS).sort()).toEqual([...everyChar].sort())
    for (const unlock of Object.values(CONTENT_UNLOCKS)) {
      expect(unlock.level).toBeGreaterThanOrEqual(1)
      expect(unlock.level).toBeLessThanOrEqual(MAX_LEVEL)
      expect(unlock.name.length).toBeGreaterThan(2)
    }
  })

  test('le niveau 1 permet barricade, pointes, toile, brasier, soldat et archer ; tout est là au niveau 5', () => {
    expect([...unlockedChars(1)].sort()).toEqual(['1', '2', 'B', 'F', 'G', '^'])
    expect([...unlockedChars(5)].sort()).toEqual([...everyChar].sort())
    expect([...unlockedChars(10)].sort()).toEqual([...everyChar].sort())
  })

  test('les déblocages ne font que s’ajouter', () => {
    for (let level = 2; level <= MAX_LEVEL; level++) {
      const before = unlockedChars(level - 1)
      for (const char of before) expect(unlockedChars(level).has(char), `${char} au niveau ${level}`).toBe(true)
    }
  })

  test('newContentAt : chaque contenu apparaît une seule fois sur les dix niveaux', () => {
    const all = Array.from({ length: MAX_LEVEL }, (_, i) => newContentAt(i + 1).map((c) => c.kind)).flat()
    expect(all).toHaveLength(everyChar.length)
    expect(new Set(all).size).toBe(everyChar.length)
    expect(newContentAt(1).map((c) => c.kind)).toContain('barricade')
    expect(newContentAt(5).map((c) => c.name)).toEqual(['Lame verticale', 'Chef'])
    expect(newContentAt(2).map((c) => c.name)).toEqual(['Mine', 'Mage blanc'])
    expect(newContentAt(6)).toEqual([])
  })
})

describe('validation selon le niveau', () => {
  const base = emptyModularCastle()

  test('limites du niveau : budget, salles et contenus permis', () => {
    const limits = limitsForLevel(3)
    expect([limits.budget, limits.maxRooms]).toEqual([340, 8])
    expect(limits.unlocked?.has('H')).toBe(true)
    expect(limits.unlocked?.has('W')).toBe(false)
  })

  test('un contenu verrouillé est refusé avec son nom et son niveau, autorisé une fois le niveau atteint', () => {
    const mine = put(base, [[4, 3, 'X']])
    expect(codes(mine, 1)).toEqual(['locked'])
    expect(validateCastle(mine, limitsForLevel(1)).errors[0]?.message).toBe('Contenu verrouillé : Mine (niveau 2).')
    expect(codes(mine, 2)).toEqual([])
    const chief = put(base, [[14, 9, '5']])
    expect(codes(chief, 4)).toEqual(['locked'])
    expect(codes(chief, 5)).toEqual([])
  })

  test('plusieurs contenus verrouillés sont tous listés dans un seul message', () => {
    const plan = put(base, [[4, 3, 'X'], [12, 3, 'H'], [4, 9, '^']])
    const errors = validateCastle(plan, limitsForLevel(1)).errors
    expect(errors.filter((e) => e.code === 'locked')).toHaveLength(1)
    expect(errors[0]?.message).toContain('Mine (niveau 2)')
    expect(errors[0]?.message).toContain('Herse (niveau 3)')
    expect(errors[0]?.message).not.toContain('Pointes')
  })

  test('sans limite de niveau, tout est permis', () => {
    expect(validateCastle(put(base, [[4, 3, '5'], [12, 3, '5'], [4, 9, '5']])).errors.map((e) => e.code)).toEqual(['budget']) // 75 points, mais rien de verrouillé
    expect(validateCastle(put(base, [[4, 3, 'F'], [12, 3, 'H']])).ok).toBe(true)
  })

  test('nombre de salles : le maximum de chaque niveau, jusqu’à la grille pleine au niveau 10', () => {
    const rooms = (n: number) => emptyModularCastle(Array.from({ length: 16 }, (_, i): RoomSlot => (i < n ? S : null)))
    for (const [level, max] of [[1, 6], [3, 8], [5, 10], [7, 12], [9, 14], [10, 16]] as const) {
      expect(codes(rooms(max), level), `niveau ${level}`).toEqual([])
      if (max < 16) expect(codes(rooms(max + 1), level), `niveau ${level}`).toEqual(['rooms'])
    }
    expect(validateCastle(rooms(7), limitsForLevel(1)).errors[0]?.message).toContain('6 salles')
  })

  test('budget : 250 au niveau 1, 290 au niveau 2', () => {
    // 45 pointes (270 points) dans les salles du carré de départ, colonnes 2 à 6 et 9 à 13.
    const cells = [2, 3, 4, 5, 6, 9, 10, 11, 12].flatMap((x) => [1, 2, 3, 4, 5].map((y): [number, number, string] => [x, y, '^']))
    const plan = put(base, cells)
    expect(codes(plan, 1)).toEqual(['budget'])
    expect(codes(plan, 2)).toEqual([])
  })

  test('les anciens plans (version 3) se valident aussi avec un niveau', () => {
    expect(codes(emptyCastle(), 1)).toEqual([])
    expect(codes(put(emptyCastle() as never, [[3, 3, 'X']]), 1)).toEqual(['locked'])
  })
})
