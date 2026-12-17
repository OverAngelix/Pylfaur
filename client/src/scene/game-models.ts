import { Color, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three'
import type { AnimationClip, BufferGeometry, Material, Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { GUARDIAN_KINDS, TRAP_KINDS } from '@pylfaur/sim'
import type { GuardianKind } from '@pylfaur/sim'
import { STYLES, findModel } from '../models/model-catalog.ts'
import type { Mood, ObjectId } from '../models/model-catalog.ts'

// Modèles 3D du jeu : chargés une fois au démarrage, puis copiés dans chaque scène. S'ils manquent,
// les scènes retombent sur les formes simples : le jeu reste jouable.

export const GAME_STYLE = 'e'
export const guardianModelId = (kind: GuardianKind) => `guardian-${kind}` as const
export const GAME_OBJECTS = [
  'wall', 'floor', 'entrance', 'chest', 'barricade', 'barricade-broken', 'ally-sentinel', ...TRAP_KINDS, ...GUARDIAN_KINDS.map(guardianModelId),
] as const satisfies readonly ObjectId[]
export type GameObjectId = (typeof GAME_OBJECTS)[number]

export interface GameModel {
  root: Object3D
  clips: AnimationClip[]
}
export type ModelSet = Readonly<Record<GameObjectId, GameModel>>

export const GAME_MOOD: Mood = STYLES.find((s) => s.id === GAME_STYLE)!.mood

// Matériaux légers (Lambert) partagés par tous les modèles : le mobile n'a pas à calculer le rendu physique du lecteur.
const materials = new Map<string, Material>()

function gameMaterial(name: string): Material {
  let material = materials.get(name)
  if (material) return material
  if (name === 'ink') material = new MeshBasicMaterial({ color: 0x010101 })
  else if (name.startsWith('glow:')) {
    const color = new Color(`#${name.slice(5)}`)
    material = new MeshLambertMaterial({ color: color.clone().multiplyScalar(0.2), emissive: color })
  } else material = new MeshLambertMaterial({ vertexColors: true, color: name === 'metal' ? 0xbfbfbf : 0xffffff })
  material.name = name
  materials.set(name, material)
  return material
}

export async function parseModel(data: ArrayBuffer): Promise<GameModel> {
  const gltf = await new GLTFLoader().parseAsync(data, '')
  gltf.scene.traverse((object) => {
    if (object instanceof Mesh) object.material = gameMaterial((object.material as Material).name)
  })
  return { root: gltf.scene, clips: gltf.animations }
}

async function fetchModel(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Modèle introuvable : ${url}`)
  return response.arrayBuffer()
}

export async function loadModelSet(read: (url: string) => Promise<ArrayBuffer> = fetchModel): Promise<ModelSet> {
  const entries = await Promise.all(
    GAME_OBJECTS.map(async (id) => [id, await parseModel(await read(findModel(`${GAME_STYLE}-${id}`)!.url))] as const),
  )
  return Object.fromEntries(entries) as ModelSet
}

let loaded: ModelSet | null = null
let pending: Promise<void> | null = null

export function preloadModels(load: () => Promise<ModelSet> = loadModelSet): Promise<void> {
  pending ??= load()
    .then((set) => {
      loaded = set
    })
    .catch((error: unknown) => {
      console.warn('Modèles 3D indisponibles, formes simples utilisées.', error)
    })
  return pending
}

// Résolue tout de suite si aucun chargement n'a été lancé (tests).
export const modelsReady = (): Promise<void> => pending ?? Promise.resolve()

export const modelSet = (): ModelSet | null => loaded

export interface BakedPart {
  geometry: BufferGeometry
  material: Material
}

// Les maillages visibles d'un modèle, sa pose incluse dans la géométrie : de quoi le répéter avec InstancedMesh.
export function bakeParts(object: Object3D): BakedPart[] {
  object.updateMatrixWorld(true)
  const parts: BakedPart[] = []
  object.traverseVisible((child) => {
    if (child instanceof Mesh) parts.push({ geometry: child.geometry.clone().applyMatrix4(child.matrixWorld), material: child.material as Material })
  })
  return parts
}
