import { describe, expect, test } from 'vitest'
import {
  LUMBERJACK_WOOD_PER_HOUR,
  MAX_LEVEL,
  MAX_WAREHOUSE,
  MINER_CELLS_PER_HOUR,
  MINE_FIRST_SIDE,
  MINE_MAX_DEPTH,
  MINE_MAX_SIDE,
  START_WORKERS,
  WAREHOUSE_LEVELS,
  advanceMine,
  advanceWood,
  descend,
  descentCost,
  maxWorkers,
  mineCells,
  mineLayout,
  mineRemainingMs,
  mineSeedOf,
  mineSide,
  mineStatus,
  raidLoot,
  simulateProgression,
  stockFullMs,
  stonePerCell,
  stonePerHour,
  warehouseCap,
  warehouseLevelFor,
  warehouseUpgradePrice,
  woodPerHour,
  workerPrice,
} from '@pylfaur/sim'
import type { MineState } from '@pylfaur/sim'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const T0 = Date.UTC(2026, 0, 1)
const fresh = (over: Partial<MineState> = {}): MineState => ({ depth: 1, dug: 0, stone: 0, atMs: T0, ...over })

describe('grilles de la mine', () => {
  test('la première grille fait 6 × 6, chaque descente ajoute une rangée et une colonne, jusqu’à 12 × 12', () => {
    expect(MINE_FIRST_SIDE).toBe(6)
    expect(mineSide(1)).toBe(6)
    expect(mineCells(1)).toBe(36)
    expect(mineSide(2)).toBe(7)
    expect(mineSide(7)).toBe(12)
    expect(mineSide(MINE_MAX_DEPTH)).toBe(MINE_MAX_SIDE)
    expect(mineCells(MINE_MAX_DEPTH)).toBe(144)
  })

  test('plus on descend, plus chaque case rapporte de pierre', () => {
    for (let depth = 2; depth <= MINE_MAX_DEPTH; depth++) expect(stonePerCell(depth)).toBeGreaterThan(stonePerCell(depth - 1))
    expect(stonePerCell(1)).toBe(2)
  })

  test('la descente coûte de l’or, de plus en plus, et n’existe plus tout au fond', () => {
    expect(descentCost(1)).toBe(100)
    expect(descentCost(2)).toBe(400)
    for (let depth = 2; depth < MINE_MAX_DEPTH; depth++) expect(descentCost(depth)!).toBeGreaterThan(descentCost(depth - 1)!)
    expect(descentCost(MINE_MAX_DEPTH)).toBeNull()
  })

  test('une profondeur inconnue est refusée', () => {
    for (const depth of [0, -1, 1.5, MINE_MAX_DEPTH + 1]) expect(() => mineSide(depth)).toThrow(RangeError)
  })
})

describe('travail des mineurs', () => {
  test('quatre cases par heure et par mineur, la pierre de chaque case va au stock', () => {
    expect(MINER_CELLS_PER_HOUR).toBe(4)
    const after = advanceMine(fresh(), 1, 1000, T0 + HOUR)
    expect(after).toEqual({ depth: 1, dug: 4, stone: 4 * stonePerCell(1), atMs: T0 + HOUR })
    expect(advanceMine(fresh(), 3, 1000, T0 + HOUR).dug).toBe(12)
  })

  test('une grille de départ prend des heures, jamais une minute', () => {
    const started = advanceMine(fresh(), 1, 1000, T0 + MINUTE)
    expect(started.dug).toBe(0)
    // Même avec le plus de mineurs permis au niveau 1, la première grille reste une affaire de plusieurs heures.
    const allMiners = maxWorkers('miner', 1)
    const hours = mineCells(1) / (allMiners * MINER_CELLS_PER_HOUR)
    expect(hours).toBeGreaterThanOrEqual(2)
  })

  test('la fraction de case en cours reste en cours : lire souvent ou rarement donne le même résultat', () => {
    let often = fresh()
    for (let now = T0 + 7 * MINUTE; now <= T0 + 6 * HOUR; now += 7 * MINUTE) often = advanceMine(often, 3, 5000, now)
    const last = T0 + Math.floor((6 * HOUR) / (7 * MINUTE)) * 7 * MINUTE
    const once = advanceMine(fresh(), 3, 5000, last)
    expect(often.dug).toBe(once.dug)
    expect(often.stone).toBe(once.stone)
  })

  test('la grille finie arrête les mineurs : le temps passé à attendre ne se rattrape pas', () => {
    const done = advanceMine(fresh(), 3, 5000, T0 + 24 * HOUR)
    expect(done.dug).toBe(mineCells(1))
    expect(done.stone).toBe(mineCells(1) * stonePerCell(1))
    expect(mineStatus(done, 5000)).toBe('finished')
    const later = advanceMine(done, 3, 5000, T0 + 100 * HOUR)
    expect(later).toEqual({ ...done, atMs: T0 + 100 * HOUR })
  })

  test('un entrepôt plein arrête les mineurs, et ils ne rattrapent rien quand de la place revient', () => {
    const full = advanceMine(fresh(), 3, 20, T0 + 10 * HOUR)
    expect(full.stone).toBe(20)
    expect(full.dug).toBe(10)
    expect(mineStatus(full, 20)).toBe('full')
    const spent = advanceMine({ ...full, stone: 0 }, 3, 20, T0 + 10 * HOUR + 5 * MINUTE)
    expect(spent.dug).toBe(full.dug + 1)
  })

  test('jamais plus de pierre que la place restante dans l’entrepôt', () => {
    for (const cap of [5, 20, 37, 100]) {
      const state = advanceMine(fresh(), 4, cap, T0 + 100 * HOUR)
      expect(state.stone, `capacité ${cap}`).toBeLessThanOrEqual(cap)
    }
  })

  test('un stock au-dessus de la capacité (butin d’un raid) n’est pas rogné', () => {
    const state = advanceMine(fresh({ stone: 500 }), 3, 400, T0 + 10 * HOUR)
    expect(state.stone).toBe(500)
    expect(state.dug).toBe(0)
  })

  test('sans mineur, rien ne se creuse ; le temps qui recule ne change rien', () => {
    expect(advanceMine(fresh(), 0, 1000, T0 + HOUR)).toEqual({ ...fresh(), atMs: T0 + HOUR })
    expect(advanceMine(fresh({ dug: 3 }), 2, 1000, T0 - HOUR)).toEqual(fresh({ dug: 3 }))
  })

  test('des valeurs impossibles sont refusées', () => {
    expect(() => advanceMine(fresh({ dug: 37 }), 1, 100, T0 + HOUR)).toThrow(RangeError)
    expect(() => advanceMine(fresh({ stone: -1 }), 1, 100, T0 + HOUR)).toThrow(RangeError)
    expect(() => advanceMine(fresh(), -1, 100, T0 + HOUR)).toThrow(RangeError)
  })

  test('déterministe', () => {
    expect(advanceMine(fresh(), 5, 700, T0 + 13 * HOUR + 17 * MINUTE)).toEqual(advanceMine(fresh(), 5, 700, T0 + 13 * HOUR + 17 * MINUTE))
  })

  test('pierre par heure affichée = ce que les mineurs produisent vraiment', () => {
    const state = advanceMine(fresh(), 2, 5000, T0 + HOUR)
    expect(state.stone).toBe(stonePerHour(2, 1))
  })
})

describe('descente', () => {
  test('seulement quand la grille est finie, et les mineurs repartent de l’instant de la descente', () => {
    expect(() => descend(fresh({ dug: 35 }), T0)).toThrow(RangeError)
    const done = fresh({ dug: mineCells(1), stone: 50 })
    expect(descend(done, T0 + 5 * HOUR)).toEqual({ depth: 2, dug: 0, stone: 50, atMs: T0 + 5 * HOUR })
  })

  test('on ne descend pas sous la dernière profondeur', () => {
    expect(() => descend(fresh({ depth: MINE_MAX_DEPTH, dug: mineCells(MINE_MAX_DEPTH) }), T0)).toThrow(RangeError)
  })
})

describe('clairière', () => {
  test('six bois par heure et par bûcheron, jusqu’à l’entrepôt', () => {
    expect(LUMBERJACK_WOOD_PER_HOUR).toBe(6)
    expect(woodPerHour(3)).toBe(18)
    expect(advanceWood({ amount: 0, atMs: T0 }, 2, 1000, T0 + 3 * HOUR)).toEqual({ amount: 36, atMs: T0 + 3 * HOUR })
    expect(advanceWood({ amount: 90, atMs: T0 }, 2, 100, T0 + 10 * HOUR).amount).toBe(100)
  })

  test('un stock au-dessus de la capacité n’est pas rogné ; sans bûcheron, rien ne pousse', () => {
    expect(advanceWood({ amount: 150, atMs: T0 }, 3, 100, T0 + 5 * HOUR).amount).toBe(150)
    expect(advanceWood({ amount: 10, atMs: T0 }, 0, 100, T0 + 5 * HOUR).amount).toBe(10)
  })
})

describe('travailleurs', () => {
  test('on commence avec un mineur et un bûcheron ; le n-ième coûte n fois le prix de base', () => {
    expect(START_WORKERS).toBe(1)
    expect(workerPrice('miner', 1)).toBe(120)
    expect(workerPrice('miner', 2)).toBe(180)
    expect(workerPrice('lumberjack', 1)).toBe(100)
    expect(() => workerPrice('miner', 0)).toThrow(RangeError)
  })

  test('le nombre maximal grandit avec le niveau du château', () => {
    expect(maxWorkers('miner', 1)).toBe(3)
    expect(maxWorkers('lumberjack', 1)).toBe(2)
    for (let level = 2; level <= MAX_LEVEL; level++) {
      expect(maxWorkers('miner', level)).toBeGreaterThan(maxWorkers('miner', level - 1))
      expect(maxWorkers('lumberjack', level)).toBeGreaterThan(maxWorkers('lumberjack', level - 1))
    }
  })
})

describe('entrepôt', () => {
  test('dix niveaux, capacité et prix croissants, pas de prix au premier', () => {
    expect(MAX_WAREHOUSE).toBe(10)
    expect(WAREHOUSE_LEVELS[0]!.price).toBeUndefined()
    for (let level = 2; level <= MAX_WAREHOUSE; level++) {
      expect(warehouseCap(level)).toBeGreaterThan(warehouseCap(level - 1))
      if (level > 2) expect(warehouseUpgradePrice(level - 1)!).toBeGreaterThan(warehouseUpgradePrice(level - 2)!)
    }
    expect(warehouseUpgradePrice(MAX_WAREHOUSE)).toBeNull()
  })

  test('plus petit entrepôt qui suffit à une quantité', () => {
    expect(warehouseLevelFor(0)).toBe(1)
    expect(warehouseLevelFor(400)).toBe(1)
    expect(warehouseLevelFor(401)).toBe(2)
    expect(warehouseLevelFor(warehouseCap(MAX_WAREHOUSE) + 1)).toBeNull()
  })

  test('un niveau inconnu est refusé', () => {
    for (const level of [0, 11, 1.5]) expect(() => warehouseCap(level)).toThrow(RangeError)
  })
})

describe('butin de raid en matériaux', () => {
  test('peu : 5 plus le niveau du château pillé, réparti entre bois et pierre', () => {
    expect(raidLoot(1)).toEqual({ wood: 3, stone: 3 })
    expect(raidLoot(10)).toEqual({ wood: 7, stone: 8 })
    expect(() => raidLoot(-1)).toThrow(RangeError)
  })
})

describe('l’Atelier face aux améliorations du château', () => {
  test('sans raid, l’Atelier seul ne suffit pas : l’or reste le nerf de la guerre', () => {
    const reached = simulateProgression({ raidsPerDay: 0, winRate: 0.7, treasureFill: 0.6, maxDays: 365 })
    expect(reached.slice(1).every((r) => r.hours === null)).toBe(true)
  })
})

describe('forme de la grille d’un compte', () => {
  const seed = mineSeedOf('AbCdEfGhIj')

  test('la graine d’un compte est stable et diffère d’un compte à l’autre', () => {
    expect(mineSeedOf('AbCdEfGhIj')).toBe(seed)
    expect(mineSeedOf('AbCdEfGhIk')).not.toBe(seed)
    expect(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32).toBe(true)
  })

  test.each([1, 2, 7, 20])('profondeur %i : toutes les cases, une fois chacune, à partir de l’escalier en haut', (depth) => {
    const layout = mineLayout(seed, depth)
    expect(layout.side).toBe(mineSide(depth))
    expect(layout.order).toHaveLength(mineCells(depth))
    expect(new Set(layout.order).size).toBe(mineCells(depth))
    expect(layout.order.every((c) => Number.isInteger(c) && c >= 0 && c < mineCells(depth))).toBe(true)
    expect(layout.order[0]).toBe(layout.entry)
    expect(layout.entry).toBeLessThan(layout.side)
  })

  test('chaque case creusée touche une case déjà creusée : les mineurs avancent de proche en proche', () => {
    for (const depth of [1, 3, 12]) {
      const { side, order } = mineLayout(seed, depth)
      const dug = new Set<number>([order[0]!])
      for (const cell of order.slice(1)) {
        const x = cell % side
        const y = Math.floor(cell / side)
        const neighbours = [x > 0 && cell - 1, x < side - 1 && cell + 1, y > 0 && cell - side, y < side - 1 && cell + side].filter((n) => n !== false) as number[]
        expect(neighbours.some((n) => dug.has(n)), `case ${cell}, profondeur ${depth}`).toBe(true)
        dug.add(cell)
      }
    }
  })

  test('même compte et même profondeur : même grille ; autre compte ou autre profondeur : autre grille', () => {
    expect(mineLayout(seed, 4)).toEqual(mineLayout(seed, 4))
    const others = ['compte-1', 'compte-2', 'compte-3', 'compte-4'].map((id) => mineLayout(mineSeedOf(id), 3).order.join())
    expect(new Set([...others, mineLayout(seed, 3).order.join()]).size).toBe(5)
    expect(mineLayout(seed, 3).order.join()).not.toBe(mineLayout(seed, 4).order.join())
  })

  test('des veines de minerai, toutes différentes, dans la grille', () => {
    for (const depth of [1, 5, 20]) {
      const { veins } = mineLayout(seed, depth)
      expect(veins.length).toBeGreaterThanOrEqual(2)
      expect(new Set(veins).size).toBe(veins.length)
      expect(veins.every((c) => c >= 0 && c < mineCells(depth))).toBe(true)
      expect([...veins].sort((a, b) => a - b)).toEqual([...veins])
    }
  })
})

describe('durées restantes', () => {
  test('grille : cases restantes au rythme des mineurs, moins le temps déjà écoulé depuis le dernier instant compté', () => {
    const state = fresh({ dug: 30 }) // 6 cases à creuser
    expect(mineRemainingMs(state, 1, T0)).toBe(Math.ceil((6 * HOUR) / 4)) // 1 h 30
    expect(mineRemainingMs(state, 3, T0)).toBe(30 * MINUTE)
    expect(mineRemainingMs(state, 3, T0 + 10 * MINUTE)).toBe(20 * MINUTE)
    expect(mineRemainingMs(state, 3, T0 + 5 * HOUR)).toBe(0)
  })

  test('grille finie : 0 ; sans mineur : jamais', () => {
    expect(mineRemainingMs(fresh({ dug: 36 }), 2, T0)).toBe(0)
    expect(mineRemainingMs(fresh({ dug: 10 }), 0, T0)).toBeNull()
  })

  test('entrepôt : temps avant qu’une ressource atteigne la capacité', () => {
    expect(stockFullMs(0, 400, 6, T0, T0)).toBe(Math.ceil((400 * HOUR) / 6))
    expect(stockFullMs(300, 400, 100, T0, T0 + 30 * MINUTE)).toBe(30 * MINUTE)
    expect(stockFullMs(400, 400, 6, T0, T0)).toBe(0)
    expect(stockFullMs(10, 400, 0, T0, T0)).toBeNull()
  })

  test('la durée annoncée est bien celle au bout de laquelle la grille est finie', () => {
    const state = fresh({ dug: 20 })
    const ms = mineRemainingMs(state, 2, T0)!
    expect(advanceMine(state, 2, 5000, T0 + ms).dug).toBe(mineCells(1))
    expect(advanceMine(state, 2, 5000, T0 + ms - MINUTE).dug).toBeLessThan(mineCells(1))
  })
})
