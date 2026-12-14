import { describe, expect, test } from 'vitest'
import {
  WALL_COST, CASTLE_VERSION, DEFAULT_MODULAR_ROOMS, HERO_IDS, GRAND_CASTLE_VERSION, MODULAR_CASTLE_VERSION, MODULAR_SLOTS, RAID_MAX_TICKS, ROOM_CASTLE_VERSION, ROOM_SLOTS, START_CELL, DEFAULT_TREASURE_CELL,
  defaultTreasureCellOf, emptyModularCastle, emptyRoomCastle, freeCellsPerRoom, gridOf, occupiedSlots, planCost, playBot, roomLayout, roomsConnected,
  roomSlotAt, startCellOf, validateCastle, V5_SLOTS, upgradeCastlePlan,
} from '@pylfaur/sim'
import type { CastlePlan, RoomSlot } from '@pylfaur/sim'

// Grille de 4 × 3 cases de salle, numérotées de gauche à droite puis de haut en bas :
//   .  1  .  .
//   4  5  6  .      une croix de cinq salles
//   .  9  .  .
const S = 'square' as const
const CROSS: RoomSlot[] = [null, S, null, null, S, S, S, null, null, S, null, null]
const ROW_OF_THREE: RoomSlot[] = [S, S, S, null, null, null, null, null, null, null, null, null]

function put(plan: CastlePlan, cells: [number, number, string][]): CastlePlan {
  const rows = plan.rows.map((r) => r.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return { ...plan, rows: rows.map((r) => r.join('')) }
}
const codes = (plan: unknown, limits?: Parameters<typeof validateCastle>[1]) => validateCastle(plan, limits).errors.map((e) => e.code)

describe('grille de salles', () => {
  test('quatre cases (version 4), douze (version 5) ou seize (version 6), rien d’autre', () => {
    expect(gridOf(ROOM_SLOTS)).toEqual({ cols: 2, rows: 2, width: 17, height: 13 })
    expect(gridOf(V5_SLOTS)).toEqual({ cols: 4, rows: 3, width: 33, height: 19 })
    expect(gridOf(MODULAR_SLOTS)).toEqual({ cols: 4, rows: 4, width: 33, height: 25 })
    expect(gridOf(5)).toBeNull()
    expect(() => roomLayout([S, S, S])).toThrow(RangeError)
  })

  test('départ dans la première salle occupée, trésor dans la dernière ; la version 4 garde ses cases fixes', () => {
    expect(startCellOf(emptyRoomCastle().rooms as RoomSlot[])).toEqual(START_CELL)
    expect(defaultTreasureCellOf(emptyRoomCastle().rooms as RoomSlot[])).toEqual(DEFAULT_TREASURE_CELL)
    expect(startCellOf(CROSS)).toEqual({ x: 9, y: 3 }) // salle 1 : origine (9,1)
    expect(defaultTreasureCellOf(CROSS)).toEqual({ x: 15, y: 15 }) // salle 9 : origine (9,13)
    expect(occupiedSlots(CROSS)).toEqual([1, 4, 5, 6, 9])
  })

  test('les salles doivent se toucher par un côté (une diagonale ne suffit pas)', () => {
    expect(roomsConnected(CROSS)).toBe(true)
    expect(roomsConnected(ROW_OF_THREE)).toBe(true)
    const diagonal: RoomSlot[] = [S, null, null, null, null, S, null, null, null, null, null, null]
    expect(roomsConnected(diagonal)).toBe(false)
    const apart: RoomSlot[] = [S, null, null, S, null, null, null, null, null, null, null, null]
    expect(roomsConnected(apart)).toBe(false)
    // Le dernier de la ligne et le premier de la suivante ont des numéros voisins, mais ne se touchent pas.
    const wrapped: RoomSlot[] = [null, null, null, S, S, null, null, null, null, null, null, null]
    expect(roomsConnected(wrapped)).toBe(false)
  })

  test('une porte seulement entre deux salles occupées ; une case de salle vide est un mur fixe', () => {
    const layout = roomLayout(CROSS)
    expect(layout[6]![12]).toEqual({ kind: 'door', slot: -1 }) // entre les salles 1 et 5
    expect(layout[9]![8]).toEqual({ kind: 'door', slot: -1 }) // entre 4 et 5
    expect(layout[3]![16]).toEqual({ kind: 'wall', slot: -1 }) // entre 1 et la case vide 2
    expect(layout[3]![24]).toEqual({ kind: 'wall', slot: -1 })
    expect(layout[3]![20]).toEqual({ kind: 'wall', slot: -1 }) // intérieur d'une case vide
    expect(layout[3]![12]).toEqual({ kind: 'floor', slot: 1 })
    expect(layout[0]![0]!.kind).toBe('border')
    expect(layout).toHaveLength(19)
    expect(layout[0]).toHaveLength(33)
  })

  test('cases libres : seules les salles occupées en ont', () => {
    const plan = emptyModularCastle(CROSS)
    expect(freeCellsPerRoom(CROSS, plan.rows)).toEqual([0, 34, 0, 0, 35, 35, 35, 0, 0, 34, 0, 0])
  })
})

describe('château neuf de la version 5', () => {
  test('valide, gratuit, départ et trésor posés, intérieur des cases vides en murs', () => {
    const plan = emptyModularCastle(CROSS)
    expect(plan.version).toBe(MODULAR_CASTLE_VERSION)
    expect(plan.rows).toHaveLength(19)
    expect(plan.rows[3]![9]).toBe('S')
    expect(plan.rows[15]![15]).toBe('T')
    expect(plan.rows[3]!.slice(17, 24)).toBe('#######')
    const validation = validateCastle(plan)
    expect(validation.ok).toBe(true)
    expect(validation.cost).toBe(0)
    if (validation.ok) expect([validation.room.width, validation.room.height]).toEqual([33, 19])
  })

  test('la version produite par l’éditeur est la 6 ; les 4 et 5 restent lisibles', () => {
    expect([CASTLE_VERSION, ROOM_CASTLE_VERSION, MODULAR_CASTLE_VERSION, GRAND_CASTLE_VERSION]).toEqual([6, 4, 5, 6])
    expect(emptyModularCastle().version).toBe(GRAND_CASTLE_VERSION)
    expect(emptyRoomCastle().version).toBe(ROOM_CASTLE_VERSION)
    expect(validateCastle(emptyRoomCastle()).ok).toBe(true)
  })

  test('château neuf par défaut : quatre salles carrées en carré dans l’angle de la grille', () => {
    const plan = emptyModularCastle()
    expect(plan.rooms).toEqual([...DEFAULT_MODULAR_ROOMS])
    expect(occupiedSlots(plan.rooms as never)).toEqual([0, 1, 4, 5])
    expect(validateCastle(plan).ok).toBe(true)
  })

  test('roomSlotAt : la salle qui contient une case, y compris vide ; -1 sur contour et séparations', () => {
    expect(roomSlotAt(1, 1, 12)).toBe(0)
    expect(roomSlotAt(7, 5, 12)).toBe(0)
    expect(roomSlotAt(8, 3, 12)).toBe(-1) // séparation (une porte)
    expect(roomSlotAt(12, 6, 12)).toBe(-1)
    expect(roomSlotAt(9, 1, 12)).toBe(1)
    expect(roomSlotAt(25, 13, 12)).toBe(11) // dernière case, même vide
    expect(roomSlotAt(0, 0, 12)).toBe(-1)
    expect(roomSlotAt(32, 18, 12)).toBe(-1)
    expect(roomSlotAt(9, 7, 4)).toBe(3)
    expect(roomSlotAt(1, 1, 5)).toBe(-1)
  })

  test('toutes les formes de deux à douze salles sont acceptées', () => {
    const full = Array.from({ length: MODULAR_SLOTS }, () => S) as RoomSlot[]
    expect(validateCastle(emptyModularCastle(full)).ok).toBe(true)
    expect(validateCastle(emptyModularCastle(ROW_OF_THREE)).ok).toBe(true)
    const pair: RoomSlot[] = [null, null, S, S, ...Array<RoomSlot>(8).fill(null)]
    expect(validateCastle(emptyModularCastle(pair)).ok).toBe(true)
  })
})

describe('validation de la version 5', () => {
  const base = emptyModularCastle(CROSS)

  test('douze cases de salle, vides ou d’un modèle connu', () => {
    expect(codes({ ...base, rooms: base.rooms!.slice(0, 11) })).toEqual(['rooms'])
    expect(codes({ ...base, rooms: [...base.rooms!.slice(0, 11), 'donjon'] })).toEqual(['rooms'])
    expect(codes({ version: MODULAR_CASTLE_VERSION, rows: base.rows })).toEqual(['rooms'])
    expect(codes({ ...base, rooms: emptyRoomCastle().rooms })).toEqual(['rooms']) // quatre cases : c'est la version 4
    expect(codes({ ...emptyRoomCastle(), version: MODULAR_CASTLE_VERSION })).toEqual(['rooms'])
  })

  test('une case vide n’est pas permise en version 4', () => {
    expect(codes({ ...emptyRoomCastle(), rooms: [null, 'square', 'square', 'square'] })).toEqual(['rooms'])
  })

  test('au moins deux salles, d’un seul bloc, pas plus que la limite', () => {
    const one: RoomSlot[] = [S, ...Array<RoomSlot>(11).fill(null)]
    expect(codes({ version: MODULAR_CASTLE_VERSION, rooms: one, rows: base.rows })).toEqual(['rooms'])
    const apart: RoomSlot[] = [S, null, null, S, ...Array<RoomSlot>(8).fill(null)]
    expect(codes({ ...base, rooms: apart })).toEqual(['rooms'])
    expect(codes(base, { width: 15, height: 9, budget: 60, maxRooms: 4 })).toEqual(['rooms'])
    expect(codes(base, { width: 15, height: 9, budget: 60, maxRooms: 5 })).toEqual([])
    expect(validateCastle(base, { width: 15, height: 9, budget: 60, maxRooms: 4 }).errors[0]?.message).toContain('4 salles')
  })

  test('un plan à la mauvaise taille est refusé', () => {
    expect(codes({ ...base, rows: emptyRoomCastle().rows })).toEqual(['size'])
  })

  test('départ fixe dans la première salle, trésor ailleurs que dans celle-ci et pas sur une porte', () => {
    expect(codes(put(base, [[9, 3, '.'], [10, 3, 'S']]))).toContain('layout')
    expect(codes(put(base, [[15, 15, '.'], [12, 3, 'T']]))).toContain('layout') // trésor dans la salle du départ
    expect(codes(put(base, [[15, 15, '.'], [12, 6, 'T']]))).toContain('layout') // sur une porte
    expect(codes(put(base, [[15, 15, '.'], [20, 9, 'T']]))).toEqual([]) // dans le bras droit de la croix
  })

  test('murs de salle, séparations et cases vides ne se modifient pas', () => {
    expect(codes(put(base, [[20, 3, '.']]))).toContain('layout') // intérieur d'une case vide
    expect(codes(put(base, [[16, 3, '.']]))).toContain('layout') // séparation vers une case vide
    expect(codes(put(base, [[16, 10, '.']]))).toContain('layout') // séparation sans porte, entre les salles 5 et 6
  })

  test('contenus : sur le sol d’une salle occupée, ni sur une porte ni dans une case vide', () => {
    for (const tile of ['B', '^', '2']) {
      expect(codes(put(base, [[12, 10, tile]])), tile).toEqual([])
      expect(codes(put(base, [[12, 6, tile]])), `${tile} porte`).toContain('floor')
    }
    expect(codes(put(base, [[20, 3, '^']]))).toContain('layout')
  })

  test('coûts : mur ajouté 1 point, porte fermée 10 points, contenus au budget', () => {
    expect(planCost(put(base, [[12, 10, '#']]))).toBe(WALL_COST)
    expect(planCost(put(base, [[12, 6, '#']]))).toBe(10)
    expect(planCost(put(base, [[12, 10, '^'], [13, 10, '1']]))).toBe(6 + 10)
    expect(codes(put(base, [[12, 6, '#']]))).toEqual(['no-path']) // la croix n'a qu'un chemin : fermer sa porte coupe le château
  })

  test('aucun gardien à moins de 3 cases du départ fixe', () => {
    expect(codes(put(base, [[11, 3, '1']]))).toEqual(['guardian-near-start'])
    expect(codes(put(base, [[14, 3, '1']]))).toEqual([])
  })

  test('les contenus de la version 5 comptent dans le budget', () => {
    const cells: [number, number, string][] = [9, 10, 11, 12, 13, 14, 15].flatMap((x): [number, number, string][] => [[x, 10, '^'], [x, 11, '^']])
    expect(codes(put(base, cells))).toContain('budget')
  })
})

describe('un château modulable se joue', () => {
  test.each(HERO_IDS)('le robot gagne avec %s sur la croix de cinq salles', (hero) => {
    const plan = put(emptyModularCastle(CROSS), [[15, 15, '.'], [20, 9, 'T']])
    const validation = validateCastle(plan)
    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    for (const seed of [1, 2, 3]) {
      const { result } = playBot(validation.room, seed, hero)
      expect(result.status, `${hero} graine ${seed}`).toBe('won')
      expect(result.ticks).toBeLessThan(RAID_MAX_TICKS)
    }
  })
})

describe('passage de la version 5 à la version 6', () => {
  const old = emptyModularCastle([S, S, null, null, S, S, null, null, S, null, null, null])
  old.rows[3] = `${old.rows[3]!.slice(0, 4)}^${old.rows[3]!.slice(5)}`

  test('une rangée de salles vides s’ajoute en bas, rien d’autre ne change', () => {
    const next = upgradeCastlePlan(old)
    expect(old.version).toBe(MODULAR_CASTLE_VERSION)
    expect(next.version).toBe(GRAND_CASTLE_VERSION)
    expect(next.rooms).toEqual([...old.rooms!, null, null, null, null])
    expect(next.rows.slice(0, old.rows.length)).toEqual(old.rows)
    const [before, after] = [validateCastle(old), validateCastle(next)]
    expect(after.ok, JSON.stringify(after.errors)).toBe(true)
    expect(after.cost).toBe(before.cost)
  })

  test('les autres plans sont rendus tels quels', () => {
    const room = emptyRoomCastle()
    const current = emptyModularCastle()
    expect(upgradeCastlePlan(room)).toBe(room)
    expect(upgradeCastlePlan(current)).toBe(current)
    const broken = { version: MODULAR_CASTLE_VERSION, rows: ['#'] }
    expect(upgradeCastlePlan(broken)).toBe(broken)
  })

  test('la version 6 accepte des salles sur la quatrième rangée, pas la version 5', () => {
    const deep = emptyModularCastle(Array.from({ length: MODULAR_SLOTS }, (_, i): RoomSlot => ([0, 4, 8, 12].includes(i) ? S : null)))
    expect(validateCastle(deep).ok).toBe(true)
    expect(validateCastle({ ...deep, version: MODULAR_CASTLE_VERSION }).errors[0]?.code).toBe('rooms')
  })
})
