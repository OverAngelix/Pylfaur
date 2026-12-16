// Flèches et orbes : forme, couleur du tireur, halo, réutilisation d'un même objet.
import { Sprite } from 'three'
import { describe, expect, test, vi } from 'vitest'
import { createRaid, parseRoom } from '@pylfaur/sim'
import { createProjectile, disposeProjectile, styleProjectile } from '../../client/src/scene/projectiles.ts'
import { COLORS, buildRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'

describe('projectiles', () => {
  test('la flèche est allongée vers +x, l’orbe est rond ; chacun avec son halo de la couleur du tireur', () => {
    for (const shape of ['arrow', 'orb'] as const) {
      const mesh = createProjectile(shape, 0x123456)
      mesh.geometry.computeBoundingBox()
      const size = mesh.geometry.boundingBox!.max.clone().sub(mesh.geometry.boundingBox!.min)
      if (shape === 'arrow') expect(size.x).toBeGreaterThan(size.y * 3)
      else expect(size.x).toBeCloseTo(size.y, 1)
      const halo = mesh.children[0] as Sprite
      expect(halo).toBeInstanceOf(Sprite)
      expect(halo.material.color.getHex()).toBe(0x123456)
      expect(mesh.material.color.getHex()).toBe(0x123456)
      disposeProjectile(mesh)
    }
  })

  test('un même projectile change de forme ; les deux sont libérées', () => {
    const mesh = createProjectile('arrow', COLORS.guardianArrow)
    const arrow = mesh.geometry
    styleProjectile(mesh, 'orb', COLORS.guardianSpell)
    expect(mesh.geometry).not.toBe(arrow)
    expect(mesh.userData.shape).toBe('orb')
    const released = vi.fn()
    for (const geometry of Object.values(mesh.userData.shapes)) geometry.addEventListener('dispose', released)
    disposeProjectile(mesh)
    expect(released).toHaveBeenCalledTimes(2)
  })

  test('dans la scène : le gardien archer tire une flèche, le mage noir un orbe', () => {
    const room = parseRoom(['#######', '#S...T#', '#######'])
    const refs = buildRoomScene(room, 'sword')
    const state = createRaid(room, 1)
    const shot = { x: 2500, y: 1500, vx: 200, vy: 0, ticks: 10, damage: 10, from: -1 }
    state.projectiles.push({ ...shot, affinity: 'ranged' }, { ...shot, affinity: 'magic' })
    updateRoomScene(refs, state, state.hero, 1)
    expect(refs.projectiles.map((p) => p.userData.shape)).toEqual(['arrow', 'orb'])
    expect(refs.projectiles.map((p) => p.material.color.getHex())).toEqual([COLORS.guardianArrow, COLORS.guardianSpell])
  })
})
