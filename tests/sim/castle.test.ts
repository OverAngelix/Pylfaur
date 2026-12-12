import { describe, expect, test } from 'vitest'
import {
  BARRICADE_COST, CASTLE_BUDGET, CASTLE_HEIGHT, FREE_CASTLE_VERSION, CASTLE_WIDTH, TRAP_COST, TILE_COSTS,
  castleCost, createRng, emptyCastle, nextInt, runRaid, validateCastle,
} from '@castle-raid/sim'
import type { CastleErrorCode, CastlePlan } from '@castle-raid/sim'

function put(plan: CastlePlan, cells: [number, number, string][]): CastlePlan {
  const rows = plan.rows.map((r) => r.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return { version: plan.version, rows: rows.map((r) => r.join('')) }
}

const codes = (plan: unknown, limits?: Parameters<typeof validateCastle>[1]): CastleErrorCode[] =>
  validateCastle(plan, limits).errors.map((e) => e.code)

describe('emptyCastle', () => {
  test('est valide, gratuit et à la bonne taille', () => {
    const plan = emptyCastle()
    const v = validateCastle(plan)
    expect(v.ok).toBe(true)
    expect(v.cost).toBe(0)
    if (!v.ok) return
    expect(v.room).toMatchObject({ width: CASTLE_WIDTH, height: CASTLE_HEIGHT, start: { x: 1, y: 1 }, treasure: { x: 13, y: 7 } })
    expect(plan.version).toBe(FREE_CASTLE_VERSION)
  })

  test('est jouable jusqu’à la victoire', () => {
    const v = validateCastle(emptyCastle())
    if (!v.ok) throw new Error('château vide invalide')
    const result = runRaid(v.room, { version: 1, seed: 1, inputs: [{ tick: 0, mx: 127, my: 127, attack: false }] })
    expect(result.status).toBe('won')
  })

  test('accepte une autre taille', () => {
    const limits = { width: 5, height: 5, budget: 0 }
    expect(validateCastle(emptyCastle(limits), limits).ok).toBe(true)
  })
})

describe('budget', () => {
  test('les coûts viennent de la configuration', () => {
    expect(TILE_COSTS['^']).toBe(TRAP_COST)
    expect(TILE_COSTS.B).toBe(BARRICADE_COST)
    expect(castleCost(['#^B^.S'])).toBe(2 * TRAP_COST + BARRICADE_COST)
  })

  test('exactement le budget est accepté, un point de plus est refusé', () => {
    const base = emptyCastle()
    const traps = CASTLE_BUDGET / TRAP_COST
    const sixTraps = put(base, Array.from({ length: traps }, (_, i) => [2 + i, 4, '^']))
    expect(validateCastle(sixTraps)).toMatchObject({ ok: true, cost: CASTLE_BUDGET })
    const over = put(sixTraps, [[2 + traps, 4, 'B']])
    const v = validateCastle(over)
    expect(v.ok).toBe(false)
    expect(v.cost).toBe(CASTLE_BUDGET + BARRICADE_COST)
    expect(v.errors.map((e) => e.code)).toEqual(['budget'])
    expect(v.errors[0]?.message).toContain(String(CASTLE_BUDGET + BARRICADE_COST))
  })

  test('murs intérieurs gratuits', () => {
    const walls = put(emptyCastle(), [[5, 3, '#'], [5, 4, '#'], [6, 3, '#']])
    expect(validateCastle(walls)).toMatchObject({ ok: true, cost: 0 })
  })
})

describe('erreurs de contenu (toutes remontées à la fois)', () => {
  const base = emptyCastle()

  test('départ manquant ou en double', () => {
    expect(codes(put(base, [[1, 1, '.']]))).toEqual(['start'])
    expect(codes(put(base, [[2, 2, 'S']]))).toEqual(['start'])
  })

  test('trésor manquant ou en double', () => {
    expect(codes(put(base, [[13, 7, '.']]))).toEqual(['treasure'])
    expect(codes(put(base, [[12, 7, 'T']]))).toEqual(['treasure'])
  })

  test('contour ouvert', () => {
    expect(codes(put(base, [[0, 4, '.']]))).toEqual(['border'])
    expect(codes(put(base, [[7, 0, '^']]))).toContain('border')
  })

  test('case inconnue', () => {
    expect(codes(put(base, [[4, 4, 'x']]))).toEqual(['unknown-tile'])
  })

  test('plusieurs erreurs en même temps', () => {
    const plan = put(base, [[1, 1, '.'], [0, 4, '.'], ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((x): [number, number, string] => [x, 4, '^'])])
    expect(new Set(codes(plan))).toEqual(new Set(['start', 'border', 'budget']))
  })

  test('le coût est renvoyé même pour un plan invalide', () => {
    expect(validateCastle(put(base, [[1, 1, '.'], [4, 4, '^']])).cost).toBe(TRAP_COST)
  })
})

describe('taille et format', () => {
  test.each([
    ['ligne en trop', { version: 1, rows: [...emptyCastle().rows, '#'.repeat(CASTLE_WIDTH)] }],
    ['ligne manquante', { version: 1, rows: emptyCastle().rows.slice(1) }],
    ['ligne trop courte', { version: 1, rows: emptyCastle().rows.map((r, i) => (i === 3 ? r.slice(1) : r)) }],
  ])('taille incorrecte : %s', (_n, plan) => {
    expect(codes(plan)).toEqual(['size'])
  })

  test('version inconnue', () => {
    expect(codes({ ...emptyCastle(), version: 6 })).toEqual(['version'])
    expect(codes({ rows: emptyCastle().rows })).toEqual(['version'])
  })

  test.each([
    ['null', null], ['undefined', undefined], ['nombre', 42], ['texte', 'château'], ['tableau', []],
    ['objet vide', {}], ['sans lignes', { version: 1 }], ['lignes en texte', { version: 1, rows: 'abc' }],
    ['lignes non textuelles', { version: 1, rows: [1, 2, 3] }],
  ])('illisible : %s', (_n, plan) => {
    const v = validateCastle(plan)
    expect(v.ok).toBe(false)
    expect(v.errors[0]?.code).toBe('invalid-format')
    expect(v.cost).toBe(0)
  })

  test('ne modifie pas le plan reçu', () => {
    const plan = Object.freeze({ version: 1, rows: Object.freeze([...emptyCastle().rows]) })
    expect(validateCastle(plan).ok).toBe(true)
  })
})

describe('chemin du départ au trésor', () => {
  const wallColumn = (plan: CastlePlan, x: number, except: number[] = []) =>
    put(plan, Array.from({ length: CASTLE_HEIGHT - 2 }, (_, i): [number, number, string] => [x, i + 1, '#']).filter(([, y]) => !except.includes(y)))

  test('un mur de part en part coupe le château', () => {
    expect(codes(wallColumn(emptyCastle(), 7))).toEqual(['no-path'])
  })

  test('une ouverture dans le mur suffit', () => {
    expect(validateCastle(wallColumn(emptyCastle(), 7, [4])).ok).toBe(true)
  })

  test('une barricade ou un piège dans l’ouverture ne bloque pas (on les franchit)', () => {
    for (const tile of ['B', '^']) {
      const plan = put(wallColumn(emptyCastle(), 7, [4]), [[7, 4, tile]])
      expect(validateCastle(plan).ok, tile).toBe(true)
    }
  })

  test('une simple jonction en diagonale ne compte pas (le héros n’y passe pas)', () => {
    const plan = { version: 1, rows: ['#####', '#S#.#', '##.##', '#.#T#', '#####'] }
    expect(codes(plan, { width: 5, height: 5, budget: 60 })).toEqual(['no-path'])
  })

  test('le chemin peut être long et tortueux', () => {
    const snake = {
      version: 1,
      rows: ['#######', '#S....#', '#####.#', '#.....#', '#.#####', '#....T#', '#######'],
    }
    expect(validateCastle(snake, { width: 7, height: 7, budget: 60 }).ok).toBe(true)
  })
})

describe('robustesse : aucune donnée ne fait planter la validation', () => {
  test('300 plans aléatoires, cohérence du verdict', () => {
    const rng = createRng(123)
    const alphabet = '#.ST B^x?'
    let valid = 0
    for (let i = 0; i < 300; i++) {
      const plan = emptyCastle()
      const rows = plan.rows.map((r) => r.split(''))
      const edits = nextInt(rng, 25)
      for (let e = 0; e < edits; e++) {
        const y = nextInt(rng, CASTLE_HEIGHT)
        const x = nextInt(rng, CASTLE_WIDTH)
        ;(rows[y] as string[])[x] = alphabet[nextInt(rng, alphabet.length)] as string
      }
      const candidate = { version: 1, rows: rows.map((r) => r.join('')) }
      const v = validateCastle(candidate)
      if (v.ok) {
        valid++
        expect(v.errors).toEqual([])
        expect(v.cost).toBeLessThanOrEqual(CASTLE_BUDGET)
        expect(v.room.width).toBe(CASTLE_WIDTH)
      } else {
        expect(v.errors.length).toBeGreaterThan(0)
        expect(v.room).toBeNull()
      }
    }
    expect(valid).toBeGreaterThan(5)
    expect(valid).toBeLessThan(300)
  })
})
