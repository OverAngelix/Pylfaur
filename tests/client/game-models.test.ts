// Le rendu avec les modèles, construit à partir des vrais fichiers GLB (sans navigateur ni WebGL).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Vector3 } from 'three'
import { beforeAll, describe, expect, test, vi } from 'vitest'
import { TRAP_KINDS, createRaid, demoRoom, emptyCastle, parseRoom } from '@pylfaur/sim'
import type { HeroId, Room } from '@pylfaur/sim'
import { EditorScene } from '../../client/src/editor/editor-scene.ts'
import { RaidEffects } from '../../client/src/scene/effects.ts'
import { GAME_MOOD, GAME_OBJECTS, loadModelSet, preloadModels, modelSet, modelsReady } from '../../client/src/scene/game-models.ts'
import type { ModelSet } from '../../client/src/scene/game-models.ts'
import { CHEST_OPEN_MS } from '../../client/src/scene/room-models.ts'
import { buildRoomScene, disposeRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'
import type { SceneRefs } from '../../client/src/scene/room-scene.ts'

const fromDisk = async (url: string): Promise<ArrayBuffer> => {
  const bytes = readFileSync(join(__dirname, '../../client/public', url))
  // Recopié dans un ArrayBuffer du faux navigateur : celui de Node n'y est pas reconnu comme tel.
  const data = new ArrayBuffer(bytes.length)
  new Uint8Array(data).set(bytes)
  return data
}

let models: ModelSet
beforeAll(async () => {
  models = await loadModelSet(fromDisk)
})

function raid(rows: string[] | Room, hero: HeroId = 'sword') {
  const room = Array.isArray(rows) ? parseRoom(rows) : rows
  const state = createRaid(room, 1, hero)
  for (const t of state.traps) t.phase = 0
  const refs = buildRoomScene(room, hero, models)
  const update = (tick = state.tick) => {
    state.tick = tick
    updateRoomScene(refs, state, state.hero, 1)
  }
  return { room, state, refs, update }
}

const part = (refs: SceneRefs, index: number, name: string) => refs.models!.traps[index]!.model.getObjectByName(name)!
const sec = (s: number) => s * 30

describe('chargement des modèles', () => {
  test('chaque objet du jeu a son modèle, avec des matériaux légers partagés', () => {
    expect(Object.keys(models).sort()).toEqual([...GAME_OBJECTS].sort())
    const materials = new Set<unknown>()
    for (const { root } of Object.values(models)) {
      root.traverse((o) => {
        if (!(o instanceof Mesh)) return
        materials.add(o.material)
        expect(o.material instanceof MeshLambertMaterial || o.material instanceof MeshBasicMaterial).toBe(true)
      })
    }
    // Un par sorte de matière et par couleur de lueur, pas un par maillage.
    expect(materials.size).toBeLessThan(25)
  })

  test('un modèle manquant n’empêche pas de jouer : on attend la fin du chargement, sans modèles', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(modelsReady()).resolves.toBeUndefined()
    await preloadModels(() => Promise.reject(new Error('hors ligne')))
    await expect(modelsReady()).resolves.toBeUndefined()
    expect(modelSet()).toBeNull()
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })
})

describe('raid avec les modèles', () => {
  test('sans modèles, les formes simples ; avec, la lumière et le fond du style', () => {
    expect(buildRoomScene(demoRoom()).models).toBeNull()
    const { refs } = raid(demoRoom())
    expect(refs.models).not.toBeNull()
    expect((refs.scene.background as unknown as { getHex(): number }).getHex()).toBe(GAME_MOOD.background)
    expect(refs.traps).toHaveLength(0)
  })

  test('un mur par case qui borde un sol, un sol par case sauf l’entrée', () => {
    const { refs, room } = raid(['#######', '###...#', '###S.T#', '#######'])
    const floorCells = room.walls.filter((w) => !w).length
    expect(refs.floor.count).toBe(floorCells - 1)
    // Les deux colonnes de gauche ne touchent aucun sol : blocs simples, pas des murs détaillés.
    expect(refs.walls.count).toBe(room.walls.filter(Boolean).length - 8)
    expect(refs.treasure.position.x).toBeCloseTo(5.5)
    expect(refs.treasure.position.z).toBeCloseTo(2.5)
  })

  test('la barricade : entière, puis abîmée, puis disparue', () => {
    const { state, refs, update } = raid(demoRoom())
    const group = refs.barricades[0]!
    const shown = () => [group.visible, ...group.children.map((c) => c.visible)]
    update()
    expect(shown()).toEqual([true, true, false])
    state.barricades[0]!.hp = 1
    update()
    expect(shown()).toEqual([true, false, true])
    state.barricades[0]!.hp = 0
    update()
    expect(group.visible).toBe(false)
  })

  test('pointes : sorties tant qu’elles blessent, rentrées au repos, à peine visibles pendant l’alerte', () => {
    const { refs, update } = raid(['#########', '#S.^...T#', '#########'])
    const height = (tick: number) => {
      update(tick)
      return part(refs, 0, 'points').scale.y
    }
    expect(height(0)).toBe(1)
    expect(height(29)).toBe(1)
    expect(height(30)).toBeLessThan(0.15)
    expect(height(55)).toBeGreaterThan(height(30))
    expect(height(55)).toBeLessThan(0.5)
  })

  test('brasier : flammes et voile pendant qu’il brûle, rien au repos', () => {
    const { refs, update } = raid(['#########', '#S.F...T#', '#########'])
    update(0)
    expect(part(refs, 0, 'flamesSides').visible).toBe(true)
    expect(refs.trapZones[0]!.visible).toBe(true)
    update(sec(1) + 3)
    expect(part(refs, 0, 'flamesSides').visible).toBe(false)
    expect(part(refs, 0, 'flamesCorners').visible).toBe(false)
    expect(refs.trapZones[0]!.visible).toBe(false)
  })

  test('herse : plots dressés quand elle est fermée', () => {
    const { refs, update } = raid(['#########', '#S.H...T#', '#########'])
    update(0)
    expect(part(refs, 0, 'pillars').scale.y).toBe(1)
    update(sec(2))
    expect(part(refs, 0, 'pillars').scale.y).toBeLessThan(0.15)
  })

  test.each([
    ['horizontale', ['############', '#S...W....T#', '############'], 'x', 4.5, 6.5],
    ['verticale', ['#######', '#.....#', '#..V..#', '#.....#', '#S...T#', '#######'], 'z', 1.5, 3.5],
  ] as const)('lame %s : la lame du modèle est là où la simulation la place', (_name, rows, axis, start, end) => {
    const { refs, update } = raid([...rows])
    const where = (tick: number) => {
      update(tick)
      refs.scene.updateMatrixWorld(true)
      return part(refs, 0, 'carriage').getWorldPosition(new Vector3())
    }
    expect(where(0)[axis]).toBeCloseTo(start)
    expect(where(sec(2))[axis]).toBeCloseTo(end)
  })

  test('mine : disparaît une fois explosée ; son souffle reste caché', () => {
    const { state, refs, update } = raid(['#########', '#S.X...T#', '#########'])
    update()
    expect(refs.models!.traps[0]!.root.visible).toBe(true)
    expect(part(refs, 0, 'blast').visible).toBe(false)
    state.traps[0]!.spent = true
    update()
    expect(refs.models!.traps[0]!.root.visible).toBe(false)
  })

  test('piège désarmé : un cercle bleu, et le piège au repos', () => {
    const { state, refs, update } = raid(['#############', '#S^FGHWVXT###'.padEnd(13, '#'), '#############'])
    expect(refs.models!.traps.map((t) => t.kind)).toEqual(TRAP_KINDS)
    update()
    expect(refs.models!.traps.every((t) => !t.marker.visible)).toBe(true)
    for (const t of state.traps) t.disabledTicks = 30
    update()
    expect(refs.models!.traps.every((t) => t.marker.visible)).toBe(true)
    expect(part(refs, 0, 'points').scale.y).toBeLessThan(0.15)
    expect(refs.trapZones[1]!.visible).toBe(false)
  })

  test('le coffre s’ouvre à la victoire et se referme quand on rejoue', () => {
    const { state, refs, update } = raid(['#########', '#S.....T#', '#########'])
    const container = document.createElement('div')
    const effects = new RaidEffects(container, refs, { reducedMotion: () => false })
    const camera = new PerspectiveCamera()
    const lid = () => refs.treasure.getObjectByName('lidLeft')!.position.x
    update()
    effects.update(16, camera)
    const closed = lid()
    state.status = 'won'
    for (let ms = 0; ms < CHEST_OPEN_MS; ms += 100) {
      update()
      effects.update(100, camera)
    }
    expect(lid()).toBeLessThan(closed - 0.1)
    effects.reset()
    expect(lid()).toBeCloseTo(closed)
    effects.dispose()
  })

  test('animations réduites : le coffre est ouvert d’emblée', () => {
    const { state, refs, update } = raid(['#########', '#S.....T#', '#########'])
    const effects = new RaidEffects(document.createElement('div'), refs, { reducedMotion: () => true })
    state.status = 'won'
    update()
    effects.update(16, new PerspectiveCamera())
    expect(refs.treasure.getObjectByName('lidLeft')!.position.x).toBeLessThan(-0.2)
    effects.dispose()
  })

  test('dispose libère la scène sans toucher aux modèles gardés pour la suivante', () => {
    const { refs, update } = raid(demoRoom())
    update()
    expect(() => disposeRoomScene(refs)).not.toThrow()
    expect(() => raid(demoRoom()).update()).not.toThrow()
  })
})

describe('éditeur avec les modèles', () => {
  const matrixAt = (mesh: InstancedMesh, i: number) => {
    const matrix = new Matrix4()
    mesh.getMatrixAt(i, matrix)
    return [matrix.elements[12], matrix.elements[13], matrix.elements[14]]
  }

  test('les pièges, murs et barricades posés sont les modèles, tous leurs morceaux à la même place', () => {
    const scene = new EditorScene(15, 9, models)
    const rows = emptyCastle().rows.map((r, y) => (y === 3 ? '#^FGHWVXB' + '.'.repeat(5) + '#' : r))
    scene.sync(rows)
    for (const kind of TRAP_KINDS) expect(scene.trapMeshes[kind].count, kind).toBe(1)
    expect(matrixAt(scene.trapMeshes.spikes, 0)).toEqual([1.5, 0, 3.5])
    // Tous les morceaux d'un piège (béton, métal, lueur, trait) suivent le premier.
    const spikes = scene.scene.children.filter((c): c is InstancedMesh => c instanceof InstancedMesh && ![...Object.values(scene.fireZone), ...Object.values(scene.standMarks)].includes(c) && c.count === 1 && matrixAt(c, 0)[0] === 1.5)
    expect(spikes.length).toBeGreaterThan(2)
    expect(scene.barricades.count).toBe(1)
    expect(scene.treasureMarker.position.y).toBe(0)
    scene.sync(emptyCastle().rows)
    expect(scene.trapMeshes.spikes.count).toBe(0)
    expect(spikes.every((m) => m.count === 0)).toBe(true)
    scene.dispose()
  })
})
