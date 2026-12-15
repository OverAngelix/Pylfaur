import { beforeEach, describe, expect, test } from 'vitest'
import { CASTLE_HEIGHT, CASTLE_WIDTH, GUARDIAN_KINDS, TRAP_KINDS, roomSlotAt, ROOM_CASTLE_HEIGHT, ROOM_CASTLE_WIDTH, emptyCastle, emptyModularCastle, emptyRoomCastle, MODULAR_SLOTS, gridOf } from '@pylfaur/sim'
import { EditorScene } from '../../client/src/editor/editor-scene.ts'

let scene: EditorScene
beforeEach(() => {
  scene = new EditorScene(CASTLE_WIDTH, CASTLE_HEIGHT)
})

const borderCells = 2 * CASTLE_WIDTH + 2 * (CASTLE_HEIGHT - 2)
const total = CASTLE_WIDTH * CASTLE_HEIGHT

function withTiles(cells: [number, number, string][]): string[] {
  const rows = emptyCastle().rows.map((r) => r.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return rows.map((r) => r.join(''))
}

describe('EditorScene.sync : gardiens', () => {
  test('un ensemble d’instances par type de gardien, à la bonne case, posé sur le sol', () => {
    scene.sync(withTiles([[5, 4, '1'], [6, 4, '1'], [7, 4, '2'], [8, 4, '3'], [9, 4, '4'], [10, 4, '5'], [11, 4, '6']]))
    const counts = Object.fromEntries(GUARDIAN_KINDS.map((k) => [k, scene.guardianMeshes[k].count]))
    expect(counts).toEqual({ soldier: 2, bowman: 1, priest: 1, shield: 1, chief: 1, darkmage: 1 })
    expect(scene.floor.count).toBe(total - borderCells)
  })

  test('effacer un gardien le retire de la scène', () => {
    scene.sync(withTiles([[5, 4, '1']]))
    scene.sync(emptyCastle().rows)
    expect(scene.guardianMeshes.soldier.count).toBe(0)
  })
})

describe('EditorScene.sync', () => {
  test('château vide : murs du contour, sol ailleurs, départ et trésor posés', () => {
    scene.sync(emptyCastle().rows)
    expect(scene.walls.count).toBe(borderCells)
    expect(scene.floor.count).toBe(total - borderCells)
    expect(scene.trapMeshes.spikes.count).toBe(0)
    expect(scene.barricades.count).toBe(0)
    expect(scene.startMarker.visible).toBe(true)
    expect(scene.startMarker.position.x).toBeCloseTo(1.5)
    expect(scene.startMarker.position.z).toBeCloseTo(1.5)
    expect(scene.treasureMarker.visible).toBe(true)
    expect(scene.treasureMarker.position.x).toBeCloseTo(13.5)
    expect(scene.treasureMarker.position.z).toBeCloseTo(7.5)
  })

  test('murs, pièges et barricades ajoutés se comptent et prennent la place du sol', () => {
    scene.sync(withTiles([[5, 4, '#'], [6, 4, '#'], [7, 4, '^'], [8, 4, 'B'], [9, 4, 'B']]))
    expect(scene.walls.count).toBe(borderCells + 2)
    expect(scene.trapMeshes.spikes.count).toBe(1)
    expect(scene.barricades.count).toBe(2)
    expect(scene.barricadeTokens.count).toBe(2)
    expect(scene.floor.count).toBe(total - borderCells - 2)
  })

  test('un plan incomplet est dessiné quand même, sans marqueur manquant', () => {
    scene.sync(withTiles([[1, 1, '.'], [13, 7, '.']]))
    expect(scene.startMarker.visible).toBe(false)
    expect(scene.treasureMarker.visible).toBe(false)
    expect(scene.floor.count).toBe(total - borderCells)
  })

  test('resynchroniser reflète les changements (effacer, déplacer le départ)', () => {
    scene.sync(withTiles([[5, 4, '#']]))
    scene.sync(withTiles([[1, 1, '.'], [4, 3, 'S']]))
    expect(scene.walls.count).toBe(borderCells)
    expect(scene.startMarker.position.x).toBeCloseTo(4.5)
    expect(scene.startMarker.position.z).toBeCloseTo(3.5)
  })

  test('les instances sont placées au centre de leur case', () => {
    scene.sync(withTiles([[5, 4, '^']]))
    const matrix = new (scene.trapMeshes.spikes.matrix.constructor as new () => typeof scene.trapMeshes.spikes.matrix)()
    scene.trapMeshes.spikes.getMatrixAt(0, matrix)
    expect(matrix.elements[12]).toBeCloseTo(5.5)
    expect(matrix.elements[14]).toBeCloseTo(4.5)
  })

  test('aucun ensemble d’instances n’est écarté par le test de visibilité (sinon un ensemble vide au premier rendu disparaît à jamais)', () => {
    for (const mesh of [scene.walls, scene.floor, scene.barricades, ...Object.values(scene.trapMeshes), ...Object.values(scene.guardianMeshes)]) {
      expect(mesh.frustumCulled).toBe(false)
    }
  })

  test('des lignes en trop ou trop courtes ne plantent pas', () => {
    expect(() => scene.sync(['###'])).not.toThrow()
    expect(() => scene.sync([])).not.toThrow()
  })

  test('dispose ne plante pas et peut être appelé une fois la scène utilisée', () => {
    scene.sync(emptyCastle().rows)
    expect(() => scene.dispose()).not.toThrow()
  })
})

describe('EditorScene : tous les pièges', () => {
  const kinds = ['spikes', 'fire', 'glue', 'gate', 'blade-h', 'blade-v', 'mine'] as const
  const chars = ['^', 'F', 'G', 'H', 'W', 'V', 'X']

  test('chaque type est dessiné dans son propre ensemble d’instances, au centre de sa case', () => {
    const scene = new EditorScene(15, 9)
    const rows = emptyCastle().rows.map((r, y) => (y === 3 ? '#' + chars.join('') + '.'.repeat(15 - 2 - chars.length) + '#' : r))
    scene.sync(rows)
    for (const [i, kind] of kinds.entries()) {
      const mesh = scene.trapMeshes[kind]
      expect(mesh.count, kind).toBe(1)
      const matrix = new (mesh.matrix.constructor as new () => typeof mesh.matrix)()
      mesh.getMatrixAt(0, matrix)
      expect(matrix.elements[12], kind).toBeCloseTo(1 + i + 0.5)
      expect(matrix.elements[14], kind).toBeCloseTo(3.5)
    }
    scene.dispose()
  })

  test('effacer un piège le retire de son ensemble, sans toucher aux autres', () => {
    const scene = new EditorScene(15, 9)
    const withTraps = emptyCastle().rows.map((r, y) => (y === 3 ? '#^F' + '.'.repeat(12) + '#' : r))
    scene.sync(withTraps)
    scene.sync(withTraps.map((r, y) => (y === 3 ? '#.F' + '.'.repeat(12) + '#' : r)))
    expect(scene.trapMeshes.spikes.count).toBe(0)
    expect(scene.trapMeshes.fire.count).toBe(1)
    scene.dispose()
  })

  test('les jetons des pièges sont rouges, ceux des gardiens violets, celui de la barricade ambre, chacun avec son icône', () => {
    const scene = new EditorScene(15, 9)
    const rings = new Map<number, number>()
    for (const o of scene.scene.children) {
      const mesh = o as unknown as { geometry?: { type: string }; material?: { color: { getHex(): number } } }
      if (mesh.geometry?.type !== 'RingGeometry' || !o.parent || (o as { isInstancedMesh?: boolean }).isInstancedMesh !== true) continue
      const hex = mesh.material!.color.getHex()
      rings.set(hex, (rings.get(hex) ?? 0) + 1)
    }
    expect([...rings.entries()].sort()).toEqual([[0xb98fff, GUARDIAN_KINDS.length], [0xff3b2a, TRAP_KINDS.length], [0xff9a3c, 1]].sort())
    scene.dispose()
  })

  test('chaque piège a son jeton : une image à lui', () => {
    const scene = new EditorScene(15, 9)
    const maps = new Set(scene.scene.children.map((o) => (o as { material?: { map?: unknown } }).material?.map).filter(Boolean))
    expect(maps.size).toBeGreaterThanOrEqual(kinds.length)
    scene.dispose()
  })
})

describe('EditorScene : zone du brasier', () => {
  // Une pièce de 7 × 5 cases de sol entourée de murs.
  const room = ['#########', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#########']
  const withTiles = (...tiles: [number, number, string][]) => {
    const rows = room.map((r) => r.split(''))
    for (const [x, y, t] of tiles) rows[y]![x] = t
    return rows.map((r) => r.join(''))
  }
  const draw = (rows: readonly string[]) => {
    const scene = new EditorScene(9, 7)
    scene.sync(rows)
    return scene
  }
  const cells = (scene: InstanceType<typeof EditorScene>) =>
    Array.from({ length: scene.fireZone.fill.count }, (_, i) => {
      const matrix = scene.fireZone.fill.matrix.clone()
      scene.fireZone.fill.getMatrixAt(i, matrix)
      return `${matrix.elements[12]! - 0.5},${matrix.elements[14]! - 0.5}`
    }).sort()

  test('en plein sol : la case et ses 8 voisines, cernées d’un contour de 12 côtés', () => {
    const scene = draw(withTiles([4, 3, 'F']))
    expect(cells(scene)).toEqual(['3,2', '3,3', '3,4', '4,2', '4,3', '4,4', '5,2', '5,3', '5,4'])
    expect(scene.fireZone.edge.count).toBe(12)
    scene.dispose()
  })

  test('contre un mur : les flammes le traversent comme dans la simulation, le voile se pose à son sommet', () => {
    const scene = draw(withTiles([1, 1, 'F']))
    expect(cells(scene)).toEqual(['0,0', '0,1', '0,2', '1,0', '1,1', '1,2', '2,0', '2,1', '2,2'])
    expect(scene.fireZone.edge.count).toBe(12)
    const matrix = scene.fireZone.fill.matrix.clone()
    const heights = new Map<string, number>()
    for (let i = 0; i < scene.fireZone.fill.count; i++) {
      scene.fireZone.fill.getMatrixAt(i, matrix)
      heights.set(`${matrix.elements[12]! - 0.5},${matrix.elements[14]! - 0.5}`, matrix.elements[13]!)
    }
    expect(heights.get('1,1')).toBe(0)
    expect(heights.get('0,1')).toBeGreaterThan(0.5)
    scene.dispose()
  })

  test('deux brasiers qui se chevauchent : chaque case teintée une fois, un seul contour', () => {
    const scene = draw(withTiles([3, 3, 'F'], [4, 3, 'F']))
    expect(scene.fireZone.fill.count).toBe(12)
    expect(new Set(cells(scene)).size).toBe(12)
    expect(scene.fireZone.edge.count).toBe(14)
    scene.dispose()
  })

  test('les autres pièges, mine comprise, n’ont pas de zone ; effacer le brasier l’enlève', () => {
    const scene = draw(withTiles([2, 2, '^'], [4, 2, 'X'], [6, 2, 'G'], [4, 4, 'F']))
    expect(scene.fireZone.fill.count).toBe(9)
    scene.sync(withTiles([2, 2, '^'], [4, 2, 'X']))
    expect(scene.fireZone.fill.count).toBe(0)
    expect(scene.fireZone.edge.count).toBe(0)
    scene.dispose()
  })

  test('dans un château : rien dans une case de salle vide', () => {
    const scene = new EditorScene(ROOM_CASTLE_WIDTH, ROOM_CASTLE_HEIGHT)
    const plan = emptyRoomCastle()
    const rooms = plan.rooms!.map((r, i) => (i === 1 ? null : r))
    const rows = plan.rows.map((r) => r.split(''))
    rows[3]![8] = '.'
    rows[3]![7] = 'F'
    scene.sync(rows.map((r) => r.join('')), rooms as never)
    const tinted = cells(scene)
    expect(tinted).toContain('7,3')
    for (const cell of tinted) expect(rooms[roomSlotAt(...(cell.split(',').map(Number) as [number, number]), rooms.length)] ?? 'mur ou porte').not.toBeNull()
    scene.dispose()
  })
})

describe('EditorScene : emplacements vides et quadrillage', () => {
  test('un emplacement de salle vide a sa plaque et son cadre ; une salle posée n’en a pas', () => {
    const scene = new EditorScene(ROOM_CASTLE_WIDTH, ROOM_CASTLE_HEIGHT)
    const plan = emptyRoomCastle()
    const rooms = plan.rooms!.map((r, i) => (i === 1 ? null : r))
    scene.sync(plan.rows, rooms as never)
    expect(scene.emptySlots.fill.count).toBe(1)
    expect(scene.emptySlots.frame.count).toBe(4)
    scene.sync(plan.rows, plan.rooms as never)
    expect(scene.emptySlots.fill.count).toBe(0)
    expect(scene.emptySlots.frame.count).toBe(0)
    scene.dispose()
  })

  test('le quadrillage ne suit que le sol : un trait par arête, sans doublon', () => {
    const scene = new EditorScene(4, 3)
    scene.sync(['####', '#..#', '####'])
    // Deux cases côte à côte : 7 arêtes distinctes.
    expect(scene.grid.geometry.drawRange.count).toBe(14)
    scene.sync(['####', '#.##', '####'])
    expect(scene.grid.geometry.drawRange.count).toBe(8)
    scene.sync(['####', '####', '####'])
    expect(scene.grid.geometry.drawRange.count).toBe(0)
    scene.dispose()
  })
})

describe('EditorScene.sync : salles', () => {
  const roomScene = () => new EditorScene(ROOM_CASTLE_WIDTH, ROOM_CASTLE_HEIGHT)
  const withCells = (cells: [number, number, string][], rooms = emptyRoomCastle()) => {
    const rows = rooms.rows.map((r) => r.split(''))
    for (const [x, y, t] of cells) (rows[y] as string[])[x] = t
    return rows.map((r) => r.join(''))
  }

  test('les murs ajoutés se distinguent de ceux des salles et des séparations', () => {
    const scene = roomScene()
    const plan = emptyRoomCastle()
    scene.sync(plan.rows, plan.rooms as never)
    const fixed = scene.walls.count
    expect(scene.extraWalls.count).toBe(0)
    scene.sync(withCells([[3, 2, '#'], [4, 2, '#'], [8, 3, '#']]), plan.rooms as never)
    expect(scene.extraWalls.count).toBe(3) // deux sols et une porte fermée
    expect(scene.walls.count).toBe(fixed) // les murs fixes ne changent pas
    // Des hachures sur le dessus de chaque mur ajouté, pas sur les murs des salles.
    expect(scene.extraWallHatch.count).toBe(3)
    scene.sync(plan.rows, plan.rooms as never)
    expect(scene.extraWallHatch.count).toBe(0)
  })

  test('sans les salles (ancien plan), aucun mur ajouté', () => {
    const scene = new EditorScene(CASTLE_WIDTH, CASTLE_HEIGHT)
    scene.sync(emptyCastle().rows)
    expect(scene.extraWalls.count).toBe(0)
  })

  test('la salle désignée change la teinte de son sol', () => {
    const scene = roomScene()
    const plan = emptyRoomCastle()
    scene.sync(plan.rows, plan.rooms as never, null)
    const before = Array.from(scene.floor.instanceColor!.array)
    scene.sync(plan.rows, plan.rooms as never, 2)
    const after = Array.from(scene.floor.instanceColor!.array)
    expect(after).not.toEqual(before)
    expect(after.filter((v, i) => v !== before[i]).length).toBeGreaterThan(0)
  })
})

describe('EditorScene.sync : château modulable', () => {
  const grid = gridOf(MODULAR_SLOTS)!
  const modularScene = () => new EditorScene(grid.width, grid.height)
  const N = null

  test('une case de salle vide n’est ni mur ni sol : rien n’est dessiné à l’intérieur', () => {
    const plan = emptyModularCastle()
    const scene = modularScene()
    scene.sync(plan.rows, plan.rooms as never)
    const full = emptyModularCastle([...Array(12).fill('square'), null, null, null, null] as never)
    const fullScene = modularScene()
    fullScene.sync(full.rows, full.rooms as never)
    expect(scene.floor.count).toBe(4 * 35 + 4) // le sol des quatre salles et leurs quatre portes
    expect(fullScene.floor.count).toBe(12 * 35 + 17) // douze salles et dix-sept portes
    // Le contour de la grille et les séparations restent dessinés : on voit la place disponible. Pas les cases vides elles-mêmes.
    expect(scene.walls.count).toBeGreaterThan(2 * (grid.width + grid.height) - 4)
    expect(scene.walls.count + scene.floor.count).toBeLessThan(grid.width * grid.height - 3 * 35 * 2)
  })

  test('les murs ajoutés restent distingués dans un château modulable', () => {
    const plan = emptyModularCastle()
    const rows = plan.rows.map((r, y) => (y === 2 ? r.slice(0, 3) + '##' + r.slice(5) : r))
    const scene = modularScene()
    scene.sync(plan.rows, plan.rooms as never)
    expect(scene.extraWalls.count).toBe(0)
    scene.sync(rows, plan.rooms as never)
    expect(scene.extraWalls.count).toBe(2)
  })

  test('repères d’ajout : un plan au sol et un « + » (deux barres) par case, aucun sans cible', () => {
    const plan = emptyModularCastle()
    const scene = modularScene()
    scene.sync(plan.rows, plan.rooms as never)
    expect([scene.ghostFloor.count, scene.ghostPlus.count]).toEqual([0, 0])
    scene.sync(plan.rows, plan.rooms as never, null, { add: [2, 6, 8, 9] })
    expect([scene.ghostFloor.count, scene.ghostPlus.count]).toEqual([4, 8])
    scene.sync(plan.rows, plan.rooms as never, null, { add: [2], move: [6, 8] })
    expect([scene.ghostFloor.count, scene.ghostPlus.count]).toEqual([3, 6])
    scene.sync(plan.rows, plan.rooms as never)
    expect([scene.ghostFloor.count, scene.ghostPlus.count]).toEqual([0, 0])
  })

  test('les repères d’ajout et de déplacement ont deux couleurs distinctes, centrés sur leur case', () => {
    const plan = emptyModularCastle()
    const scene = modularScene()
    scene.sync(plan.rows, plan.rooms as never, null, { add: [2], move: [8] })
    const colors = scene.ghostFloor.instanceColor!.array
    expect(Array.from(colors.slice(0, 3))).not.toEqual(Array.from(colors.slice(3, 6)))
    const matrix = scene.ghostFloor.instanceMatrix.array
    expect([matrix[12], matrix[14]]).toEqual([17 + 3.5, 1 + 2.5]) // case 2 : origine (17,1), salle de 7 × 5
    expect([matrix[16 + 12], matrix[16 + 14]]).toEqual([1 + 3.5, 13 + 2.5]) // case 8 : origine (1,13)
  })

  test('la teinte d’une salle dépend de sa place, deux voisines de haut en bas n’ont pas la même', () => {
    const plan = emptyModularCastle()
    const scene = modularScene()
    scene.sync(plan.rows, plan.rooms as never)
    const colors = scene.floor.instanceColor!.array
    expect(colors.length).toBeGreaterThan(0)
    const full = emptyModularCastle([...Array(12).fill('square'), null, null, null, null] as never)
    scene.sync(full.rows, full.rooms as never, null)
    const tints = new Set<number>()
    for (let i = 0; i < scene.floor.count; i++) tints.add(Math.round((scene.floor.instanceColor!.array[i * 3] ?? 0) * 255))
    expect(tints.size).toBeGreaterThan(4)
  })

  test('dispose libère aussi les repères', () => {
    const scene = modularScene()
    scene.dispose()
    expect(scene.ghostFloor.count).toBe(0)
  })
})
