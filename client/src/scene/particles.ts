import {
  AdditiveBlending, BoxGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, DynamicDrawUsage, IcosahedronGeometry,
  InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Euler, TetrahedronGeometry, Vector3,
} from 'three'
import type { BufferGeometry, Camera, Scene } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Particules des effets d'un raid : une forme par famille, dessinée en une fois (InstancedMesh), soit six appels de
// dessin au plus. Du rendu seulement : le hasard n'y change aucun résultat de la partie.

// shard : éclat anguleux (débris) ; spark : étincelle étirée dans le sens du mouvement ; glow : halo face à la caméra ;
// smoke : volute qui gonfle ; coin : pièce ; plus : signe de soin, face à la caméra.
export const SHAPES = ['shard', 'spark', 'glow', 'smoke', 'coin', 'plus'] as const
export type Shape = (typeof SHAPES)[number]

export const MAX_PARTICLES = 360

export interface Spawn {
  shape: Shape
  color: number
  x: number
  y: number
  z: number
  vx?: number
  vy?: number
  vz?: number
  // Chute en cases par seconde au carré (négative : monte).
  gravity?: number
  // Part de vitesse perdue par seconde (0 : aucune).
  drag?: number
  size: number
  life: number
  // Attente avant d'apparaître, en ms.
  wait?: number
}

interface Particle {
  shape: Shape
  color: Color
  position: Vector3
  velocity: Vector3
  gravity: number
  drag: number
  size: number
  age: number
  life: number
  wait: number
  spin: number
}

// Disque au bord fondu, calculé ici : aucun fichier à charger.
let glow: DataTexture | null = null
export function glowTexture(): DataTexture {
  if (glow) return glow
  const side = 64
  const data = new Uint8Array(side * side * 4)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const distance = Math.hypot(x - (side - 1) / 2, y - (side - 1) / 2) / (side / 2)
      const alpha = Math.max(0, 1 - distance) ** 2
      data.set([255, 255, 255, Math.round(alpha * 255)], (y * side + x) * 4)
    }
  }
  glow = new DataTexture(data, side, side)
  glow.magFilter = LinearFilter
  glow.minFilter = LinearFilter
  glow.needsUpdate = true
  return glow
}

function geometryFor(shape: Shape): BufferGeometry {
  if (shape === 'shard') return new TetrahedronGeometry(0.75)
  if (shape === 'spark') return new BoxGeometry(1, 0.16, 0.16)
  if (shape === 'glow') return new PlaneGeometry(1, 1)
  if (shape === 'smoke') return new IcosahedronGeometry(0.6, 0)
  if (shape === 'plus') return mergeGeometries([new PlaneGeometry(1, 0.32), new PlaneGeometry(0.32, 1)])!
  return new CylinderGeometry(0.8, 0.8, 0.3, 10)
}

function materialFor(shape: Shape): MeshBasicMaterial {
  if (shape === 'glow') return new MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })
  if (shape === 'spark' || shape === 'plus') return new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })
  if (shape === 'smoke') return new MeshBasicMaterial({ transparent: true, opacity: 0.34, depthWrite: false })
  return new MeshBasicMaterial()
}

export class ParticleSystem {
  readonly meshes: Record<Shape, InstancedMesh<BufferGeometry, MeshBasicMaterial>>
  private readonly live: Particle[] = []

  constructor(
    private readonly scene: Scene,
    private readonly random: () => number,
    readonly max = MAX_PARTICLES,
  ) {
    this.meshes = Object.fromEntries(
      SHAPES.map((shape) => {
        const mesh = new InstancedMesh(geometryFor(shape), materialFor(shape), max)
        mesh.name = `fx-${shape}`
        // Alloue les couleurs avant le premier rendu, sinon le matériau serait compilé sans elles.
        mesh.setColorAt(0, new Color(0xffffff))
        mesh.instanceMatrix.setUsage(DynamicDrawUsage)
        mesh.count = 0
        mesh.frustumCulled = false
        mesh.renderOrder = shape === 'glow' || shape === 'spark' || shape === 'plus' ? 5 : 0
        scene.add(mesh)
        return [shape, mesh]
      }),
    ) as ParticleSystem['meshes']
  }

  get count(): number {
    return this.live.length
  }

  // Au-delà du plafond, la particule n'est pas créée.
  spawn(spec: Spawn): void {
    if (this.live.length >= this.max) return
    this.live.push({
      shape: spec.shape,
      color: new Color(spec.color),
      position: new Vector3(spec.x, spec.y, spec.z),
      velocity: new Vector3(spec.vx ?? 0, spec.vy ?? 0, spec.vz ?? 0),
      gravity: spec.gravity ?? 0,
      drag: spec.drag ?? 0,
      size: spec.size,
      age: 0,
      life: spec.life,
      wait: spec.wait ?? 0,
      spin: this.random() * Math.PI * 2,
    })
  }

  // `camera` : les halos lui font face. Sans temps écoulé (pause), rien ne bouge mais tout reste dessiné.
  update(deltaMs: number, camera: Camera): void {
    const seconds = deltaMs / 1000
    let kept = 0
    for (const p of this.live) {
      if (p.wait > 0) {
        p.wait -= deltaMs
        this.live[kept++] = p
        continue
      }
      p.age += deltaMs
      if (p.age >= p.life) continue
      p.velocity.y -= p.gravity * seconds
      if (p.drag) p.velocity.multiplyScalar(Math.max(0, 1 - p.drag * seconds))
      p.position.addScaledVector(p.velocity, seconds)
      // Les débris rebondissent mollement sur le sol.
      if ((p.shape === 'shard' || p.shape === 'coin') && p.position.y < p.size / 2 && p.velocity.y < 0) {
        p.position.y = p.size / 2
        p.velocity.y *= -0.35
        p.velocity.x *= 0.6
        p.velocity.z *= 0.6
      }
      p.spin += seconds * 7
      this.live[kept++] = p
    }
    this.live.length = kept
    this.draw(camera)
  }

  private draw(camera: Camera): void {
    const counts: Record<Shape, number> = { shard: 0, spark: 0, glow: 0, smoke: 0, coin: 0, plus: 0 }
    const matrix = new Matrix4()
    const turn = new Quaternion()
    const scale = new Vector3()
    const euler = new Euler()
    const tint = new Color()
    const ahead = new Vector3(1, 0, 0)
    const direction = new Vector3()
    for (const p of this.live) {
      if (p.wait > 0) continue
      const t = p.age / p.life
      // Plein pendant la première moitié de sa vie, puis il rétrécit.
      const fade = Math.min(1, 2 * (1 - t))
      tint.copy(p.color)
      if (p.shape === 'glow') {
        turn.copy(camera.quaternion)
        scale.setScalar(p.size * (0.8 + 0.4 * t))
        // En mélange additif, assombrir revient à effacer.
        tint.multiplyScalar(1 - t)
      } else if (p.shape === 'plus') {
        turn.copy(camera.quaternion)
        scale.setScalar(p.size * Math.min(1, 4 * t))
        tint.multiplyScalar(Math.min(1, 2 * (1 - t)))
      } else if (p.shape === 'spark') {
        direction.copy(p.velocity)
        if (direction.lengthSq() > 1e-6) turn.setFromUnitVectors(ahead, direction.normalize())
        else turn.identity()
        const stretch = 1 + Math.min(2.5, p.velocity.length() * 0.35)
        scale.set(p.size * stretch * fade, p.size * fade, p.size * fade)
      } else if (p.shape === 'smoke') {
        turn.setFromEuler(euler.set(p.spin * 0.1, p.spin * 0.15, 0))
        scale.setScalar(p.size * (0.7 + 1.1 * t) * Math.min(1, 3 * (1 - t)))
      } else {
        turn.setFromEuler(euler.set(p.spin, 0, p.spin * 0.7))
        scale.setScalar(p.size * fade)
      }
      const mesh = this.meshes[p.shape]
      const index = counts[p.shape]++
      mesh.setMatrixAt(index, matrix.compose(p.position, turn, scale))
      mesh.setColorAt(index, tint)
    }
    for (const shape of SHAPES) {
      const mesh = this.meshes[shape]
      mesh.count = counts[shape]
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }

  clear(): void {
    this.live.length = 0
    for (const shape of SHAPES) this.meshes[shape].count = 0
  }

  dispose(): void {
    this.clear()
    for (const shape of SHAPES) {
      const mesh = this.meshes[shape]
      this.scene.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.dispose()
    }
  }
}
