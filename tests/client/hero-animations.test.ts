// Les animations des héros, rejouées sur les vrais fichiers (sans navigateur ni WebGL).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AnimationMixer, Vector3 } from 'three'
import type { AnimationClip, Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { describe, expect, test } from 'vitest'

async function load(hero: string): Promise<{ root: Object3D; clips: AnimationClip[] }> {
  const bytes = readFileSync(join(__dirname, `../../client/public/models/e-hero-${hero}.glb`))
  // Recopié dans un ArrayBuffer du faux navigateur : celui de Node n'y est pas reconnu comme tel.
  const data = new ArrayBuffer(bytes.length)
  new Uint8Array(data).set(bytes)
  const gltf = await new GLTFLoader().parseAsync(data, '')
  return { root: gltf.scene, clips: gltf.animations }
}

// Positions d'os dans le monde, à des instants réguliers d'une animation.
function sample(model: { root: Object3D; clips: AnimationClip[] }, name: string, bones: string[], steps = 40): Vector3[][] {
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

describe('animations des héros', () => {
  test('tourbillon : la lame fait un tour complet avec le corps', async () => {
    const frames = sample(await load('sword'), 'skill1', ['hips', 'handR'])
    let turned = 0
    let previous: number | null = null
    for (const [hips, hand] of frames) {
      const angle = Math.atan2(hand!.z - hips!.z, hand!.x - hips!.x)
      if (previous !== null) turned += Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous))
      previous = angle
    }
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI * 1.6)
  })

  test.each(['sword', 'archer', 'mage'])('%s : à l’attente les pieds ne glissent pas, à la course ils se lèvent tour à tour', async (hero) => {
    const model = await load(hero)
    const idle = sample(model, 'idle', ['footR', 'footL'])
    for (const [right, left] of idle) {
      expect(right!.distanceTo(idle[0]![0]!)).toBeLessThan(0.012)
      expect(left!.distanceTo(idle[0]![1]!)).toBeLessThan(0.012)
    }
    const run = sample(model, 'run', ['footR', 'footL'])
    const right = run.map((f) => f[0]!.y)
    const left = run.map((f) => f[1]!.y)
    expect(Math.max(...right)).toBeGreaterThan(0.18)
    expect(Math.min(...right)).toBeLessThan(0.09)
    // Quand un pied est haut, l'autre est près du sol.
    expect(left[right.indexOf(Math.max(...right))]!).toBeLessThan(0.12)
  })

  test('épéiste : la seconde main rejoint la poignée pour la garde', async () => {
    const frames = sample(await load('sword'), 'skill2', ['handR', 'handL'])
    const gap = frames.map(([right, left]) => right!.distanceTo(left!))
    expect(gap[0]!).toBeGreaterThan(0.25)
    expect(gap[20]!).toBeLessThan(0.13)
  })

  test('mort : le héros finit à terre', async () => {
    for (const hero of ['sword', 'archer', 'mage']) {
      const frames = sample(await load(hero), 'death', ['head', 'hips'])
      const [head, hips] = frames.at(-1)!
      expect(head!.y, hero).toBeLessThan(0.3)
      expect(hips!.y, hero).toBeLessThan(0.25)
    }
  })
})
