import {
  AmbientLight, BoxGeometry, Color, CylinderGeometry, DirectionalLight, InstancedMesh, Matrix4, Mesh,
  MeshLambertMaterial, Scene,
} from 'three'
import { ATTACK_COOLDOWN, TRAP_ACTIVE_TICKS, TRAP_PERIOD, UNIT } from '@castle-raid/sim'
import type { RaidState, Room, Trap } from '@castle-raid/sim'

// Monde du rendu : 1 case = 1 unité Three.js, x vers la droite, z vers le bas de l'écran (y de la simulation).
export type TrapLook = 'inactive' | 'warning' | 'active'

export const COLORS = {
  background: 0x14161c,
  floorA: 0x4b5160,
  floorB: 0x424857,
  start: 0x3b6a4a,
  wall: 0x8a8f9c,
  barricade: 0x8b5a2b,
  barricadeDamaged: 0x5e3b1c,
  treasure: 0xffcc33,
  hero: 0x3a7bff,
  heroAttack: 0xffffff,
  heroHurt: 0xff7777,
  trap: { inactive: 0x5a2a2a, warning: 0xe08a2e, active: 0xff2a2a } satisfies Record<TrapLook, number>,
}

// Le piège s'orange quelques ticks avant de s'activer : le joueur doit pouvoir anticiper (pilier de lisibilité).
const TRAP_WARNING_TICKS = 8

export function trapLook(trap: Trap, tick: number): TrapLook {
  const phase = (tick + trap.phase) % TRAP_PERIOD
  if (phase < TRAP_ACTIVE_TICKS) return 'active'
  return phase >= TRAP_PERIOD - TRAP_WARNING_TICKS ? 'warning' : 'inactive'
}

export interface SceneRefs {
  scene: Scene
  hero: Mesh<CylinderGeometry, MeshLambertMaterial>
  treasure: Mesh
  barricades: Mesh[]
  traps: Mesh<BoxGeometry, MeshLambertMaterial>[]
  walls: InstancedMesh
  floor: InstancedMesh
}

export function toWorld(units: number): number {
  return units / UNIT
}

export function buildRoomScene(room: Room): SceneRefs {
  const scene = new Scene()
  scene.background = new Color(COLORS.background)
  scene.add(new AmbientLight(0xffffff, 1.4))
  const sun = new DirectionalLight(0xffffff, 2.2)
  sun.position.set(room.width * 0.3, 12, room.height * 1.2)
  scene.add(sun)

  const wallCells: [number, number][] = []
  const floorCells: [number, number][] = []
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) (room.walls[y * room.width + x] ? wallCells : floorCells).push([x, y])
  }

  const matrix = new Matrix4()
  const walls = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial({ color: COLORS.wall }), wallCells.length)
  wallCells.forEach(([x, y], i) => walls.setMatrixAt(i, matrix.makeTranslation(x + 0.5, 0.5, y + 0.5)))
  scene.add(walls)

  const floor = new InstancedMesh(new BoxGeometry(1, 0.1, 1), new MeshLambertMaterial({ color: 0xffffff }), floorCells.length)
  floorCells.forEach(([x, y], i) => {
    floor.setMatrixAt(i, matrix.makeTranslation(x + 0.5, -0.05, y + 0.5))
    const isStart = x === room.start.x && y === room.start.y
    floor.setColorAt(i, new Color(isStart ? COLORS.start : (x + y) % 2 === 0 ? COLORS.floorA : COLORS.floorB))
  })
  scene.add(floor)

  const treasure = new Mesh(
    new BoxGeometry(0.6, 0.5, 0.6),
    new MeshLambertMaterial({ color: COLORS.treasure, emissive: COLORS.treasure, emissiveIntensity: 0.35 }),
  )
  treasure.position.set(room.treasure.x + 0.5, 0.25, room.treasure.y + 0.5)
  scene.add(treasure)

  const barricadeGeometry = new BoxGeometry(0.9, 0.8, 0.9)
  const barricades = room.barricades.map((b) => {
    const mesh = new Mesh(barricadeGeometry, new MeshLambertMaterial({ color: COLORS.barricade }))
    mesh.position.set(b.x + 0.5, 0.4, b.y + 0.5)
    scene.add(mesh)
    return mesh
  })

  const trapGeometry = new BoxGeometry(0.9, 0.06, 0.9)
  const traps = room.traps.map((t) => {
    const mesh = new Mesh(trapGeometry, new MeshLambertMaterial({ color: COLORS.trap.inactive }))
    mesh.position.set(t.x + 0.5, 0.03, t.y + 0.5)
    scene.add(mesh)
    return mesh
  })

  const hero = new Mesh(new CylinderGeometry(0.3, 0.3, 0.7, 20), new MeshLambertMaterial({ color: COLORS.hero }))
  hero.position.y = 0.35
  scene.add(hero)

  const refs: SceneRefs = { scene, hero, treasure, barricades, traps, walls, floor }
  return refs
}

// Aligne la scène sur l'état de la simulation. `alpha` (0 à 1) place le héros entre le tick précédent et le courant.
export function updateRoomScene(refs: SceneRefs, state: RaidState, prev: { x: number; y: number }, alpha: number): void {
  const { hero } = state
  refs.hero.position.x = toWorld(prev.x + (hero.x - prev.x) * alpha)
  refs.hero.position.z = toWorld(prev.y + (hero.y - prev.y) * alpha)

  const attacking = hero.attackCooldown > ATTACK_COOLDOWN - 4
  const hurt = hero.invulnTicks > 0 && state.tick % 4 < 2
  refs.hero.material.color.setHex(attacking ? COLORS.heroAttack : hurt ? COLORS.heroHurt : COLORS.hero)

  state.barricades.forEach((b, i) => {
    const mesh = refs.barricades[i]
    if (!mesh) return
    mesh.visible = b.hp > 0
    mesh.scale.y = b.hp === 1 ? 0.6 : 1
    ;(mesh.material as MeshLambertMaterial).color.setHex(b.hp === 1 ? COLORS.barricadeDamaged : COLORS.barricade)
  })

  state.traps.forEach((t, i) => refs.traps[i]?.material.color.setHex(COLORS.trap[trapLook(t, state.tick)]))
}
