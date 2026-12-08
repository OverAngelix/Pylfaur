import { beforeEach, describe, expect, test } from 'vitest'
import { CASTLE_HEIGHT, CASTLE_WIDTH, emptyCastle } from '@castle-raid/sim'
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

describe('EditorScene.sync', () => {
  test('château vide : murs du contour, sol ailleurs, départ et trésor posés', () => {
    scene.sync(emptyCastle().rows)
    expect(scene.walls.count).toBe(borderCells)
    expect(scene.floor.count).toBe(total - borderCells)
    expect(scene.traps.count).toBe(0)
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
    expect(scene.traps.count).toBe(1)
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
    const matrix = new (scene.traps.matrix.constructor as new () => typeof scene.traps.matrix)()
    scene.traps.getMatrixAt(0, matrix)
    expect(matrix.elements[12]).toBeCloseTo(5.5)
    expect(matrix.elements[14]).toBeCloseTo(4.5)
  })

  test('aucun ensemble d’instances n’est écarté par le test de visibilité (sinon un ensemble vide au premier rendu disparaît à jamais)', () => {
    for (const mesh of [scene.walls, scene.floor, scene.traps, scene.barricades]) expect(mesh.frustumCulled).toBe(false)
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
