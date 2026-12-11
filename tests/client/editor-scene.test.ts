import { beforeEach, describe, expect, test } from 'vitest'
import { CASTLE_HEIGHT, CASTLE_WIDTH, GUARDIAN_KINDS, ROOM_CASTLE_HEIGHT, ROOM_CASTLE_WIDTH, emptyCastle, emptyRoomCastle } from '@castle-raid/sim'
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
    scene.sync(withTiles([[5, 4, '1'], [6, 4, '1'], [7, 4, '2'], [8, 4, '3'], [9, 4, '4'], [10, 4, '5']]))
    const counts = Object.fromEntries(GUARDIAN_KINDS.map((k) => [k, scene.guardianMeshes[k].count]))
    expect(counts).toEqual({ soldier: 2, bowman: 1, priest: 1, shield: 1, chief: 1 })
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

  test('les formes et couleurs sont distinctes', () => {
    const scene = new EditorScene(15, 9)
    const colors = new Set(kinds.map((k) => (scene.trapMeshes[k].material as unknown as { color: { getHex(): number } }).color.getHex()))
    expect(colors.size).toBeGreaterThanOrEqual(6)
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

  test('un repère par emplacement libre : neuf par salle carrée, un de moins dès qu’on y pose quelque chose', () => {
    const scene = roomScene()
    const plan = emptyRoomCastle()
    scene.sync(plan.rows, plan.rooms as never)
    expect(scene.slotMarkers.count).toBe(36)
    scene.sync(withCells([[1, 1, '^'], [12, 3, '1']]), plan.rooms as never)
    expect(scene.slotMarkers.count).toBe(34)
  })

  test('les murs ajoutés se distinguent de ceux des salles et des séparations', () => {
    const scene = roomScene()
    const plan = emptyRoomCastle()
    scene.sync(plan.rows, plan.rooms as never)
    const fixed = scene.walls.count
    expect(scene.extraWalls.count).toBe(0)
    scene.sync(withCells([[3, 2, '#'], [4, 2, '#'], [8, 3, '#']]), plan.rooms as never)
    expect(scene.extraWalls.count).toBe(3) // deux sols et une porte fermée
    expect(scene.walls.count).toBe(fixed) // les murs fixes ne changent pas
  })

  test('sans les salles (ancien plan), aucun repère ni mur ajouté', () => {
    const scene = new EditorScene(CASTLE_WIDTH, CASTLE_HEIGHT)
    scene.sync(emptyCastle().rows)
    expect(scene.slotMarkers.count).toBe(0)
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
