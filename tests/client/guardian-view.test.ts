// Les gardiens animés dans le raid, le replay et l'éditeur, avec les vrais fichiers (sans navigateur ni WebGL).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { beforeAll, describe, expect, test } from 'vitest'
import { GUARDIAN_KINDS, HERO_IDS, TICK_RATE, TRAP_KINDS, UNIT, createRaid, parseRoom } from '@pylfaur/sim'
import type { Guardian } from '@pylfaur/sim'
import { EditorScene } from '../../client/src/editor/editor-scene.ts'
import { RaidEffects } from '../../client/src/scene/effects.ts'
import { guardianModelId, loadModelSet } from '../../client/src/scene/game-models.ts'
import type { ModelSet } from '../../client/src/scene/game-models.ts'
import { DEATH_LIE_SECONDS, GuardianFigure, guardianClip, guardianHeight } from '../../client/src/scene/guardian-view.ts'
import { tokenUrl } from '../../client/src/scene/tokens.ts'
import { buildRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'

const fromDisk = async (url: string): Promise<ArrayBuffer> => {
  const bytes = readFileSync(join(__dirname, '../../client/public', url))
  const data = new ArrayBuffer(bytes.length)
  new Uint8Array(data).set(bytes)
  return data
}

let models: ModelSet
beforeAll(async () => {
  models = await loadModelSet(fromDisk)
})

const guardian = (extra: Partial<Guardian> = {}): Guardian => ({
  kind: 'soldier', x: 2500, y: 1500, hp: 40, alerted: false, cooldown: 0, stunTicks: 0, rootTicks: 0, slowTicks: 0, poisonTicks: 0, poisonTenths: 0, burnTicks: 0, burnTenths: 0, hitTick: -1, dominateTicks: 0, dominateBlast: 0, dominatePower: 0, actTick: -1, ...extra,
})

describe('animation d’un gardien selon la simulation', () => {
  test('attente, marche, coup donné, coup reçu, mort', () => {
    expect(guardianClip('soldier', guardian(), 100, false).clip).toBe('idle')
    expect(guardianClip('soldier', guardian(), 100, true).clip).toBe('move')
    const attack = guardianClip('soldier', guardian({ actTick: 99 }), 100, true)
    expect(attack.clip).toBe('attack')
    const later = guardianClip('soldier', guardian({ actTick: 99 }), 110, true)
    expect(later.time!).toBeGreaterThan(attack.time!)
    expect(guardianClip('soldier', guardian({ actTick: 99 }), 99 + 2 * TICK_RATE, true).clip).toBe('move')
    expect(guardianClip('soldier', guardian({ hitTick: 99 }), 101, false).clip).toBe('hurt')
    expect(guardianClip('soldier', guardian({ hitTick: 99 }), 120, false).clip).toBe('idle')
    expect(guardianClip('soldier', guardian({ hp: 0, actTick: 99 }), 100, false).clip).toBe('death')
  })

  test.each(GUARDIAN_KINDS)('%s : son geste d’attaque tient dans sa recharge', (kind) => {
    const g = guardian({ kind, actTick: 99 })
    expect(guardianClip(kind, g, 100, false).clip).toBe('attack')
    // La recharge la plus courte est d'une seconde : le geste est fini avant le coup suivant.
    expect(guardianClip(kind, g, 99 + TICK_RATE * 2, false).clip).toBe('idle')
  })
})

describe('gardiens dans la scène du raid', () => {
  const room = parseRoom(['#########', '#S.1..4T#', '#....5..#', '#########'])

  test('avec les modèles, chaque gardien a sa figure animée ; la forme simple se cache', () => {
    const refs = buildRoomScene(room, 'sword', models)
    const state = createRaid(room, 1, 'sword')
    updateRoomScene(refs, state, state.hero, 1, 0)
    for (const view of refs.guardians) {
      expect(view.figure).not.toBeNull()
      expect(view.body.visible).toBe(false)
      expect(view.figure!.clip).toBe('idle')
    }
    // La barre de vie se pose au-dessus de la tête du modèle.
    const chief = refs.guardians.find((v) => v.kind === 'chief')!
    expect(chief.barBack.position.y).toBeCloseTo(guardianHeight('chief') + 0.2)
    refs.guardians.forEach((view) => {
      view.figure!.anchor.updateMatrixWorld(true)
      const head = view.figure!.anchor.getObjectByName('Head')!.getWorldPosition(new Vector3()).y
      expect(head).toBeGreaterThan(guardianHeight(view.kind) * 0.75)
      expect(head).toBeLessThan(guardianHeight(view.kind))
    })
  })

  test('sans les modèles, les formes simples', () => {
    const refs = buildRoomScene(room, 'sword')
    expect(refs.guardians.every((v) => v.figure === null && v.body.visible)).toBe(true)
  })

  test('alerté, il se tourne vers le héros ; il glisse d’un tick à l’autre au lieu de sauter', () => {
    const figure = new GuardianFigure('soldier', models[guardianModelId('soldier')])
    const hero = { x: 2500, y: 4500 }
    figure.update(guardian({ alerted: true }), 10, 0, hero, 1 / 30)
    expect(figure.facing).toBeCloseTo(Math.atan2(0, 1))
    figure.update(guardian({ alerted: true, x: 2600 }), 11, 0, hero, 1 / 30)
    expect(figure.anchor.position.x).toBeCloseTo(2.5)
    figure.update(guardian({ alerted: true, x: 2600 }), 11, 0.5, hero, 1 / 60)
    expect(figure.anchor.position.x).toBeCloseTo(2.55)
    expect(figure.clip).toBe('move')
  })

  test('à la mort, il tombe, reste à terre, puis s’enfonce et disparaît', () => {
    const figure = new GuardianFigure('bowman', models[guardianModelId('bowman')])
    const dead = guardian({ kind: 'bowman', hp: 0 })
    figure.update(dead, 50, 0, { x: 0, y: 0 }, 0)
    expect(figure.clip).toBe('death')
    for (let t = 0; t < DEATH_LIE_SECONDS; t += 0.1) figure.update(dead, 50, 0, { x: 0, y: 0 }, 0.1)
    expect(figure.anchor.visible).toBe(true)
    for (let t = 0; t < 1; t += 0.1) figure.update(dead, 50, 0, { x: 0, y: 0 }, 0.1)
    expect(figure.anchor.visible).toBe(false)
    // Revenir en arrière dans un replay le relève.
    figure.update(guardian({ kind: 'bowman' }), 40, 0, { x: 0, y: 0 }, 0)
    expect(figure.anchor.visible).toBe(true)
    expect(figure.clip).toBe('idle')
  })

  test('touché : un éclat blanc sur sa peinture, et un petit écrasement', () => {
    const refs = buildRoomScene(room, 'sword', models)
    const state = createRaid(room, 1, 'sword')
    state.tick = 20
    state.guardians[0]!.hitTick = 19
    updateRoomScene(refs, state, state.hero, 1, 0)
    const figure = refs.guardians[0]!.figure!
    let glow = 0
    figure.anchor.traverse((o) => {
      const material = (o as { material?: { name?: string; emissive?: { r: number } } }).material
      if (material?.name === 'paint') glow = Math.max(glow, material.emissive!.r)
    })
    expect(glow).toBeGreaterThan(0)
    const effects = new RaidEffects(document.createElement('div'), refs, { reducedMotion: () => false })
    effects.handle([{ kind: 'enemy-hit', guardian: 0, amount: 10, at: { x: 3500, y: 1500 } }], state)
    effects.update(16, new PerspectiveCamera())
    expect(figure.anchor.scale.y).toBeLessThan(1)
    effects.dispose()
  })

  test('dans un grand château, les gardiens loin du héros gardent leur pose', () => {
    const rows = ['#'.repeat(40), `#S${'.'.repeat(36)}T#`, `#${'1'.repeat(14)}${'.'.repeat(24)}#`, '#'.repeat(40)]
    const big = parseRoom(rows)
    const refs = buildRoomScene(big, 'sword', models)
    const state = createRaid(big, 1, 'sword')
    const far = refs.guardians.at(-1)!.figure!
    const near = refs.guardians[0]!.figure!
    const pose = (figure: GuardianFigure) => {
      figure.anchor.updateMatrixWorld(true)
      return figure.anchor.getObjectByName('hand_r')!.getWorldPosition(new Vector3())
    }
    updateRoomScene(refs, state, state.hero, 1, 0.3)
    const farBefore = pose(far)
    const nearBefore = pose(near)
    for (let i = 0; i < 10; i++) updateRoomScene(refs, state, state.hero, 1, 0.1)
    expect(Math.abs(state.guardians.at(-1)!.x - state.hero.x)).toBeGreaterThan(12 * UNIT)
    expect(pose(far).distanceTo(farBefore)).toBe(0)
    expect(pose(near).distanceTo(nearBefore)).toBeGreaterThan(0)
  })
})

describe('gardiens dans l’éditeur', () => {
  test('pièges, gardiens et départ en jetons posés au sol : disque, image (icône pour les pièges), liseré de leur couleur', () => {
    const editor = new EditorScene(9, 4, models, 'mage')
    editor.sync(['#########', '#S.1^.4T#', '#....5..#', '#########'])
    for (const mesh of [editor.guardianMeshes.soldier, editor.guardianMeshes.shield, editor.trapMeshes.spikes]) {
      expect(mesh.count).toBe(1)
      const placed = new Matrix4()
      mesh.getMatrixAt(0, placed)
      expect(new Vector3().setFromMatrixPosition(placed).y).toBe(0)
    }
    const images = editor.scene.children.filter((o) => (o as { material?: { map?: { image?: unknown } | null } }).material?.map)
    // Un jeton par type de piège et de gardien (images partagées), celui de la barricade et les hachures des murs ajoutés.
    expect(images.length).toBe(TRAP_KINDS.length + GUARDIAN_KINDS.length + 2)
    expect(editor.startMarker.visible).toBe(true)
    expect(editor.startMarker.children).toHaveLength(3)
    editor.dispose()
  })

  test('chaque jeton a son image dans client/public/tokens', () => {
    for (const id of [...GUARDIAN_KINDS.map((k) => `guardian-${k}`), ...HERO_IDS.map((h) => `hero-${h}`)]) {
      expect(existsSync(join(__dirname, '../../client/public', tokenUrl(id))), id).toBe(true)
    }
  })
})
