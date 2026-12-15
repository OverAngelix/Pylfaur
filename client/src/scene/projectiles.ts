import {
  AdditiveBlending, BoxGeometry, BufferAttribute, ConeGeometry, IcosahedronGeometry, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial,
} from 'three'
import type { BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glowTexture } from './particles.ts'

// Formes des projectiles : une flèche ou un orbe, avec son halo. La couleur du matériau est celle du tireur ; les
// couleurs par sommet n'en gardent qu'une part sur le bois de la flèche, toute sur la pointe et l'empennage.

export type ProjectileShape = 'arrow' | 'orb'

// Uniforme sur une pièce, et sans index ni coordonnées de texture : de quoi fusionner des formes différentes.
function shaded(geometry: BufferGeometry, level: number): BufferGeometry {
  const part = geometry.index ? geometry.toNonIndexed() : geometry
  part.deleteAttribute('uv')
  const colors = new Float32Array(part.getAttribute('position').count * 3).fill(level)
  part.setAttribute('color', new BufferAttribute(colors, 3))
  return part
}

// La flèche pointe vers +x : la scène la tourne vers sa cible.
function arrowGeometry(): BufferGeometry {
  const shaft = shaded(new BoxGeometry(0.5, 0.035, 0.035), 0.35)
  const head = shaded(new ConeGeometry(0.075, 0.18, 4).rotateZ(-Math.PI / 2).translate(0.32, 0, 0), 1)
  const flat = shaded(new BoxGeometry(0.14, 0.012, 0.13).translate(-0.22, 0, 0), 0.8)
  const upright = shaded(new BoxGeometry(0.14, 0.13, 0.012).translate(-0.22, 0, 0), 0.8)
  return mergeGeometries([shaft, head, flat, upright])!
}

const orbGeometry = (radius: number): BufferGeometry => shaded(new IcosahedronGeometry(radius, 0), 1)

export function halo(color: number, size: number): Sprite {
  const sprite = new Sprite(new SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, blending: AdditiveBlending }))
  sprite.scale.setScalar(size)
  return sprite
}

export type Projectile = Mesh<BufferGeometry, MeshBasicMaterial> & {
  userData: { shapes: Record<ProjectileShape, BufferGeometry>; halo: Sprite; radius: number; shape: ProjectileShape }
}

// Un projectile qui peut prendre l'une ou l'autre forme (les tirs des gardiens réutilisent les mêmes objets).
export function createProjectile(shape: ProjectileShape, color: number, radius = 0.12): Projectile {
  const shapes = { arrow: arrowGeometry(), orb: orbGeometry(radius) }
  const mesh = new Mesh(shapes[shape], new MeshBasicMaterial({ color, vertexColors: true })) as unknown as Projectile
  const light = halo(color, 1)
  mesh.add(light)
  mesh.userData = { shapes, halo: light, radius, shape }
  styleProjectile(mesh, shape, color)
  return mesh
}

export function styleProjectile(mesh: Projectile, shape: ProjectileShape, color: number): void {
  const { shapes, halo: light, radius } = mesh.userData
  mesh.userData.shape = shape
  mesh.geometry = shapes[shape]
  mesh.material.color.setHex(color)
  light.material.color.setHex(color)
  // Le halo d'une flèche reste à sa pointe, celui d'un orbe l'entoure.
  light.position.x = shape === 'arrow' ? 0.3 : 0
  light.scale.setScalar(shape === 'arrow' ? 0.34 : radius * 6)
}

// Libère les deux formes (celle qui n'est pas montrée comprise).
export function disposeProjectile(mesh: Projectile): void {
  for (const geometry of Object.values(mesh.userData.shapes)) geometry.dispose()
  mesh.userData.halo.material.dispose()
  mesh.material.dispose()
}
