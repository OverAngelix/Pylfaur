// Les animations des héros, rejouées sur les vrais fichiers (sans navigateur ni WebGL).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AnimationMixer, MathUtils, Quaternion, Vector3 } from 'three'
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

// Noms d'os du squelette de Quaternius, commun aux trois héros.
const BONES = { head: 'Head', hips: 'pelvis', hand: 'hand_r', right: 'foot_r', left: 'foot_l' } as const
const HEROES = ['sword', 'archer', 'mage'] as const

describe('animations des héros', () => {
  test('tourbillon : la lame fait un tour complet avec le corps', async () => {
    const frames = sample(await load('sword'), 'skill1', [BONES.hips, BONES.hand])
    let turned = 0
    let previous: number | null = null
    for (const [hips, hand] of frames) {
      const angle = Math.atan2(hand!.z - hips!.z, hand!.x - hips!.x)
      if (previous !== null) turned += Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous))
      previous = angle
    }
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI * 1.6)
  })

  test('tourbillon : l’épéiste tourne en l’air, les deux pieds décollés', async () => {
    const frames = sample(await load('sword'), 'skill1', [BONES.right, BONES.left])
    const [right, left] = frames[Math.round((17 / 42) * frames.length)]!
    expect(Math.min(right!.y, left!.y)).toBeGreaterThan(0.15)
  })

  test('tourbillon : après la réception, la lame revient en garde sans à-coup, pointe devant elle', async () => {
    const model = await load('sword')
    const clip = model.clips.find((c) => c.name === 'skill1')!
    const mixer = new AnimationMixer(model.root)
    mixer.clipAction(clip).play()
    const hand = model.root.getObjectByName(BONES.hand)!
    const hips = model.root.getObjectByName(BONES.hips)!
    let previous: Quaternion | null = null
    for (let frame = 29; frame < 42; frame++) {
      mixer.setTime(frame / 30)
      model.root.updateMatrixWorld(true)
      const turn = hand.getWorldQuaternion(new Quaternion())
      if (previous) expect(turn.angleTo(previous)).toBeLessThan(MathUtils.degToRad(12))
      previous = turn
      // Le héros regarde vers +Z : la main reste devant le bassin, la lame ne passe pas contre la jambe.
      expect(hand.getWorldPosition(new Vector3()).z).toBeGreaterThan(hips.getWorldPosition(new Vector3()).z)
    }
  })

  // Pieds au sol d'une image à l'autre : ils ne bougent plus à l'horizontale.
  test.each([
    ['sword', 'skill1'],
    ['sword', 'victory'],
    ['mage', 'skill3'],
    ['mage', 'victory'],
  ])('%s, « %s » : les pieds au sol ne glissent pas', async (hero, clip) => {
    const model = await load(hero)
    // Une mesure par image du clip (30 par seconde) : entre deux images, l'interpolation bouge de quelques millimètres.
    const count = Math.round(model.clips.find((c) => c.name === clip)!.duration * 30)
    const frames = sample(model, clip, [BONES.right, BONES.left], count)
    frames.slice(1).forEach((feet, i) => {
      feet.forEach((foot, side) => {
        const before = frames[i]![side]!
        if (foot.y < 0.07 && before.y < 0.07) expect(Math.hypot(foot.x - before.x, foot.z - before.z)).toBeLessThan(0.003)
      })
    })
  })

  test.each(HEROES)('%s : à l’attente les pieds ne glissent pas, à la course ils se lèvent tour à tour', async (hero) => {
    const model = await load(hero)
    const feet = [BONES.right, BONES.left]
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
    const frames = sample(await load(hero), 'death', [BONES.head, BONES.hips])
    const [head, hips] = frames.at(-1)!
    expect(head!.y).toBeLessThan(0.3)
    expect(hips!.y).toBeLessThan(0.25)
  })

  test.each([
    ['archer', 'arrow', 'attack'],
    ['mage', 'orb', 'attack'],
  ])('%s : « %s » reste caché au repos et apparaît quand on attaque', async (hero, bone, clip) => {
    const model = await load(hero)
    const node = model.root.getObjectByName(bone)!
    const largest = (name: string) => {
      const mixer = new AnimationMixer(model.root)
      const animation = model.clips.find((c) => c.name === name)!
      mixer.clipAction(animation).play()
      let size = 0
      for (let i = 0; i < 30; i++) {
        mixer.setTime((animation.duration * i) / 30)
        size = Math.max(size, node.scale.x)
      }
      mixer.stopAllAction()
      return size
    }
    expect(node.scale.x).toBeLessThan(0.01)
    for (const calm of ['idle', 'run', 'death']) expect(largest(calm), calm).toBeLessThan(0.01)
    expect(largest(clip)).toBeGreaterThan(0.5)
  })

  // Des doigts repliés : la dernière phalange revient vers le poignet au lieu de prolonger la main.
  test.each([
    ['sword', 'idle', 'r'],
    ['archer', 'idle', 'l'],
    ['archer', 'attack', 'l'],
  ])('%s, « %s » : la main %s est refermée sur son arme', async (hero, clip, side) => {
    const frames = sample(await load(hero), clip, [`hand_${side}`, `index_01_${side}`, `index_02_${side}`, `index_03_${side}`], 8)
    for (const [hand, first, second, third] of frames) {
      const straight = first!.distanceTo(hand!) + second!.distanceTo(first!) + third!.distanceTo(second!)
      expect(third!.distanceTo(hand!)).toBeLessThan(straight * 0.8)
    }
  })

  test('mage : le sort part de la main gauche, qui porte la boule ; le lancer, de la droite', async () => {
    const model = await load('mage')
    const [shoot] = sample(model, 'attack', ['hand_l', 'hand_r', 'orb'], 2).slice(1)
    const [left, right, orb] = shoot!
    expect(left!.z).toBeGreaterThan(right!.z + 0.2)
    expect(orb!.distanceTo(left!)).toBeLessThan(0.2)
    const thrown = sample(model, 'skill1', ['hand_r', 'orb_r'], 4)
    for (const [hand, ball] of thrown) expect(ball!.distanceTo(hand!)).toBeLessThan(0.2)
  })

  test('mage : l’éclair fait rétrécir la boule, qui regrossit à l’arrivée', async () => {
    const model = await load('mage')
    const clip = model.clips.find((c) => c.name === 'skill2')!
    const mixer = new AnimationMixer(model.root)
    mixer.clipAction(clip).play()
    const node = model.root.getObjectByName('orb')!
    const at = (frame: number) => {
      mixer.setTime(frame / 30)
      return node.scale.x
    }
    expect(at(9)).toBeGreaterThan(1)
    expect(at(20)).toBeLessThan(0.01)
    expect(at(38)).toBeGreaterThan(1.5)
  })

  test('mage : l’éclair la fait rétrécir jusqu’à disparaître, puis elle reprend sa taille', async () => {
    const model = await load('mage')
    const clip = model.clips.find((c) => c.name === 'skill2')!
    const mixer = new AnimationMixer(model.root)
    mixer.clipAction(clip).play()
    const height = (frame: number) => {
      mixer.setTime(frame / 30)
      model.root.updateMatrixWorld(true)
      const head = model.root.getObjectByName(BONES.head)!.getWorldPosition(new Vector3())
      const foot = model.root.getObjectByName(BONES.right)!.getWorldPosition(new Vector3())
      return head.y - foot.y
    }
    const standing = height(0)
    expect(height(19)).toBeLessThan(standing * 0.1)
    expect(height(40)).toBeGreaterThan(standing * 0.9)
  })

  test.each(HEROES)('%s : attente debout et détendue', async (hero) => {
    const frames = sample(await load(hero), 'idle', [BONES.head, BONES.right, BONES.left])
    for (const [head, right, left] of frames) {
      expect(head!.y).toBeGreaterThan(0.95)
      expect(Math.max(right!.y, left!.y)).toBeLessThan(0.12)
    }
  })

  test('épéiste : à la victoire la lame est levée au-dessus de la tête', async () => {
    const frames = sample(await load('sword'), 'victory', [BONES.head, BONES.hand])
    const [head, hand] = frames[20]!
    expect(hand!.y).toBeGreaterThan(head!.y)
  })
})
