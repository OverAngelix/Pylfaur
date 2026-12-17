// @vitest-environment node
// Contrôle les fichiers enregistrés : Blender n'est pas nécessaire pour lancer les tests.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { MODELS, OBJECTS, STYLES } from '../../client/src/models/model-catalog.ts'
import { OUTPUT_DIR, blenderPath, generateModels } from '../../engine/tools/models/generate.ts'

interface Gltf {
  nodes: { mesh?: number }[]
  meshes: { primitives: { indices: number; material: number; attributes: Record<string, number> }[] }[]
  materials: { name: string; doubleSided?: boolean }[]
  accessors: { count: number }[]
  animations?: { name: string }[]
  skins?: unknown[]
}

function readGlb(id: string): Gltf {
  const bytes = readFileSync(join(OUTPUT_DIR, `${id}.glb`))
  expect(bytes.toString('ascii', 0, 4)).toBe('glTF')
  expect(bytes.readUInt32LE(8)).toBe(bytes.length)
  return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as Gltf
}

const primitives = (gltf: Gltf) => gltf.nodes.flatMap((n) => (n.mesh === undefined ? [] : gltf.meshes[n.mesh]!.primitives))
const clips = (gltf: Gltf) => (gltf.animations ?? []).map((a) => a.name).sort()

describe('fichiers de modèles', () => {
  test('chaque style a chaque objet', () => {
    expect(MODELS).toHaveLength(STYLES.length * OBJECTS.length)
    expect(new Set(MODELS.map((m) => m.id)).size).toBe(MODELS.length)
  })

  test.each(MODELS)('$id : GLB valide, assez léger, avec ses couleurs', ({ id, object }) => {
    const gltf = readGlb(id)
    const triangles = primitives(gltf).reduce((sum, p) => sum + gltf.accessors[p.indices]!.count / 3, 0)
    expect(triangles).toBeGreaterThan(0)
    expect(triangles).toBeLessThanOrEqual(object.maxTriangles)
    for (const p of primitives(gltf)) {
      if (gltf.materials[p.material]!.name === 'paint') expect(p.attributes.COLOR_0).toBeDefined()
    }
    // Le contour encré ne marche que si seule la face avant des triangles est dessinée.
    for (const material of gltf.materials) expect(material.doubleSided ?? false).toBe(false)
  })

  test.each(STYLES)('style $id : chaque héros a un squelette et ses animations (neuf, plus un geste par compétence à débloquer)', ({ id }) => {
    const base = ['attack', 'death', 'hurt', 'idle', 'run', 'skill1', 'skill2', 'skill3', 'victory']
    const extra: Record<string, string[]> = {
      sword: ['bloodlust', 'deathblow', 'divine', 'fury', 'quake', 'secondwind'],
      archer: ['bind', 'camouflage', 'huntertrap', 'poison', 'retreat', 'thunder'],
      mage: ['chainlightning', 'dominate', 'frostnova', 'rift', 'sanctuary', 'timebreak'],
    }
    for (const hero of ['sword', 'archer', 'mage']) {
      const gltf = readGlb(`${id}-hero-${hero}`)
      expect(gltf.skins, hero).toHaveLength(1)
      expect(clips(gltf), hero).toEqual([...base, ...(extra[hero] as string[])].sort())
      // Pièces fusionnées par matière : très peu d'appels de dessin, même animées.
      expect(primitives(gltf).length, hero).toBeLessThanOrEqual(8)
    }
  })

  test.each(STYLES)('style $id : chaque piège annonce et joue son effet', ({ id }) => {
    for (const trap of ['spikes', 'fire', 'gate']) expect(clips(readGlb(`${id}-${trap}`)), trap).toEqual(['active', 'warning'])
    for (const trap of ['blade-h', 'blade-v']) expect(clips(readGlb(`${id}-${trap}`)), trap).toEqual(['active'])
    expect(clips(readGlb(`${id}-mine`))).toEqual(['active', 'idle'])
    expect(clips(readGlb(`${id}-glue`))).toEqual(['idle'])
  })

  test.each(STYLES)('style $id : la Sentinelle marche, attend et frappe', ({ id }) => {
    expect(clips(readGlb(`${id}-ally-sentinel`))).toEqual(['attack', 'idle', 'move'])
  })

  test.each(STYLES)('style $id : le coffre s’ouvre, seul comme dans la salle', ({ id }) => {
    expect(clips(readGlb(`${id}-chest`))).toContain('open')
    expect(clips(readGlb(`${id}-room`))).toContain('open')
  })
})

describe('fabrication', () => {
  let directory = ''
  afterEach(() => rmSync(directory, { recursive: true, force: true }))

  const setup = () => {
    directory = mkdtempSync(join(tmpdir(), 'pylfaur-models-'))
    return vi.fn()
  }

  test('sans argument, seuls les fichiers manquants sont fabriqués', () => {
    const run = setup()
    writeFileSync(join(directory, 'e-chest.glb'), 'remplacé à la main')
    const written = generateModels([], directory, run)
    expect(written).toHaveLength(MODELS.length - 1)
    expect(written).not.toContain('e-chest')
    expect(run).toHaveBeenCalledWith(directory, written)
  })

  test('un identifiant ou --all écrase ce qui existe', () => {
    const run = setup()
    writeFileSync(join(directory, 'e-chest.glb'), 'ancien')
    expect(generateModels(['e-chest'], directory, run)).toEqual(['e-chest'])
    expect(generateModels(['--all'], directory, run)).toHaveLength(MODELS.length)
  })

  test('rien à faire : Blender n’est pas lancé ; identifiant inconnu : refusé', () => {
    const run = setup()
    for (const { id } of MODELS) writeFileSync(join(directory, `${id}.glb`), '')
    expect(generateModels([], directory, run)).toEqual([])
    expect(() => generateModels(['z-chest'], directory, run)).toThrow('Modèle inconnu : z-chest')
    expect(run).not.toHaveBeenCalled()
  })

  test('la variable BLENDER indique où est Blender', () => {
    expect(blenderPath({ BLENDER: '/opt/blender/blender' })).toBe('/opt/blender/blender')
  })
})
