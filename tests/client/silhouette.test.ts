// Silhouettes à travers les murs : les murs restent pleins, le héros et les gardiens proches se devinent derrière.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Color, Group, Mesh, MeshBasicMaterial, BoxGeometry, PerspectiveCamera, Scene } from 'three'
import type { WebGLRenderer } from 'three'
import { beforeAll, describe, expect, test } from 'vitest'
import { UNIT, createRaid, parseRoom } from '@pylfaur/sim'
import { loadModelSet } from '../../client/src/scene/game-models.ts'
import type { ModelSet } from '../../client/src/scene/game-models.ts'
import { buildRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'
import { GUARDIAN_LAYER, GUARDIAN_NEAR, HERO_LAYER, Silhouettes, setLayer } from '../../client/src/scene/silhouette.ts'

const fromDisk = async (url: string): Promise<ArrayBuffer> => {
  const bytes = readFileSync(join(__dirname, '../../client/public', url))
  const data = new ArrayBuffer(bytes.length)
  new Uint8Array(data).set(bytes)
  return data
}

// Un rendu qui note ce qu'on lui demande, sans WebGL.
function fakeRenderer() {
  const calls: { op: 'clear' | 'render'; layersMask?: number; override?: unknown; background?: unknown; autoClear?: boolean }[] = []
  const renderer = {
    autoClear: true,
    clear: () => calls.push({ op: 'clear' }),
    render: (scene: Scene, camera: PerspectiveCamera) =>
      calls.push({ op: 'render', layersMask: camera.layers.mask, override: scene.overrideMaterial, background: scene.background, autoClear: renderer.autoClear }),
  }
  return { renderer: renderer as unknown as WebGLRenderer, calls, raw: renderer }
}

describe('Silhouettes.render', () => {
  test('deux passes par couche (marque le pochoir, puis peint derrière les murs), sans effacer la profondeur', () => {
    const { renderer, calls } = fakeRenderer()
    const scene = new Scene()
    scene.background = new Color(0x123456)
    const camera = new PerspectiveCamera()
    const silhouettes = new Silhouettes()
    silhouettes.render(renderer, scene, camera)
    expect(calls.map((c) => c.op)).toEqual(['clear', 'render', 'render', 'clear', 'render', 'render'])
    const renders = calls.filter((c) => c.op === 'render')
    expect(renders.map((c) => c.layersMask)).toEqual([1 << HERO_LAYER, 1 << HERO_LAYER, 1 << GUARDIAN_LAYER, 1 << GUARDIAN_LAYER])
    // pas de fond (il effacerait la profondeur) et pas d'effacement automatique pendant les passes
    expect(renders.every((c) => c.background === null && c.autoClear === false)).toBe(true)
    // la première passe de chaque couche n'écrit aucune couleur, la seconde peint
    expect((renders[0]!.override as MeshBasicMaterial).colorWrite).toBe(false)
    expect((renders[1]!.override as MeshBasicMaterial).colorWrite).toBe(true)
    expect((renders[1]!.override as MeshBasicMaterial).depthFunc).toBeGreaterThan(0)
    silhouettes.dispose()
  })

  test('remet la scène, la caméra et le rendu comme avant', () => {
    const { renderer, raw } = fakeRenderer()
    const scene = new Scene()
    const background = new Color(0x123456)
    scene.background = background
    const camera = new PerspectiveCamera()
    const mask = camera.layers.mask
    const silhouettes = new Silhouettes()
    silhouettes.render(renderer, scene, camera)
    expect(scene.background).toBe(background)
    expect(scene.overrideMaterial).toBeNull()
    expect(camera.layers.mask).toBe(mask)
    expect(raw.autoClear).toBe(true)
    silhouettes.dispose()
  })
})

describe('couches', () => {
  test('setLayer marque l’objet et tous ses enfants, et sait les retirer', () => {
    const root = new Group()
    const child = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    root.add(child)
    setLayer(root, HERO_LAYER, true)
    expect(child.layers.isEnabled(HERO_LAYER)).toBe(true)
    expect(child.layers.isEnabled(0)).toBe(true)
    setLayer(root, HERO_LAYER, false)
    expect(child.layers.isEnabled(HERO_LAYER)).toBe(false)
    expect(child.layers.isEnabled(0)).toBe(true)
  })
})

const rows = ['###############', '#S............#', '#.............#', '#...1....2....#', '#........3...T#', '###############']

describe('scène du raid', () => {
  let models: ModelSet
  beforeAll(async () => {
    models = await loadModelSet(fromDisk)
  })

  test('le héros est toujours en silhouette ; un gardien seulement s’il est vivant et près de lui', () => {
    const room = parseRoom(rows)
    const refs = buildRoomScene(room, 'sword', models)
    const state = createRaid(room, 1, 'sword')
    expect(state.guardians.length).toBeGreaterThan(1)
    const [near, far] = state.guardians
    near!.x = state.hero.x + 2 * UNIT
    near!.y = state.hero.y
    far!.x = state.hero.x + (GUARDIAN_NEAR + 3) * UNIT
    far!.y = state.hero.y
    // Le cercle d'ombre du héros animé est un enfant du même groupe que lui.
    const shadow = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    shadow.name = 'hero-shadow'
    refs.hero.add(shadow)
    updateRoomScene(refs, state, state.hero, 1)
    const figure = (refs.heroView?.body ?? refs.heroBody)!
    expect(figure.layers.isEnabled(HERO_LAYER)).toBe(true)
    // le cercle d'ombre sous les pieds n'est pas dessiné en silhouette
    expect(shadow.layers.isEnabled(HERO_LAYER)).toBe(false)
    const marked = (i: number) => (refs.guardians[i]!.figure?.anchor ?? refs.guardians[i]!.body).layers.isEnabled(GUARDIAN_LAYER)
    expect(marked(0)).toBe(true)
    expect(marked(1)).toBe(false)
    // il meurt : plus de silhouette
    near!.hp = 0
    updateRoomScene(refs, state, state.hero, 1)
    expect(marked(0)).toBe(false)
  })

  test('sans modèles (formes simples), la même règle s’applique au corps du gardien', () => {
    const room = parseRoom(rows)
    const refs = buildRoomScene(room, 'sword', null)
    const state = createRaid(room, 1, 'sword')
    state.guardians[0]!.x = state.hero.x + UNIT
    state.guardians[0]!.y = state.hero.y
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.guardians[0]!.body.layers.isEnabled(GUARDIAN_LAYER)).toBe(true)
  })
})
