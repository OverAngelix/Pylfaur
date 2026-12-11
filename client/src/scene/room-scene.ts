import {
  AmbientLight, BoxGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, RingGeometry, Scene,
} from 'three'
import { HEROES, TRAPS, UNIT, bladeCenter } from '@castle-raid/sim'
import type { HeroId, RaidState, Room, Trap } from '@castle-raid/sim'
import { TRAP_STYLE } from './trap-style.ts'

// Monde du rendu : 1 case = 1 unité Three.js, x vers la droite, z vers le bas de l'écran (y de la simulation).
export type TrapLook = 'inactive' | 'warning' | 'active' | 'disarmed'

export const COLORS = {
  background: 0x14161c,
  floorA: 0x4b5160,
  floorB: 0x424857,
  start: 0x3b6a4a,
  wall: 0x8a8f9c,
  barricade: 0x8b5a2b,
  barricadeDamaged: 0x5e3b1c,
  treasure: 0xffcc33,
  // Une couleur par classe : épéiste bleu, archer vert, mage violet.
  hero: { sword: 0x3a7bff, archer: 0x3fbf6a, mage: 0xa55bff } satisfies Record<HeroId, number>,
  heroAttack: 0xffffff,
  heroHurt: 0xff7777,
  // Invulnérable grâce à une compétence (garde, roulade).
  heroGuard: 0x7fe8ff,
  barrier: 0x66ccff,
  skillFlash: 0xffffff,
  trap: { inactive: 0x5a2a2a, warning: 0xe08a2e, active: 0xff2a2a, disarmed: 0x3d5f7a } satisfies Record<TrapLook, number>,
  fire: { inactive: 0x5a3416, warning: 0xffc15a, active: 0xff8a1f, disarmed: 0x3d5f7a } satisfies Record<TrapLook, number>,
  // La herse ouverte est un simple seuil sombre ; la zone du brasier est un voile orangé.
  gateOpen: 0x3a3d45,
  fireZone: 0xff6a00,
}

// Durée d'affichage de l'éclat d'une compétence, en ticks.
export const SKILL_FLASH_TICKS = 10

// Le piège s'orange quelques ticks avant de s'activer : le joueur doit pouvoir anticiper (pilier de lisibilité).
const TRAP_WARNING_TICKS = 8

export function trapLook(trap: Trap, tick: number): TrapLook {
  if (trap.disabledTicks > 0) return 'disarmed'
  const def = TRAPS[trap.kind]
  if (def.behavior === 'cycle' || def.behavior === 'gate') {
    const phase = (tick + trap.phase) % def.period
    if (phase < def.active) return 'active'
    return phase >= def.period - TRAP_WARNING_TICKS ? 'warning' : 'inactive'
  }
  if (def.behavior === 'mine' && trap.spent) return 'inactive'
  return 'active'
}

// Couleur d'un piège selon son type et son état.
export function trapColor(trap: Trap, tick: number): number {
  const look = trapLook(trap, tick)
  if (look === 'disarmed') return COLORS.trap.disarmed
  switch (trap.kind) {
    case 'spikes':
      return COLORS.trap[look]
    case 'fire':
      return COLORS.fire[look]
    case 'gate':
      return look === 'active' ? TRAP_STYLE.gate.color : COLORS.gateOpen
    default:
      return TRAP_STYLE[trap.kind].color
  }
}

export interface SceneRefs {
  scene: Scene
  hero: Mesh<CylinderGeometry, MeshLambertMaterial>
  treasure: Mesh
  barricades: Mesh[]
  traps: Mesh<BoxGeometry, MeshLambertMaterial>[]
  // Voile de la zone du brasier (null pour les autres pièges).
  trapZones: (Mesh<PlaneGeometry, MeshBasicMaterial> | null)[]
  room: Room
  // Anneau de la barrière d'énergie et éclat de la dernière compétence (rendu seulement).
  barrier: Mesh<RingGeometry, MeshBasicMaterial>
  flash: Mesh<RingGeometry, MeshBasicMaterial>
  walls: InstancedMesh
  floor: InstancedMesh
}

export function toWorld(units: number): number {
  return units / UNIT
}

export function buildRoomScene(room: Room, heroId: HeroId = 'sword'): SceneRefs {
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

  const trapZones: SceneRefs['trapZones'] = []
  const traps = room.traps.map((t) => {
    const style = TRAP_STYLE[t.kind]
    const mesh = new Mesh(new BoxGeometry(...style.size), new MeshLambertMaterial({ color: style.color }))
    mesh.position.set(t.x + 0.5, style.size[1] / 2, t.y + 0.5)
    scene.add(mesh)
    if (t.kind === 'fire') {
      const zone = new Mesh(
        new PlaneGeometry(2 * TRAPS.fire.area + 1, 2 * TRAPS.fire.area + 1),
        new MeshBasicMaterial({ color: COLORS.fireZone, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false }),
      )
      zone.rotation.x = -Math.PI / 2
      zone.position.set(t.x + 0.5, 0.07, t.y + 0.5)
      zone.visible = false
      scene.add(zone)
      trapZones.push(zone)
    } else trapZones.push(null)
    return mesh
  })

  const hero = new Mesh(new CylinderGeometry(0.3, 0.3, 0.7, 20), new MeshLambertMaterial({ color: COLORS.hero[heroId] }))
  hero.position.y = 0.35
  scene.add(hero)

  // Anneaux posés à plat au-dessus du sol : rayon extérieur 1 case, mis à l'échelle selon l'effet.
  const ring = (color: number, inner: number) => {
    const mesh = new Mesh(new RingGeometry(inner, 1, 32), new MeshBasicMaterial({ color, transparent: true, opacity: 0.6, side: DoubleSide, depthWrite: false }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = 0.08
    mesh.visible = false
    scene.add(mesh)
    return mesh
  }
  const barrier = ring(COLORS.barrier, 0.8)
  const flash = ring(COLORS.skillFlash, 0.0)

  const refs: SceneRefs = { scene, hero, treasure, barricades, traps, trapZones, room, barrier, flash, walls, floor }
  return refs
}

// Aligne la scène sur l'état de la simulation. `alpha` (0 à 1) place le héros entre le tick précédent et le courant.
export function updateRoomScene(refs: SceneRefs, state: RaidState, prev: { x: number; y: number }, alpha: number): void {
  const { hero } = state
  refs.hero.position.x = toWorld(prev.x + (hero.x - prev.x) * alpha)
  refs.hero.position.z = toWorld(prev.y + (hero.y - prev.y) * alpha)

  const def = HEROES[state.heroId]
  const attacking = hero.attackCooldown > def.attack.cooldown - 4
  const guarded = hero.invulnTicks > 0 && hero.invulnFromSkill
  const hurt = hero.invulnTicks > 0 && !hero.invulnFromSkill && state.tick % 4 < 2
  const color = attacking ? COLORS.heroAttack : guarded ? COLORS.heroGuard : hurt ? COLORS.heroHurt : COLORS.hero[state.heroId]
  refs.hero.material.color.setHex(color)

  // Barrière d'énergie : un anneau autour du héros tant qu'elle tient.
  refs.barrier.visible = hero.barrier > 0
  refs.barrier.position.x = refs.hero.position.x
  refs.barrier.position.z = refs.hero.position.z
  refs.barrier.scale.setScalar(0.65)

  // Éclat de la dernière compétence : un disque qui s'estompe, au rayon de l'effet.
  const age = state.tick - hero.fxTick
  const skill = hero.fxSkill > 0 ? def.skills[hero.fxSkill - 1] : undefined
  refs.flash.visible = !!skill && hero.fxTick >= 0 && age >= 0 && age < SKILL_FLASH_TICKS
  if (skill && refs.flash.visible) {
    refs.flash.position.x = toWorld(hero.fxX)
    refs.flash.position.z = toWorld(hero.fxY)
    refs.flash.scale.setScalar(Math.max(0.3, toWorld(skill.fxRadius)))
    refs.flash.material.opacity = 0.5 * (1 - age / SKILL_FLASH_TICKS)
  }

  state.barricades.forEach((b, i) => {
    const mesh = refs.barricades[i]
    if (!mesh) return
    mesh.visible = b.hp > 0
    mesh.scale.y = b.hp === 1 ? 0.6 : 1
    ;(mesh.material as MeshLambertMaterial).color.setHex(b.hp === 1 ? COLORS.barricadeDamaged : COLORS.barricade)
  })

  state.traps.forEach((t, i) => {
    const mesh = refs.traps[i]
    if (!mesh) return
    const look = trapLook(t, state.tick)
    mesh.material.color.setHex(trapColor(t, state.tick))
    // La herse se dresse en se fermant et s'abaisse en s'ouvrant ; la lame suit sa course ; la mine explosée disparaît.
    if (t.kind === 'gate') {
      mesh.scale.y = look === 'active' ? 1 : 0.12
      mesh.position.y = (TRAP_STYLE.gate.size[1] * mesh.scale.y) / 2
    } else if (t.kind === 'blade-h' || t.kind === 'blade-v') {
      const c = bladeCenter(refs.room, t, state.tick)
      mesh.position.x = toWorld(c.x)
      mesh.position.z = toWorld(c.y)
    } else if (t.kind === 'mine') mesh.visible = !t.spent
    // Le brasier annonce sa zone avant de s'allumer, puis la remplit.
    const zone = refs.trapZones[i]
    if (zone) {
      zone.visible = look === 'warning' || look === 'active'
      zone.material.opacity = look === 'active' ? 0.4 : 0.15
    }
  })
}
