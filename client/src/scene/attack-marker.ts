import { Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import { rangedAttackTarget } from '@pylfaur/sim'
import type { RaidState, Room } from '@pylfaur/sim'
import type { Scene } from 'three'
import { toWorld } from './room-scene.ts'

export class AttackMarker {
  private readonly mesh = new Mesh(
    new RingGeometry(0.45, 0.60, 8).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffd77b, toneMapped: false, depthWrite: false }),
  )

  constructor(scene: Scene) {
    this.mesh.visible = false
    this.mesh.name = 'attack-target'
    scene.add(this.mesh)
  }

  update(room: Room, state: RaidState): void {
    const target = state.status === 'running' ? rangedAttackTarget(room, state) : null
    this.mesh.visible = target !== null
    if (target) this.mesh.position.set(toWorld(target.point.x), 0.045, toWorld(target.point.y))
  }

  dispose(): void {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
