import { AnimationMixer, BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshLambertMaterial } from 'three'
import type { Object3D, Scene } from 'three'
import type { Room } from '@pylfaur/sim'
import { bakeParts } from './game-models.ts'
import type { BakedPart, ModelSet } from './game-models.ts'
import { createSeeThrough } from './see-through.ts'
import type { SeeThrough } from './see-through.ts'
import { createTrapView } from './trap-views.ts'
import type { TrapView } from './trap-views.ts'

// Le décor d'un raid avec les modèles : murs et sol répétés, un objet par piège, barricade et coffre.

// Durée de l'ouverture du coffre : le couvercle reste ensuite ouvert.
export const CHEST_OPEN_MS = 1900
// Cœur des murs qu'aucun héros ne peut approcher : un simple bloc suffit.
const FILL_COLOR = 0x55534f

export interface ModelRoom {
  walls: InstancedMesh
  floor: InstancedMesh
  treasure: Object3D
  barricades: Group[]
  traps: TrapView[]
  chest: { open(ms: number): void }
  // Le raid est gagné : les effets ouvrent le coffre.
  won: boolean
  // Trou dans les murs autour de la ligne de vue du héros.
  seeThrough: SeeThrough
}

function repeat(scene: Scene, parts: readonly BakedPart[], places: readonly Matrix4[], tints?: readonly Color[]): InstancedMesh[] {
  return parts.map(({ geometry, material }) => {
    const mesh = new InstancedMesh(geometry, material, places.length)
    places.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix)
      if (tints) mesh.setColorAt(i, tints[i]!)
    })
    scene.add(mesh)
    return mesh
  })
}

export function buildModelRoom(scene: Scene, room: Room, models: ModelSet): ModelRoom {
  const isWall = (x: number, y: number) => x < 0 || y < 0 || x >= room.width || y >= room.height || room.walls[y * room.width + x] === true
  const walls: Matrix4[] = []
  const fill: Matrix4[] = []
  const floor: Matrix4[] = []
  const tints: Color[] = []
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      if (isWall(x, y)) {
        const bordering = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => !isWall(x + dx, y + dy)))
        // Un quart de tour différent d'un mur à l'autre casse la répétition.
        if (bordering) walls.push(new Matrix4().makeRotationY(((x * 7 + y * 13) % 4) * (Math.PI / 2)).setPosition(x + 0.5, 0, y + 0.5))
        else fill.push(new Matrix4().makeTranslation(x + 0.5, 0.49, y + 0.5))
      } else if (x !== room.start.x || y !== room.start.y) {
        floor.push(new Matrix4().makeTranslation(x + 0.5, 0, y + 0.5))
        tints.push(new Color((x + y) % 2 === 0 ? 0xffffff : 0xdedede))
      }
    }
  }
  // Copie des matériaux de mur : ils sont partagés avec le sol, les pièges et les gardiens, qui ne doivent pas être percés.
  const seeThrough = createSeeThrough()
  const wallParts = bakeParts(models.wall.root).map((part) => ({ geometry: part.geometry, material: seeThrough.patch(part.material.clone()) }))
  const wallMeshes = repeat(scene, wallParts, walls)
  const floorMeshes = repeat(scene, bakeParts(models.floor.root), floor, tints)
  if (fill.length > 0) repeat(scene, [{ geometry: new BoxGeometry(1, 0.98, 1), material: new MeshLambertMaterial({ color: FILL_COLOR }) }], fill)

  const place = (object: Object3D, x: number, y: number, height = 0.002): Object3D => {
    object.position.set(x + 0.5, height, y + 0.5)
    scene.add(object)
    return object
  }
  place(models.entrance.root.clone(true), room.start.x, room.start.y, 0)

  const chest = models.chest.root.clone(true)
  place(chest, room.treasure.x, room.treasure.y)
  const mixer = new AnimationMixer(chest)
  const opening = models.chest.clips.find((clip) => clip.name === 'open')
  if (opening) mixer.clipAction(opening).play()
  const open = (ms: number) => void mixer.setTime(Math.min(Math.max(0, ms), CHEST_OPEN_MS) / 1000)
  open(0)

  const barricades = room.barricades.map((b) => {
    const group = new Group()
    const broken = models['barricade-broken'].root.clone(true)
    broken.visible = false
    group.add(models.barricade.root.clone(true), broken)
    place(group, b.x, b.y)
    return group
  })

  const traps = room.traps.map((t) => {
    const view = createTrapView(models, t.kind)
    place(view.root, t.x, t.y)
    return view
  })

  return { walls: wallMeshes[0]!, floor: floorMeshes[0]!, treasure: chest, barricades, traps, chest: { open }, won: false, seeThrough }
}
