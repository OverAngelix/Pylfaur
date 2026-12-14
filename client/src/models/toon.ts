import { DataTexture, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, MeshToonMaterial, NearestFilter, RedFormat } from 'three'
import type { Material, Object3D } from 'three'

// Aplats de bande dessinée pour les personnages : trois tons nets au lieu d'un dégradé.
// Le trait encré, lui, est déjà dans le modèle.

function steps(): DataTexture {
  const texture = new DataTexture(new Uint8Array([105, 190, 255]), 3, 1, RedFormat)
  texture.minFilter = NearestFilter
  texture.magFilter = NearestFilter
  texture.needsUpdate = true
  return texture
}

let gradientMap: DataTexture | null = null

function toonOf(material: Material): Material {
  if (material.name === 'ink') return new MeshBasicMaterial({ name: 'ink', color: 0x010101 })
  const source = material as MeshStandardMaterial
  if (material.name.startsWith('glow:')) return new MeshLambertMaterial({ name: material.name, color: source.color, emissive: source.emissive })
  gradientMap ??= steps()
  return new MeshToonMaterial({ name: material.name, vertexColors: source.vertexColors, color: source.color, gradientMap })
}

export function applyToon(root: Object3D): void {
  const converted = new Map<Material, Material>()
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const material = object.material as Material
    let toon = converted.get(material)
    if (!toon) {
      toon = toonOf(material)
      converted.set(material, toon)
      material.dispose()
    }
    object.material = toon
  })
}
