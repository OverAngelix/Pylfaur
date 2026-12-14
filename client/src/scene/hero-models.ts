import { Color, Mesh, MeshLambertMaterial } from 'three'
import type { AnimationClip, Material, MeshStandardMaterial, Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { HeroId } from '@pylfaur/sim'
import { findModel } from '../models/model-catalog.ts'
import { GAME_STYLE } from './game-models.ts'

// Héros animés : un fichier d'environ 1 Mo chacun, chargé seulement quand on en a besoin (le héros choisi au
// démarrage, un autre pour un replay). Tant qu'il manque, la scène garde un cylindre.

export interface HeroModel {
  root: Object3D
  clips: AnimationClip[]
}

// Matériaux légers comme ceux du château : Lambert, en gardant les textures des packs.
function lightMaterial(source: Material): Material {
  const { name, map } = source as MeshStandardMaterial
  let material: Material
  if (name.startsWith('glow:')) {
    const color = new Color(`#${name.slice(5)}`)
    material = new MeshLambertMaterial({ color: color.clone().multiplyScalar(0.2), emissive: color })
  } else if (map) material = new MeshLambertMaterial({ map })
  else material = new MeshLambertMaterial({ vertexColors: true })
  material.name = name
  source.dispose()
  return material
}

export async function parseHeroModel(data: ArrayBuffer): Promise<HeroModel> {
  const gltf = await new GLTFLoader().parseAsync(data, '')
  gltf.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.material = lightMaterial(object.material as Material)
    // Un maillage animé sort de sa boîte d'origine (bras levés, saut) : on ne le cache pas pour autant.
    object.frustumCulled = false
  })
  return { root: gltf.scene, clips: gltf.animations }
}

export const heroUrl = (hero: HeroId): string => findModel(`${GAME_STYLE}-hero-${hero}`)!.url

async function fetchModel(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Modèle introuvable : ${url}`)
  return response.arrayBuffer()
}

const loaded = new Map<HeroId, HeroModel>()
const pending = new Map<HeroId, Promise<HeroModel | null>>()

// Un échec n'est pas gardé : la prochaine demande réessaie.
export function loadHero(hero: HeroId, read: (url: string) => Promise<ArrayBuffer> = fetchModel): Promise<HeroModel | null> {
  const known = pending.get(hero)
  if (known) return known
  const request = read(heroUrl(hero))
    .then(parseHeroModel)
    .then((model) => {
      loaded.set(hero, model)
      return model
    })
    .catch((error: unknown) => {
      console.warn(`Héros ${hero} indisponible, cylindre utilisé.`, error)
      pending.delete(hero)
      return null
    })
  pending.set(hero, request)
  return request
}

export const heroModel = (hero: HeroId): HeroModel | null => loaded.get(hero) ?? null

// Pour les tests : oublie ce qui a été chargé.
export function forgetHeroes(): void {
  loaded.clear()
  pending.clear()
}

// Copie pour une scène : squelette propre et matériaux propres (l'éclat rouge d'un coup ne touche que ce héros-là).
export function instantiateHero(model: HeroModel): HeroModel {
  const root = clone(model.root)
  root.traverse((object) => {
    if (object instanceof Mesh) object.material = (object.material as Material).clone()
  })
  return { root, clips: model.clips }
}
