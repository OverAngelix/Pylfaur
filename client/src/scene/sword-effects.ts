import { AdditiveBlending, CircleGeometry, ConeGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry } from 'three'
import type { BufferGeometry, Scene } from 'three'
import { UNIT } from '@pylfaur/sim'
import type { Ally } from '@pylfaur/sim'

// Ce que dessine le Territoire divin : les petits alliés invoqués. Un corps de lumière, une tête, un halo au sol ; ils flottent légèrement.
// Du rendu seulement : la simulation ne sait rien de ce fichier.
const MAX_ALLIES = 6
const GOLD = 0xffd86a

type Glow = Mesh<BufferGeometry, MeshBasicMaterial>

function glow(geometry: BufferGeometry, color: number, opacity: number): Glow {
  const material = new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, depthWrite: false, blending: AdditiveBlending })
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = 6
  return mesh
}

interface AllyView {
  group: Group
  halo: Glow
  parts: Glow[]
}

export class SwordEffects {
  private readonly views: AllyView[]
  private clock = 0

  constructor(private readonly scene: Scene) {
    this.views = Array.from({ length: MAX_ALLIES }, () => {
      const group = new Group()
      group.name = 'fx-ally'
      const body = glow(new ConeGeometry(0.2, 0.55, 12).translate(0, 0.3, 0), GOLD, 0.85)
      const head = glow(new SphereGeometry(0.11, 12, 8).translate(0, 0.68, 0), 0xffffff, 0.95)
      const halo = glow(new RingGeometry(0.2, 0.32, 24).rotateX(-Math.PI / 2).translate(0, 0.02, 0), GOLD, 0.6)
      const floor = glow(new CircleGeometry(0.34, 20).rotateX(-Math.PI / 2).translate(0, 0.015, 0), GOLD, 0.18)
      group.add(body, head, halo, floor)
      group.visible = false
      scene.add(group)
      return { group, halo, parts: [body, head, halo, floor] }
    })
  }

  // Une image par allié de la simulation.
  syncAllies(allies: readonly Ally[]): void {
    this.views.forEach((view, i) => {
      const ally = allies[i]
      view.group.visible = ally !== undefined
      if (!ally) return
      const bob = Math.sin(this.clock / 260 + i * 1.3) * 0.05
      view.group.position.set(ally.x / UNIT, 0.05 + bob, ally.y / UNIT)
      // Un sbire qui va disparaître clignote.
      const fading = ally.ticks < 45 && Math.floor(this.clock / 120) % 2 === 0
      for (const part of view.parts) part.visible = !fading
      view.halo.scale.setScalar(1 + 0.12 * Math.sin(this.clock / 180 + i))
    })
  }

  update(delta: number): void {
    this.clock += delta
  }

  clear(): void {
    for (const view of this.views) view.group.visible = false
  }

  dispose(): void {
    for (const view of this.views) {
      this.scene.remove(view.group)
      for (const mesh of view.parts) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    }
  }
}
