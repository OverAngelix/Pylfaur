import { describe, expect, test } from 'vitest'
import {
  CASTLE_BUDGET, ROOM_CASTLE_VERSION, DEFAULT_TREASURE_CELL, DOOR_CLOSE_COST, FREE_CASTLE_VERSION, HERO_IDS, ROOM_CASTLE_HEIGHT, ROOM_CASTLE_WIDTH, ROOM_H,
  ROOM_SLOTS, ROOM_TEMPLATES, ROOM_TEMPLATE_IDS, ROOM_W, START_CELL, WALL_COST, castleCost, emptyCastle, emptyRoomCastle, emptyRoomRows,
  freeCellsPerRoom, isRoomTemplateId, planCost, playBot, roomFloorCells, roomLayout, runRaid, slotOrigin, validateCastle,
} from '@castle-raid/sim'
import type { CastlePlan, RoomTemplateId } from '@castle-raid/sim'

// Pose des caractères dans un plan de la version 4 (coordonnées du château).
function put(plan: CastlePlan, cells: [number, number, string][]): CastlePlan {
  const rows = plan.rows.map((r) => r.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return { ...plan, rows: rows.map((r) => r.join('')) }
}

const codes = (plan: unknown) => validateCastle(plan).errors.map((e) => e.code)

describe('modèles de salle', () => {
  test('huit modèles, chacun de 7 × 5 cases, aux identifiants et noms distincts', () => {
    expect(ROOM_TEMPLATE_IDS).toHaveLength(8)
    expect(new Set(ROOM_TEMPLATE_IDS.map((id) => ROOM_TEMPLATES[id].label)).size).toBe(8)
    for (const id of ROOM_TEMPLATE_IDS) {
      const t = ROOM_TEMPLATES[id]
      expect(t.id).toBe(id)
      expect(t.rows).toHaveLength(ROOM_H)
      for (const row of t.rows) expect(row).toMatch(new RegExp(`^[#.o]{${ROOM_W}}$`))
    }
    expect(isRoomTemplateId('arena')).toBe(true)
    expect(isRoomTemplateId('donjon')).toBe(false)
  })

  test.each(ROOM_TEMPLATE_IDS)('%s : le milieu des quatre côtés est un sol, tous reliés, sans repère d’emplacement', (id) => {
    const rows = ROOM_TEMPLATES[id].rows
    const mids: [number, number][] = [[3, 0], [3, ROOM_H - 1], [0, 2], [ROOM_W - 1, 2]]
    for (const [x, y] of mids) expect(rows[y]![x], `${x},${y}`).not.toBe('#')
    const seen = new Set<string>(['3,0'])
    const queue: [number, number][] = [[3, 0]]
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i]!
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= ROOM_W || ny >= ROOM_H || rows[ny]![nx] === '#' || seen.has(`${nx},${ny}`)) continue
        seen.add(`${nx},${ny}`)
        queue.push([nx, ny])
      }
    }
    for (const [x, y] of mids) expect(seen.has(`${x},${y}`), `${id} ${x},${y}`).toBe(true)
    expect(rows.join('')).toMatch(/^[#.]+$/)
    expect(roomFloorCells(id)).toBeGreaterThanOrEqual(20)
  })
})

describe('disposition du château', () => {
  const layout = roomLayout(['square', 'square', 'square', 'square'])

  test('17 × 13 cases : contour, séparations, quatre portes au milieu de chaque mur commun', () => {
    expect([ROOM_CASTLE_WIDTH, ROOM_CASTLE_HEIGHT, ROOM_SLOTS]).toEqual([17, 13, 4])
    expect(layout).toHaveLength(13)
    expect(layout.every((l) => l.length === 17)).toBe(true)
    const doors = layout.flatMap((line, y) => line.flatMap((c, x) => (c.kind === 'door' ? [`${x},${y}`] : [])))
    expect(doors).toEqual(['8,3', '4,6', '12,6', '8,9'])
    expect(layout[6]![8]!.kind).toBe('wall') // le croisement des deux séparations reste un mur
    expect(layout[0]!.every((c) => c.kind === 'border')).toBe(true)
  })

  test('chaque salle occupe son carré : origines et numéro de salle', () => {
    expect([0, 1, 2, 3].map((slot) => slotOrigin(slot))).toEqual([{ x: 1, y: 1 }, { x: 9, y: 1 }, { x: 1, y: 7 }, { x: 9, y: 7 }])
    expect(layout[3]![1]!.slot).toBe(0)
    expect(layout[3]![15]!.slot).toBe(1)
    expect(layout[9]![15]!.slot).toBe(3)
    expect(layout[8]![8]!.slot).toBe(-1)
  })

  test('le départ et le trésor par défaut sont des sols de leur salle', () => {
    expect(layout[START_CELL.y]![START_CELL.x]).toEqual({ kind: 'floor', slot: 0 })
    expect(layout[DEFAULT_TREASURE_CELL.y]![DEFAULT_TREASURE_CELL.x]).toEqual({ kind: 'floor', slot: 3 })
  })

  test('les cases de sol viennent du modèle de chaque salle', () => {
    const ids = ['pillars', 'cross', 'alcoves', 'arena'] as const
    const mixed = roomLayout(ids)
    const count = (slot: number) => mixed.flat().filter((c) => c.slot === slot && c.kind === 'floor').length
    expect([0, 1, 2, 3].map(count)).toEqual(ids.map((id) => roomFloorCells(id)))
    expect(new Set(ids.map((id) => roomFloorCells(id))).size).toBeGreaterThan(1) // les modèles diffèrent
    expect(mixed[2]![2]!.kind).toBe('wall') // un pilier de la première salle
  })
})

describe('château neuf de la version 4', () => {
  test('valide, gratuit, départ et trésor à leur place', () => {
    const plan = emptyRoomCastle()
    expect(plan.version).toBe(ROOM_CASTLE_VERSION)
    expect(plan.rooms).toEqual(['square', 'square', 'square', 'square'])
    expect(plan.rows[START_CELL.y]![START_CELL.x]).toBe('S')
    expect(plan.rows[DEFAULT_TREASURE_CELL.y]![DEFAULT_TREASURE_CELL.x]).toBe('T')
    const v = validateCastle(plan)
    expect(v.ok).toBe(true)
    expect(v.cost).toBe(0)
    expect(planCost(plan)).toBe(0)
  })

  test.each(ROOM_TEMPLATE_IDS)('quatre salles « %s » : valide, et le robot gagne avec chaque héros', (id) => {
    const plan = emptyRoomCastle([id, id, id, id])
    const v = validateCastle(plan)
    expect(v.ok, JSON.stringify(v.errors)).toBe(true)
    if (!v.ok) return
    for (const hero of HERO_IDS) {
      const { replay, result } = playBot(v.room, 5, hero)
      expect(result.status, `${id} ${hero}`).toBe('won')
      expect(runRaid(v.room, replay)).toEqual(result)
    }
  })

  test('des modèles différents dans les quatre salles', () => {
    const plan = emptyRoomCastle(['pillars', 'chicane', 'nave', 'alcoves'])
    expect(plan.rows).toEqual(emptyRoomRows(['pillars', 'chicane', 'nave', 'alcoves']))
    expect(validateCastle(plan).ok).toBe(true)
  })
})

describe('validation des salles', () => {
  const base = emptyRoomCastle()
  // Salle carrée, première salle : tout sol reçoit un contenu ; (8,3) est une porte.
  const floorCell = { x: 3, y: 2 }

  test('le modèle de chaque salle doit exister : quatre salles, des identifiants connus', () => {
    expect(codes({ ...base, rooms: ['square', 'square', 'square'] })).toEqual(['rooms'])
    expect(codes({ ...base, rooms: ['square', 'square', 'square', 'donjon'] })).toEqual(['rooms'])
    expect(codes({ version: ROOM_CASTLE_VERSION, rows: base.rows })).toEqual(['rooms'])
    expect(codes({ ...base, rooms: 'square' })).toEqual(['rooms'])
  })

  test('un plan à la mauvaise taille est refusé', () => {
    expect(codes({ ...base, rows: emptyCastle().rows })).toEqual(['size'])
  })

  test('pièges, gardiens et barricades se posent sur n’importe quel sol, pas sur une porte', () => {
    for (const tile of ['B', '^', 'F', 'X', '2', '5']) {
      for (const cell of [{ x: 1, y: 1 }, floorCell, { x: 12, y: 8 }]) {
        expect(validateCastle(put(base, [[cell.x, cell.y, tile]])).errors.map((e) => e.code), `${tile} ${cell.x},${cell.y}`).not.toContain('floor')
      }
    }
    expect(codes(put(base, [[8, 3, 'B']]))).toContain('floor') // sur une porte
    expect(codes(put(base, [[8, 5, '^']]))).toContain('layout') // un mur de séparation ne se remplace pas
  })

  test('cases libres par salle : le sol vide, sans contenu, mur ajouté, départ ni trésor', () => {
    const free = (rows: readonly string[]) => freeCellsPerRoom(base.rooms as never, rows)
    expect(free(base.rows)).toEqual([34, 35, 35, 34]) // départ dans la première, trésor dans la dernière
    expect(free(put(base, [[3, 2, '^'], [4, 2, '#'], [12, 3, '1']]).rows)).toEqual([32, 34, 35, 34])
  })

  test('les murs du modèle, le contour et les séparations ne se modifient pas', () => {
    expect(codes(put(base, [[0, 5, '.']]))).toContain('border')
    expect(codes(put(base, [[8, 5, '.']]))).toContain('layout')
    expect(codes(put(emptyRoomCastle(['pillars', 'square', 'square', 'square']), [[2, 2, '.']]))).toContain('layout') // un pilier
  })

  test('le départ ne se déplace pas ; un deuxième départ est refusé', () => {
    expect(codes(put(base, [[START_CELL.x, START_CELL.y, '.'], [2, 2, 'S']]))).toContain('layout')
    expect(codes(put(base, [[3, 3, 'S']]))).toContain('start')
  })

  test('le trésor se pose dans l’une des trois dernières salles, ni dans la première ni sur une porte', () => {
    expect(validateCastle(put(base, [[15, 9, '.'], [11, 3, 'T']])).ok).toBe(true) // salle 1
    expect(validateCastle(put(base, [[15, 9, '.'], [3, 9, 'T']])).ok).toBe(true) // salle 2
    expect(codes(put(base, [[15, 9, '.'], [3, 3, 'T']]))).toContain('layout') // salle 0
    expect(codes(put(base, [[15, 9, '.'], [8, 3, 'T']]))).toContain('layout') // porte
    expect(codes(put(base, [[3, 9, 'T']]))).toContain('treasure') // deux trésors
  })
})

describe('coût des murs et des portes', () => {
  const base = emptyRoomCastle()

  test('un mur ajouté sur un sol vaut 3 points', () => {
    const plan = put(base, [[3, 2, '#'], [4, 2, '#']])
    expect(planCost(plan)).toBe(2 * WALL_COST)
    expect(validateCastle(plan).cost).toBe(6)
  })

  test('un mur sur un sol vaut 3 points, comme ailleurs dans la salle', () => {
    expect(planCost(put(base, [[1, 1, '#']]))).toBe(WALL_COST)
  })

  test('fermer une porte vaut 10 points', () => {
    expect(planCost(put(base, [[8, 3, '#']]))).toBe(DOOR_CLOSE_COST)
    expect(validateCastle(put(base, [[8, 3, '#']])).ok).toBe(true) // il reste d'autres chemins
  })

  test('les contenus gardent leur prix, ajoutés aux murs', () => {
    const plan = put(base, [[3, 2, '#'], [1, 1, '^'], [9, 3, '1']])
    expect(planCost(plan)).toBe(WALL_COST + 10 + 15)
    expect(castleCost(plan.rows)).toBe(25) // castleCost ne compte que les contenus
  })

  test('le budget de 60 s’applique aux murs : vingt murs passent, le vingt et unième dépasse', () => {
    const cells: [number, number, string][] = []
    for (const y of [1, 11]) for (let x = 1; x <= 15; x++) if (x !== 8) cells.push([x, y, '#'])
    const row = (y: number) => cells.filter((c) => c[1] === y)
    const walls = [...row(1).filter((c) => c[0] >= 9), ...row(11)] // coins sans effet sur le chemin : rangées du haut de la salle 1 et du bas des salles 2 et 3
    const plan = put(base, walls.slice(0, 20))
    expect(planCost(plan)).toBe(60)
    expect(codes(plan)).not.toContain('budget')
    expect(codes(put(base, walls.slice(0, 21)))).toContain('budget')
    expect(CASTLE_BUDGET).toBe(60)
  })

  test('fermer assez de portes coupe le chemin : refusé', () => {
    const plan = put(base, [[8, 3, '#'], [4, 6, '#']]) // la salle de départ n'a plus de sortie
    expect(planCost(plan)).toBe(20)
    expect(codes(plan)).toEqual(['no-path'])
  })

  test('un plan de version 4 sans rooms valides garde un coût lisible (contenus seulement)', () => {
    expect(planCost({ version: ROOM_CASTLE_VERSION, rows: put(base, [[1, 1, '^']]).rows })).toBe(10)
  })
})

describe('gardiens et départ en version 4', () => {
  test('aucun gardien à moins de 3 cases du départ fixe', () => {
    const near = put(emptyRoomCastle(), [[1, 1, '1']]) // à 2 cases du départ
    expect(codes(near)).toEqual(['guardian-near-start'])
    expect(validateCastle(put(emptyRoomCastle(), [[9, 1, '1']])).ok).toBe(true) // salle voisine, loin du départ
  })
})

describe('anciens châteaux', () => {
  test('les versions 1 à 3 (grilles libres de 15 × 9) restent valides et jouables', () => {
    for (const version of [1, 2, FREE_CASTLE_VERSION]) {
      const v = validateCastle({ version, rows: emptyCastle().rows })
      expect(v.ok, String(version)).toBe(true)
      if (v.ok) expect(playBot(v.room, 1).result.status).toBe('won')
    }
  })

  test('un plan libre peut avoir un champ rooms : il est ignoré', () => {
    expect(validateCastle({ ...emptyCastle(), rooms: ['x'] }).ok).toBe(true)
  })
})
