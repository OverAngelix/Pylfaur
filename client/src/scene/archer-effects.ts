import { AdditiveBlending, BoxGeometry, CircleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import type { BufferGeometry, Scene } from 'three'
import { MAX_ZONES, UNIT } from '@pylfaur/sim'
import type { Zone } from '@pylfaur/sim'
import type { Spot } from './skill-effects.ts'

// Les formes propres aux compétences de l'archer : le trait de la colère de foudre et les disques posés au sol (pièges, zones de feu, de soin,
// d'attraction). Des lueurs additives, sans image à charger. Du rendu seulement : la simulation ne sait rien de ce fichier.

const BOLTS = 4
export const BOLT_MS = 460
const BOLT_HEIGHT = 0.5

type Glow = Mesh<BufferGeometry, MeshBasicMaterial>

function glow(geometry: BufferGeometry, color: number, opacity: number): Glow {
  const material = new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, depthWrite: false, blending: AdditiveBlending })
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = 6
  return mesh
}

// Couleur d'une zone selon ce qu'elle fait : piège ambre, soin vert, attraction violette, ralentissement bleu, dégâts orange.
export function zoneColor(zone: Zone): number {
  if (zone.trap) return 0xf5b041
  if (zone.heal > 0) return 0x56f08a
  if (zone.pull > 0) return 0xc99bff
  if (zone.slow > 0 && zone.damage === 0) return 0x7fd8ff
  return 0xff6a3c
}

interface Bolt {
  group: Group
  edge: Glow
  core: Glow
  age: number
  life: number
}

interface ZoneView {
  disc: Glow
  ring: Glow
}

export class ArcherEffects {
  private readonly bolts: Bolt[]
  private readonly zones: ZoneView[]
  private nextBolt = 0
  private clock = 0

  constructor(private readonly scene: Scene) {
    // Un ruban couché, long de 1 vers +z : on l'étire de la longueur du tir.
    const band = (width: number) => new BoxGeometry(width, 0.04, 1).translate(0, 0, 0.5)
    this.bolts = Array.from({ length: BOLTS }, () => {
      const group = new Group()
      group.name = 'fx-bolt'
      const edge = glow(band(0.42), 0x7dffa8, 0.55)
      const core = glow(band(0.12), 0xffffff, 0.95)
      group.add(edge, core)
      group.visible = false
      scene.add(group)
      return { group, edge, core, age: 0, life: 0 }
    })
    this.zones = Array.from({ length: MAX_ZONES }, () => {
      const disc = glow(new CircleGeometry(1, 40), 0xffffff, 0.15)
      const ring = glow(new RingGeometry(0.9, 1, 48), 0xffffff, 0.6)
      for (const mesh of [disc, ring]) {
        mesh.rotation.x = -Math.PI / 2
        mesh.visible = false
        mesh.name = 'fx-zone'
        scene.add(mesh)
      }
      return { disc, ring }
    })
  }

  // Le trait de la foudre, de `from` à `to` (en cases).
  bolt(from: Spot, to: Spot, color: number, life = BOLT_MS): void {
    const bolt = this.bolts[this.nextBolt++ % this.bolts.length]!
    const dx = to.x - from.x
    const dz = to.z - from.z
    Object.assign(bolt, { age: 0, life })
    bolt.group.position.set(from.x, BOLT_HEIGHT, from.z)
    bolt.group.rotation.y = Math.atan2(dx, dz)
    bolt.group.scale.set(1, 1, Math.max(0.2, Math.hypot(dx, dz)))
    bolt.edge.material.color.setHex(color)
    bolt.group.visible = true
  }

  // Une image par zone de la simulation : un disque et son contour, qui respirent.
  syncZones(zones: readonly Zone[]): void {
    this.zones.forEach((view, i) => {
      const zone = zones[i]
      const visible = zone !== undefined
      view.disc.visible = visible
      view.ring.visible = visible
      if (!zone) return
      const pulse = 0.5 + 0.5 * Math.sin(this.clock / 220 + i * 1.7)
      const radius = zone.radius / UNIT
      for (const mesh of [view.disc, view.ring]) {
        mesh.position.set(zone.x / UNIT, 0.05, zone.y / UNIT)
        mesh.scale.setScalar(radius)
        mesh.material.color.setHex(zoneColor(zone))
      }
      // Un piège posé est discret ; une zone qui agit est plus vive.
      view.disc.material.opacity = (zone.trap ? 0.1 : 0.18) * (0.7 + 0.3 * pulse)
      view.ring.material.opacity = (zone.trap ? 0.4 : 0.6) + 0.3 * pulse * (zone.trap ? 0.5 : 1)
    })
  }

  update(delta: number): void {
    this.clock += delta
    for (const bolt of this.bolts) {
      if (!bolt.group.visible) continue
      bolt.age += delta
      const t = Math.min(1, bolt.age / bolt.life)
      bolt.group.visible = t < 1
      bolt.edge.material.opacity = 0.55 * (1 - t)
      bolt.core.material.opacity = 0.95 * (1 - t * t)
      bolt.group.scale.x = 1 + 1.2 * t
    }
  }

  clear(): void {
    for (const bolt of this.bolts) bolt.group.visible = false
    for (const view of this.zones) {
      view.disc.visible = false
      view.ring.visible = false
    }
  }

  dispose(): void {
    this.clear()
    for (const bolt of this.bolts) {
      this.scene.remove(bolt.group)
      for (const mesh of [bolt.edge, bolt.core]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    }
    for (const view of this.zones) {
      for (const mesh of [view.disc, view.ring]) {
        this.scene.remove(mesh)
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    }
  }
}
