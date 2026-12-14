// Les animations des héros, rejouées sur les vrais fichiers (sans navigateur ni WebGL).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AnimationMixer, Vector3 } from 'three'
import type { AnimationClip, Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { describe, expect, test } from 'vitest'

// Le faux navigateur ne décode pas les images : on les retire, seules les poses nous intéressent.
function withoutTextures(bytes: Buffer): ArrayBuffer {
  const length = bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + length)) as { materials?: unknown[]; textures?: unknown; images?: unknown }
  json.materials = json.materials?.map(() => ({}))
  delete json.textures
  delete json.images
  const text = Buffer.from(JSON.stringify(json))
  const header = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')])
  const binary = bytes.subarray(20 + length)
  // Recopié dans un ArrayBuffer du faux navigateur : celui de Node n'y est pas reconnu comme tel.
  const data = new ArrayBuffer(20 + header.length + binary.length)
  const view = new DataView(data)
  const out = new Uint8Array(data)
  out.set(bytes.subarray(0, 12))
  view.setUint32(8, data.byteLength, true)
  view.setUint32(12, header.length, true)
  out.set(bytes.subarray(16, 20), 16)
  out.set(header, 20)
  out.set(binary, 20 + header.length)
  return data
}

async function load(hero: string): Promise<{ root: Object3D; clips: AnimationClip[] }> {
  const bytes = readFileSync(join(__dirname, `../../client/public/models/e-hero-${hero}.glb`))
  const gltf = await new GLTFLoader().parseAsync(withoutTextures(bytes), '')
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

// L'épéiste vient des packs de Quaternius, l'archer et le mage sont encore nos mannequins : noms d'os différents.
const BONES = {
  sword: { head: 'Head', hips: 'pelvis', hand: 'hand_r', right: 'foot_r', left: 'foot_l' },
  archer: { head: 'head', hips: 'hips', hand: 'handR', right: 'footR', left: 'footL' },
  mage: { head: 'head', hips: 'hips', hand: 'handR', right: 'footR', left: 'footL' },
} as const
const HEROES = Object.keys(BONES) as (keyof typeof BONES)[]

describe('animations des héros', () => {
  test('tourbillon : la lame fait un tour complet avec le corps', async () => {
    const frames = sample(await load('sword'), 'skill1', [BONES.sword.hips, BONES.sword.hand])
    let turned = 0
    let previous: number | null = null
    for (const [hips, hand] of frames) {
      const angle = Math.atan2(hand!.z - hips!.z, hand!.x - hips!.x)
      if (previous !== null) turned += Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous))
      previous = angle
    }
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI * 1.6)
  })

  test.each(HEROES)('%s : à l’attente les pieds ne glissent pas, à la course ils se lèvent tour à tour', async (hero) => {
    const model = await load(hero)
    const feet = [BONES[hero].right, BONES[hero].left]
    const idle = sample(model, 'idle', feet)
    for (const [right, left] of idle) {
      // Les attentes viennent de captures de mouvement : les pieds vivent un peu sans glisser.
      expect(right!.distanceTo(idle[0]![0]!)).toBeLessThan(0.03)
      expect(left!.distanceTo(idle[0]![1]!)).toBeLessThan(0.03)
    }
    const run = sample(model, 'run', feet)
    const right = run.map((f) => f[0]!.y)
    const left = run.map((f) => f[1]!.y)
    expect(Math.max(...right) - Math.min(...right)).toBeGreaterThan(0.1)
    // Quand un pied est au plus haut, l'autre est plus bas que lui.
    expect(left[right.indexOf(Math.max(...right))]!).toBeLessThan(Math.max(...right) - 0.08)
  })

  test.each(HEROES)('%s : à la mort, le héros finit à terre', async (hero) => {
    const frames = sample(await load(hero), 'death', [BONES[hero].head, BONES[hero].hips])
    const [head, hips] = frames.at(-1)!
    expect(head!.y).toBeLessThan(0.3)
    expect(hips!.y).toBeLessThan(0.25)
  })

  test('épéiste : à la victoire la lame est levée au-dessus de la tête', async () => {
    const frames = sample(await load('sword'), 'victory', [BONES.sword.head, BONES.sword.hand])
    const [head, hand] = frames[20]!
    expect(hand!.y).toBeGreaterThan(head!.y)
  })
})
