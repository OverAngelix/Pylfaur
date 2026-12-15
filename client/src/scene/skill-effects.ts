import {
  AdditiveBlending, CylinderGeometry, DoubleSide, EdgesGeometry, Group, IcosahedronGeometry, LineBasicMaterial, LineSegments, Mesh,
  MeshBasicMaterial, PlaneGeometry, RingGeometry,
} from 'three'
import type { BufferGeometry, Object3D, Scene } from 'three'
import { createProjectile, disposeProjectile } from './projectiles.ts'
import type { Projectile } from './projectiles.ts'

// Les formes propres aux effets : ondes au sol, lames du tourbillon, bouclier de la garde, dôme de la barrière,
// déchirures de l'éclair et flèche de la salve. Des lueurs additives, sans image à charger. Du rendu seulement.

const RINGS = 10
const BEAMS = 4
const BLADES_MS = 450
const BEAM_MS = 340
const SKY_MS = 380
const DOME_HIT_MS = 220
export const DOME_RADIUS = 0.62

type Glow = Mesh<BufferGeometry, MeshBasicMaterial>

function glowMesh(geometry: BufferGeometry, color: number, opacity = 0.8): Glow {
  const material = new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, depthWrite: false, blending: AdditiveBlending })
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = 6
  return mesh
}

function edges(geometry: BufferGeometry, color: number): LineSegments<EdgesGeometry, LineBasicMaterial> {
  return new LineSegments(new EdgesGeometry(geometry, 1), new LineBasicMaterial({ color, transparent: true, depthWrite: false, blending: AdditiveBlending }))
}

interface Ring {
  mesh: Glow
  age: number
  life: number
  wait: number
  from: number
  to: number
}

interface Beam {
  group: Group
  age: number
  life: number
  wait: number
}

export interface Spot {
  x: number
  z: number
}

export class SkillEffects {
  private readonly rings: Ring[]
  private readonly beams: Beam[]
  readonly blades = new Group()
  readonly shield = new Group()
  readonly dome = new Group()
  readonly skyArrow: Projectile
  private bladesAge = BLADES_MS
  private shieldMs = 0
  private shieldTotal = 0
  private domeHit = 0
  private skyAge = SKY_MS
  private skyWait = 0
  private nextRing = 0
  private nextBeam = 0

  constructor(private readonly scene: Scene) {
    this.rings = Array.from({ length: RINGS }, () => {
      const mesh = glowMesh(new RingGeometry(0.86, 1, 48), 0xffffff)
      mesh.name = 'fx-ring'
      mesh.rotation.x = -Math.PI / 2
      mesh.visible = false
      scene.add(mesh)
      return { mesh, age: 0, life: 0, wait: 0, from: 0, to: 0 }
    })

    for (let i = 0; i < 3; i++) {
      const blade = glowMesh(new RingGeometry(0.55, 1, 14, 1, (i * Math.PI * 2) / 3, 1.15), 0xbfe0ff, 0.9)
      blade.rotation.x = -Math.PI / 2
      this.blades.add(blade)
    }
    this.blades.name = 'fx-blades'

    // Trois facettes en arc devant le héros (face +z du modèle).
    const arc = new CylinderGeometry(0.46, 0.46, 0.78, 3, 1, true, -Math.PI / 3, (Math.PI * 2) / 3)
    this.shield.add(glowMesh(arc, 0x6fb8ff, 0.32), edges(arc, 0xd5ecff))
    this.shield.name = 'fx-shield'

    const shell = new IcosahedronGeometry(DOME_RADIUS, 1)
    this.dome.add(glowMesh(shell, 0x66ccff, 0.12), edges(shell, 0x9fe0ff))
    this.dome.name = 'fx-dome'

    this.beams = Array.from({ length: BEAMS }, () => {
      const group = new Group()
      const plane = new PlaneGeometry(0.5, 1.8).translate(0, 0.9, 0)
      group.add(glowMesh(plane, 0xc99bff), glowMesh(plane.clone().rotateY(Math.PI / 2), 0xc99bff))
      group.name = 'fx-beam'
      group.visible = false
      scene.add(group)
      return { group, age: 0, life: 0, wait: 0 }
    })

    this.skyArrow = createProjectile('arrow', 0x7dffa8)
    this.skyArrow.name = 'fx-sky-arrow'
    this.skyArrow.rotation.z = Math.PI / 2

    for (const object of [this.blades, this.shield, this.dome, this.skyArrow]) {
      object.visible = false
      scene.add(object)
    }
  }

  // Onde au sol qui s'étend de `from` à `to` cases de rayon en s'effaçant.
  ring(at: Spot, color: number, from: number, to: number, life: number, wait = 0, y = 0.1): void {
    const ring = this.rings[this.nextRing++ % this.rings.length]!
    Object.assign(ring, { age: 0, life, wait, from, to })
    ring.mesh.position.set(at.x, y, at.z)
    ring.mesh.material.color.setHex(color)
    ring.mesh.scale.setScalar(from)
    ring.mesh.visible = false
  }

  whirl(radius: number): void {
    this.bladesAge = 0
    this.blades.scale.setScalar(radius)
  }

  guard(ms: number): void {
    this.shieldMs = ms
    this.shieldTotal = ms
  }

  // La barrière encaisse : le dôme s'illumine un instant.
  hitDome(): void {
    this.domeHit = DOME_HIT_MS
  }

  // Déchirure de lumière verticale (départ et arrivée d'un éclair).
  beam(at: Spot, color: number, wait = 0): void {
    const beam = this.beams[this.nextBeam++ % this.beams.length]!
    Object.assign(beam, { age: 0, life: BEAM_MS, wait })
    beam.group.position.set(at.x, 0, at.z)
    for (const mesh of beam.group.children as Glow[]) mesh.material.color.setHex(color)
    beam.group.visible = false
  }

  // Flèche de la salve, qui file vers le ciel.
  shootSky(at: Spot, wait: number): void {
    this.skyAge = 0
    this.skyWait = wait
    this.skyArrow.position.set(at.x, 0.9, at.z)
  }

  // `hero` : où le dessiner, `facing` : où il regarde ; `domed` : sa barrière tient encore.
  update(delta: number, hero: Spot, facing: number, domed: boolean): void {
    for (const ring of this.rings) {
      if (ring.age >= ring.life) {
        ring.mesh.visible = false
        continue
      }
      if (ring.wait > 0) {
        ring.wait -= delta
        continue
      }
      ring.age += delta
      const t = Math.min(1, ring.age / ring.life)
      ring.mesh.visible = ring.age < ring.life
      ring.mesh.scale.setScalar(ring.from + (ring.to - ring.from) * Math.sqrt(t))
      ring.mesh.material.opacity = 0.85 * (1 - t)
    }

    this.bladesAge += delta
    this.blades.visible = this.bladesAge < BLADES_MS
    if (this.blades.visible) {
      const t = this.bladesAge / BLADES_MS
      this.blades.position.set(hero.x, 0.42, hero.z)
      this.blades.rotation.y = -t * Math.PI * 4
      for (const blade of this.blades.children as Glow[]) blade.material.opacity = 0.9 * (1 - t * t)
    }

    this.shieldMs = Math.max(0, this.shieldMs - delta)
    this.shield.visible = this.shieldMs > 0
    if (this.shield.visible) {
      this.shield.position.set(hero.x, 0.42, hero.z)
      this.shield.rotation.y = facing
      // Il clignote dans sa dernière demi-seconde.
      const ending = this.shieldMs < 500 && Math.floor(this.shieldMs / 90) % 2 === 0
      this.shield.scale.setScalar(Math.min(1, (this.shieldTotal - this.shieldMs) / 120 + 0.5))
      ;(this.shield.children[0] as Glow).material.opacity = ending ? 0.1 : 0.32
    }

    this.domeHit = Math.max(0, this.domeHit - delta)
    this.dome.visible = domed
    if (domed) {
      const flash = this.domeHit / DOME_HIT_MS
      this.dome.position.set(hero.x, 0.42, hero.z)
      this.dome.rotation.y += delta * 0.0007
      ;(this.dome.children[0] as Glow).material.opacity = 0.12 + 0.45 * flash
      this.dome.scale.setScalar(1 + 0.08 * flash)
    }

    for (const beam of this.beams) {
      if (beam.age >= beam.life) {
        beam.group.visible = false
        continue
      }
      if (beam.wait > 0) {
        beam.wait -= delta
        continue
      }
      beam.age += delta
      const t = Math.min(1, beam.age / beam.life)
      beam.group.visible = beam.age < beam.life
      beam.group.scale.set(1 - t, 0.4 + 0.6 * Math.min(1, 3 * t), 1 - t)
    }

    if (this.skyWait > 0) {
      this.skyWait -= delta
      this.skyArrow.visible = false
    } else {
      this.skyAge += delta
      this.skyArrow.visible = this.skyAge < SKY_MS
      if (this.skyArrow.visible) this.skyArrow.position.y = 0.9 + (this.skyAge / SKY_MS) ** 2 * 5
    }
  }

  clear(): void {
    for (const ring of this.rings) {
      ring.age = ring.life
      ring.mesh.visible = false
    }
    for (const beam of this.beams) {
      beam.age = beam.life
      beam.group.visible = false
    }
    this.bladesAge = BLADES_MS
    this.shieldMs = 0
    this.domeHit = 0
    this.skyAge = SKY_MS
    this.skyWait = 0
    for (const object of [this.blades, this.shield, this.dome, this.skyArrow]) object.visible = false
  }

  dispose(): void {
    const roots: Object3D[] = [...this.rings.map((r) => r.mesh), ...this.beams.map((b) => b.group), this.blades, this.shield, this.dome]
    for (const root of roots) {
      this.scene.remove(root)
      root.traverse((object) => {
        if (!(object instanceof Mesh) && !(object instanceof LineSegments)) return
        object.geometry.dispose()
        ;(object.material as MeshBasicMaterial).dispose()
      })
    }
    this.scene.remove(this.skyArrow)
    disposeProjectile(this.skyArrow)
  }
}
