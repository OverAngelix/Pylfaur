import { describe, expect, test } from 'vitest'
import {
  CASTLE_LEVELS, CONTENT_UNLOCKS, GUARDIANS, GUARDIAN_KINDS, MAX_LEVEL, MODULAR_SLOTS, TRAPS, TRAP_KINDS, emptyCastle, emptyModularCastle, isValidLevel,
  levelDef, limitsForLevel, newContentAt, nextUpgrade, treasureCapOf, unlockedChars, validateCastle,
} from '@castle-raid/sim'
import type { CastlePlan, RoomSlot } from '@castle-raid/sim'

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

  test('salles : 4, 4, 6, 6, 8, 8, 10, 10, 12, 12 ; jamais plus que la grille', () => {
    expect(CASTLE_LEVELS.map((l) => l.rooms)).toEqual([4, 4, 6, 6, 8, 8, 10, 10, 12, 12])
    expect(Math.max(...CASTLE_LEVELS.map((l) => l.rooms))).toBe(MODULAR_SLOTS)
  })

  test('plafond du trésor : 1 000, 3 000, 6 000, 10 000, 15 000 par tranche de deux niveaux', () => {
    expect(CASTLE_LEVELS.map((l) => l.treasureCap)).toEqual([1000, 1000, 3000, 3000, 6000, 6000, 10000, 10000, 15000, 15000])
    expect(treasureCapOf(1)).toBe(1000)
    expect(treasureCapOf(7)).toBe(10000)
  })

  test('budget et prix croissent à chaque niveau ; pas de prix au niveau 1', () => {
    const budgets = CASTLE_LEVELS.map((l) => l.budget)
    expect(budgets[0]).toBe(60)
    for (let i = 1; i < budgets.length; i++) expect(budgets[i]!, `niveau ${i + 1}`).toBeGreaterThan(budgets[i - 1]!)
    expect(CASTLE_LEVELS[0]!.upgrade).toBeUndefined()
    const prices = CASTLE_LEVELS.slice(1).map((l) => l.upgrade!)
    expect(prices.every((p) => Number.isInteger(p.gold) && p.gold > 0 && Number.isInteger(p.materials) && p.materials > 0)).toBe(true)
    for (let i = 1; i < prices.length; i++) {
      expect(prices[i]!.gold).toBeGreaterThan(prices[i - 1]!.gold)
      expect(prices[i]!.materials).toBeGreaterThan(prices[i - 1]!.materials)
    }
  })

  test('prix du niveau suivant, et rien au niveau maximum', () => {
    expect(nextUpgrade(1)).toEqual({ level: 2, gold: 600, materials: 20 })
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

  test('le niveau 1 permet barricade, pointes, toile et soldat ; le niveau 10 tout', () => {
    expect([...unlockedChars(1)].sort()).toEqual(['1', 'B', 'G', '^'])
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
    expect(newContentAt(8)).toEqual([{ kind: 'chief', name: 'Chef' }])
    expect(newContentAt(6).map((c) => c.name)).toEqual(['Lame verticale', 'Mage noir'])
    expect(newContentAt(3).map((c) => c.name)).toEqual(['Mine', 'Mage blanc'])
  })
})

describe('validation selon le niveau', () => {
  const base = emptyModularCastle()

  test('limites du niveau : budget, salles et contenus permis', () => {
    const limits = limitsForLevel(3)
    expect([limits.budget, limits.maxRooms]).toEqual([80, 6])
    expect(limits.unlocked?.has('X')).toBe(true)
    expect(limits.unlocked?.has('H')).toBe(false)
  })

  test('un contenu verrouillé est refusé avec son nom et son niveau, autorisé une fois le niveau atteint', () => {
    const fire = put(base, [[4, 3, 'F']])
    expect(codes(fire, 1)).toEqual(['locked'])
    expect(validateCastle(fire, limitsForLevel(1)).errors[0]?.message).toBe('Contenu verrouillé : Brasier (niveau 2).')
    expect(codes(fire, 2)).toEqual([])
    const chief = put(base, [[14, 9, '5']])
    expect(codes(chief, 7)).toEqual(['locked'])
    expect(codes(chief, 8)).toEqual([])
  })

  test('plusieurs contenus verrouillés sont tous listés dans un seul message', () => {
    const plan = put(base, [[4, 3, 'F'], [12, 3, 'H'], [4, 9, '^']])
    const errors = validateCastle(plan, limitsForLevel(1)).errors
    expect(errors.filter((e) => e.code === 'locked')).toHaveLength(1)
    expect(errors[0]?.message).toContain('Brasier (niveau 2)')
    expect(errors[0]?.message).toContain('Herse (niveau 4)')
    expect(errors[0]?.message).not.toContain('Pointes')
  })

  test('sans limite de niveau, tout est permis', () => {
    expect(validateCastle(put(base, [[4, 3, '5'], [12, 3, '5'], [4, 9, '5']])).errors.map((e) => e.code)).toEqual(['budget']) // 75 points, mais rien de verrouillé
    expect(validateCastle(put(base, [[4, 3, 'F'], [12, 3, 'H']])).ok).toBe(true)
  })

  test('nombre de salles : 4 jusqu’au niveau 2, 6 au niveau 3', () => {
    const five = emptyModularCastle([S, S, S, null, S, S, ...Array<RoomSlot>(6).fill(null)])
    const six = emptyModularCastle([S, S, S, null, S, S, S, ...Array<RoomSlot>(5).fill(null)])
    const seven = emptyModularCastle([S, S, S, S, S, S, S, ...Array<RoomSlot>(5).fill(null)])
    expect(codes(five, 2)).toEqual(['rooms'])
    expect(validateCastle(five, limitsForLevel(2)).errors[0]?.message).toContain('4 salles')
    expect(codes(five, 3)).toEqual([])
    expect(codes(six, 3)).toEqual([])
    expect(codes(seven, 3)).toEqual(['rooms'])
    expect(codes(seven, 5)).toEqual([])
    const full = emptyModularCastle(Array<RoomSlot>(12).fill(S))
    expect(codes(full, 8)).toEqual(['rooms'])
    expect(codes(full, 9)).toEqual([])
  })

  test('budget : 60 au niveau 1, 70 au niveau 2', () => {
    const cells: [number, number, string][] = [[4, 3, '^'], [5, 3, '^'], [6, 3, '^'], [4, 4, '^'], [5, 4, '^'], [6, 4, '^'], [4, 5, '^'], [5, 5, '^'], [6, 5, '^'], [7, 3, '^'], [7, 4, '^']]
    const plan = put(base, cells) // onze pointes : 66 points
    expect(codes(plan, 1)).toEqual(['budget'])
    expect(codes(plan, 2)).toEqual([])
  })

  test('les anciens plans (version 3) se valident aussi avec un niveau', () => {
    expect(codes(emptyCastle(), 1)).toEqual([])
    expect(codes(put(emptyCastle() as never, [[3, 3, 'F']]), 1)).toEqual(['locked'])
  })
})
