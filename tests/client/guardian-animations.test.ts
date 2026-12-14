// Les six gardiens : fichiers légers, animations rejouées sur les vrais fichiers (sans navigateur ni WebGL).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { AnimationMixer, Vector3 } from 'three'
import type { AnimationClip, Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { describe, expect, test } from 'vitest'
import { GUARDIAN_KINDS } from '@pylfaur/sim'
import { readModel } from './glb.ts'

const file = (kind: string) => join(__dirname, `../../client/public/models/e-guardian-${kind}.glb`)

async function load(kind: string): Promise<{ root: Object3D; clips: AnimationClip[] }> {
  const gltf = await new GLTFLoader().parseAsync(await readModel(`/models/e-guardian-${kind}.glb`), '')
  return { root: gltf.scene, clips: gltf.animations }
}

function sample(model: { root: Object3D; clips: AnimationClip[] }, name: string, bones: string[], steps = 30): Vector3[][] {
  const clip = model.clips.find((c) => c.name === name)!
  const mixer = new AnimationMixer(model.root)
  mixer.clipAction(clip).play()
  const frames = Array.from({ length: steps }, (_, i) => {
    mixer.setTime((clip.duration * i) / steps)
    model.root.updateMatrixWorld(true)
    return bones.map((bone) => model.root.getObjectByName(bone)!.getWorldPosition(new Vector3()))
  })
  mixer.stopAllAction()
  return frames
}

function json(kind: string): { materials: { name: string }[]; images?: unknown[] } {
  const bytes = readFileSync(file(kind))
  return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
}

describe('gardiens', () => {
  test.each(GUARDIAN_KINDS)('%s : léger, sans texture, peint et encré', (kind) => {
    expect(gzipSync(readFileSync(file(kind))).length).toBeLessThan(330 * 1024)
    const document = json(kind)
    expect(document.images ?? []).toHaveLength(0)
    const names = document.materials.map((m) => m.name)
    expect(names).toContain('paint')
    expect(names).toContain('ink')
    expect(names.length).toBeLessThanOrEqual(5)
  })

  test.each(GUARDIAN_KINDS)('%s : ses cinq animations, debout à l’attente, à terre à la mort', async (kind) => {
    const model = await load(kind)
    expect(model.clips.map((c) => c.name).sort()).toEqual(['attack', 'death', 'hurt', 'idle', 'move'])
    for (const [head, right, left] of sample(model, 'idle', ['Head', 'foot_r', 'foot_l'])) {
      expect(head!.y).toBeGreaterThan(0.95)
      expect(Math.max(right!.y, left!.y)).toBeLessThan(0.12)
    }
    const [head, hips] = sample(model, 'death', ['Head', 'pelvis']).at(-1)!
    expect(head!.y).toBeLessThan(0.35)
    expect(hips!.y).toBeLessThan(0.3)
  })

  test.each(GUARDIAN_KINDS)('%s : en marche, les pieds se lèvent tour à tour', async (kind) => {
    const frames = sample(await load(kind), 'move', ['foot_r', 'foot_l'])
    const right = frames.map((f) => f[0]!.y)
    const left = frames.map((f) => f[1]!.y)
    expect(Math.max(...right) - Math.min(...right)).toBeGreaterThan(0.06)
    expect(left[right.indexOf(Math.max(...right))]!).toBeLessThan(Math.max(...right) - 0.04)
  })

  test('le chef est le plus grand, le bouclier un peu plus que les autres', async () => {
    const height = async (kind: string) => sample(await load(kind), 'idle', ['Head'], 1)[0]![0]!.y
    const soldier = await height('soldier')
    expect(await height('chief')).toBeGreaterThan(soldier * 1.1)
    expect(await height('shield')).toBeGreaterThan(soldier)
  })

  test.each([
    ['bowman', 'arrow'],
    ['priest', 'orb'],
    ['darkmage', 'orb'],
  ])('%s : « %s » caché au repos, visible quand il attaque', async (kind, bone) => {
    const model = await load(kind)
    const node = model.root.getObjectByName(bone)!
    const largest = (name: string) => {
      const mixer = new AnimationMixer(model.root)
      const clip = model.clips.find((c) => c.name === name)!
      mixer.clipAction(clip).play()
      let size = 0
      for (let i = 0; i < 30; i++) {
        mixer.setTime((clip.duration * i) / 30)
        size = Math.max(size, node.scale.x)
      }
      mixer.stopAllAction()
      return size
    }
    for (const calm of ['idle', 'move', 'death']) expect(largest(calm), calm).toBeLessThan(0.01)
    expect(largest('attack')).toBeGreaterThan(0.5)
  })
})
