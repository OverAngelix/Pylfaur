import { AdditiveBlending, CircleGeometry, ConeGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry } from 'three'
import type { BufferGeometry, Scene } from 'three'
import { UNIT } from '@pylfaur/sim'
import type { Ally, Guardian } from '@pylfaur/sim'
import { AllyFigure } from './ally-view.ts'
import { modelSet } from './game-models.ts'
import type { ModelSet } from './game-models.ts'

// Ce que dessine l'Éveil des sentinelles : les petits alliés invoqués. La Sentinelle de béton (modèle animé) ; sans modèle, un corps de lumière, une tête et un halo au sol.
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

function nearestAlive(guardians: readonly Guardian[], ally: Ally): Guardian | null {
  let best: Guardian | null = null
  let bestD = 1.5 * UNIT * 1.5 * UNIT
  for (const g of guardians) {
    const d = (g.x - ally.x) ** 2 + (g.y - ally.y) ** 2
    if (g.hp > 0 && d < bestD) {
      best = g
      bestD = d
    }
  }
  return best
}

export class SwordEffects {
  private readonly views: AllyView[]
  private readonly figures: AllyFigure[]
  private clock = 0
  private seconds = 0

  constructor(private readonly scene: Scene, models: ModelSet | null = modelSet()) {
    this.figures = models ? Array.from({ length: MAX_ALLIES }, () => new AllyFigure(models['ally-sentinel'])) : []
    for (const figure of this.figures) scene.add(figure.anchor)
    this.views = this.figures.length > 0 ? [] : Array.from({ length: MAX_ALLIES }, () => {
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
  syncAllies(allies: readonly Ally[], guardians: readonly Guardian[] = []): void {
    this.figures.forEach((figure, i) => {
      const ally = allies[i]
      if (!ally) return figure.hide()
      figure.show(ally, nearestAlive(guardians, ally), this.seconds)
    })
    this.views.forEach((view, i) => {
      const ally = allies[i]
      view.group.visible = ally !== undefined
      if (!ally) return
      const bob = Math.sin(this.clock / 260 + i * 1.3) * 0.05
      view.group.position.set(ally.x / UNIT, 0.05 + bob, ally.y / UNIT)
      // Une sentinelle qui va disparaître clignote.
      const fading = ally.ticks < 45 && Math.floor(this.clock / 120) % 2 === 0
      for (const part of view.parts) part.visible = !fading
      view.halo.scale.setScalar(1 + 0.12 * Math.sin(this.clock / 180 + i))
    })
  }

  update(delta: number): void {
    this.clock += delta
    this.seconds = delta / 1000
  }

  clear(): void {
    for (const figure of this.figures) figure.hide()
    for (const view of this.views) view.group.visible = false
  }

  dispose(): void {
    for (const figure of this.figures) {
      this.scene.remove(figure.anchor)
      figure.dispose()
    }
    for (const view of this.views) {
      this.scene.remove(view.group)
      for (const mesh of view.parts) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    }
  }
}
