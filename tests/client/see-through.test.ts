// Murs percés autour du héros : les murs au premier plan ne cachent plus le héros ni ceux qui l'attaquent.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MeshLambertMaterial } from 'three'
import type { WebGLProgramParametersWithUniforms } from 'three'
import { beforeAll, describe, expect, test } from 'vitest'
import { createRaid, demoRoom } from '@pylfaur/sim'
import { loadModelSet } from '../../client/src/scene/game-models.ts'
import type { ModelSet } from '../../client/src/scene/game-models.ts'
import { buildRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'
import { SEE_HEIGHT, SEE_RADIUS, createSeeThrough } from '../../client/src/scene/see-through.ts'

const fromDisk = async (url: string): Promise<ArrayBuffer> => {
  const bytes = readFileSync(join(__dirname, '../../client/public', url))
  const data = new ArrayBuffer(bytes.length)
  new Uint8Array(data).set(bytes)
  return data
}

// Un « shader » réduit aux points d'accroche de three.js où le trou est injecté.
function compile(material: MeshLambertMaterial) {
  const shader = {
    uniforms: {} as Record<string, unknown>,
    vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <clipping_planes_fragment>\n}',
  }
  material.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, undefined as never)
  return shader
}

describe('createSeeThrough', () => {
  test('le trou est actif par défaut, et se coupe pour la vue d’ensemble', () => {
    const see = createSeeThrough()
    expect(see.radius.value).toBe(SEE_RADIUS)
    see.setEnabled(false)
    expect(see.radius.value).toBe(0)
    see.setEnabled(true)
    expect(see.radius.value).toBe(SEE_RADIUS)
  })

  test('suit le héros, à hauteur de torse', () => {
    const see = createSeeThrough()
    see.place(4.5, 7.5)
    expect(see.hero.value.toArray()).toEqual([4.5, SEE_HEIGHT, 7.5])
  })

  test('le matériau percé garde sa propre version du shader, avec les uniformes de la scène', () => {
    const see = createSeeThrough()
    const material = see.patch(new MeshLambertMaterial())
    const shader = compile(material)
    expect(shader.uniforms.uSeeHero).toBe(see.hero)
    expect(shader.uniforms.uSeeRadius).toBe(see.radius)
    expect(shader.vertexShader).toContain('vSeePos')
    expect(shader.fragmentShader).toContain('discard')
    expect(shader.fragmentShader).toContain('cameraPosition')
    expect(material.customProgramCacheKey()).toBe('see-through')
  })

  test('un matériau non patché est laissé tel quel', () => {
    const plain = new MeshLambertMaterial()
    expect(plain.customProgramCacheKey()).not.toBe('see-through')
  })
})

describe('murs du raid', () => {
  let models: ModelSet
  beforeAll(async () => {
    models = await loadModelSet(fromDisk)
  })

  test('seuls les murs sont percés : le sol, les pièges et les gardiens gardent leur matériau', () => {
    const refs = buildRoomScene(demoRoom(), 'sword', models)
    const wall = refs.walls.material as MeshLambertMaterial
    const floor = refs.floor.material as MeshLambertMaterial
    expect(wall.customProgramCacheKey()).toBe('see-through')
    expect(floor.customProgramCacheKey()).not.toBe('see-through')
    expect(wall).not.toBe(floor)
  })

  test('la scène place le trou sur le héros à chaque mise à jour', () => {
    const room = demoRoom()
    const refs = buildRoomScene(room, 'sword', models)
    const state = createRaid(room, 1, 'sword')
    updateRoomScene(refs, state, state.hero, 1)
    const { x, z } = refs.hero.position
    expect(refs.models!.seeThrough.hero.value.toArray()).toEqual([x, SEE_HEIGHT, z])
  })

  test('sans modèles (formes simples), rien n’est percé et rien ne plante', () => {
    const room = demoRoom()
    const refs = buildRoomScene(room, 'sword', null)
    const state = createRaid(room, 1, 'sword')
    expect(() => updateRoomScene(refs, state, state.hero, 1)).not.toThrow()
    expect(refs.models).toBeNull()
  })
})
