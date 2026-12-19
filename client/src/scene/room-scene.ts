import {
  AmbientLight, BoxGeometry, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, RingGeometry, Scene, SphereGeometry, Sprite, SpriteMaterial,
} from 'three'
import type { Object3D } from 'three'
import { GUARDIANS, TRAPS, UNIT, bladeCenter } from '@pylfaur/sim'
import type { GuardianKind, HeroId, RaidState, Room, Trap } from '@pylfaur/sim'
import { GAME_MOOD, guardianModelId } from './game-models.ts'
import type { ModelSet } from './game-models.ts'
import { GUARDIAN_STYLE, guardianGeometry } from './guardian-style.ts'
import { GuardianFigure, guardianHeight } from './guardian-view.ts'
import { instantiateHero } from './hero-models.ts'
import type { HeroModel } from './hero-models.ts'
import { HeroView, blinkOrigin } from './hero-view.ts'
import { createRoomFog } from './room-fog.ts'
import type { RoomFog } from './room-fog.ts'
import { createFogView, updateFogView } from './room-fog-view.ts'
import type { FogView } from './room-fog-view.ts'
import { buildModelRoom } from './room-models.ts'
import type { ModelRoom } from './room-models.ts'
import { TRAP_STYLE } from './trap-style.ts'
import { createProjectile, disposeProjectile, styleProjectile } from './projectiles.ts'
import type { Projectile, ProjectileShape } from './projectiles.ts'
import { GUARDIAN_LAYER, GUARDIAN_NEAR, HERO_LAYER, setLayer } from './silhouette.ts'
import { poseTrap } from './trap-views.ts'
import type { TrapLook } from './trap-views.ts'

// Monde du rendu : 1 case = 1 unité Three.js, x vers la droite, z vers le bas de l'écran (y de la simulation).
export type { TrapLook }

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
  // Éditeur : teinte du sol de chaque salle et de la salle désignée.
  slotTint: [0x4a5566, 0x56515f, 0x4d5a52, 0x5a5649],
  slotFocus: 0x5f6f96,
  ghostAdd: 0x4ca36a,
  ghostMove: 0x4a7fd0,
  guardianHit: 0xffffff,
  // Barre de vie et marque d'alerte au-dessus des gardiens.
  hpBack: 0x000000,
  hpFill: 0xe04a4a,
  alert: 0xffe14d,
  // Projectiles, de la couleur de leur tireur : flèche d'un archer gardien (rouge, comme sa corde), sort du mage noir,
  // flèche du héros archer, trait du mage, boule de feu.
  guardianArrow: 0xff4a3a,
  guardianSpell: 0xe070ff,
  heroArrow: 0x7dffa8,
  heroBolt: 0xc99bff,
  fireball: 0xff7a1a,
}

// Vitesse d'affichage des tirs du héros, en unités par tick : la flèche vole vite, la boule de feu plus lentement.
export const SHOT_SPEED = { archer: 550, mage: 380, fireball: 400 } as const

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

export interface GuardianView {
  kind: GuardianKind
  // Montré en silhouette à travers les murs (il est près du héros).
  xray?: boolean
  // Forme simple ; cachée quand le gardien a son modèle animé (`figure`).
  body: Mesh<BufferGeometry, MeshLambertMaterial>
  figure: GuardianFigure | null
  barBack: Sprite
  barFill: Sprite
  // Point d'exclamation au-dessus de la tête une fois alerté.
  alert: Group
}

export interface SceneRefs {
  scene: Scene
  guardians: GuardianView[]
  // Projectiles des gardiens : un maillage réutilisé par projectile en vol.
  projectiles: Projectile[]
  // Tir de l'attaque du héros (flèche ou trait magique) et boule de feu en vol.
  shot: { arrow: Projectile; bolt: Projectile }
  fireball: Projectile
  // Placé à la position du héros : la caméra et les effets le suivent. Il porte le héros animé, ou le cylindre de
  // secours tant que son modèle manque.
  hero: Group
  heroBody: Mesh<CylinderGeometry, MeshLambertMaterial> | null
  heroView: HeroView | null
  treasure: Object3D
  barricades: Object3D[]
  // Décor en modèles 3D ; null avec les formes simples (modèles non chargés).
  models: ModelRoom | null
  traps: Mesh<BoxGeometry, MeshLambertMaterial>[]
  // Voile de la zone du brasier (null pour les autres pièges).
  trapZones: (Mesh<PlaneGeometry, MeshBasicMaterial> | null)[]
  room: Room
  // Anneau de la barrière d'énergie et éclat de la dernière compétence (rendu seulement).
  barrier: Mesh<RingGeometry, MeshBasicMaterial>
  flash: Mesh<RingGeometry, MeshBasicMaterial>
  walls: InstancedMesh
  floor: InstancedMesh
  // Brouillard par salle : null quand le château n'a pas de salles (anciens plans).
  fog: RoomFog | null
  fogView: FogView | null
  // Tir dans le vide (aucune cible à portée) : rien dans la simulation, on le dessine quand même. Retenu au premier
  // passage pour que la flèche garde son départ.
  missedShot: { start: number; fromX: number; fromY: number; toX: number; toY: number } | null
}

export function toWorld(units: number): number {
  return units / UNIT
}

// Murs, sol, trésor et barricades en formes simples.
function buildPlainDecor(scene: Scene, room: Room) {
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
  return { walls, floor, treasure, barricades }
}

export function buildRoomScene(room: Room, heroId: HeroId = 'sword', modelSet: ModelSet | null = null, heroModel: HeroModel | null = null): SceneRefs {
  const scene = new Scene()
  scene.background = new Color(modelSet ? GAME_MOOD.background : COLORS.background)
  scene.add(new AmbientLight(modelSet ? GAME_MOOD.ambient.color : 0xffffff, modelSet ? GAME_MOOD.ambient.intensity : 1.4))
  const sun = new DirectionalLight(modelSet ? GAME_MOOD.sun.color : 0xffffff, modelSet ? GAME_MOOD.sun.intensity : 2.2)
  sun.position.set(room.width * 0.3, 12, room.height * 1.2)
  scene.add(sun)

  const models = modelSet ? buildModelRoom(scene, room, modelSet) : null
  const { walls, floor, treasure, barricades } = models ?? buildPlainDecor(scene, room)

  const trapZones: SceneRefs['trapZones'] = []
  const traps: SceneRefs['traps'] = []
  for (const t of room.traps) {
    if (!models) {
      const style = TRAP_STYLE[t.kind]
      const mesh = new Mesh(new BoxGeometry(...style.size), new MeshLambertMaterial({ color: style.color }))
      mesh.position.set(t.x + 0.5, style.size[1] / 2, t.y + 0.5)
      scene.add(mesh)
      traps.push(mesh)
    }
    if (t.kind === 'fire') {
      const zone = new Mesh(
        new PlaneGeometry(2 * TRAPS.fire.area + 1, 2 * TRAPS.fire.area + 1),
        new MeshBasicMaterial({ color: COLORS.fireZone, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false }),
      )
      zone.rotation.x = -Math.PI / 2
      zone.position.set(t.x + 0.5, models ? 0.09 : 0.07, t.y + 0.5)
      zone.visible = false
      scene.add(zone)
      trapZones.push(zone)
    } else trapZones.push(null)
  }

  const guardians = room.guardians.map((g): GuardianView => {
    const style = GUARDIAN_STYLE[g.kind]
    const body = new Mesh(guardianGeometry(g.kind), new MeshLambertMaterial({ color: style.color }))
    body.position.set(g.x + 0.5, style.height / 2, g.y + 0.5)
    scene.add(body)
    const bar = (color: number): Sprite => {
      const sprite = new Sprite(new SpriteMaterial({ color, depthTest: false }))
      sprite.center.set(0, 0.5)
      sprite.renderOrder = 10
      scene.add(sprite)
      return sprite
    }
    const barBack = bar(COLORS.hpBack)
    const barFill = bar(COLORS.hpFill)
    const alert = new Group()
    const mark = new MeshBasicMaterial({ color: COLORS.alert })
    const stem = new Mesh(new BoxGeometry(0.09, 0.24, 0.09), mark)
    const dot = new Mesh(new BoxGeometry(0.09, 0.09, 0.09), mark)
    stem.position.y = 0.14
    dot.position.y = -0.06
    alert.add(stem, dot)
    alert.visible = false
    scene.add(alert)
    let figure: GuardianFigure | null = null
    if (modelSet) {
      figure = new GuardianFigure(g.kind, modelSet[guardianModelId(g.kind)])
      figure.anchor.position.set(g.x + 0.5, 0, g.y + 0.5)
      scene.add(figure.anchor)
      body.visible = false
    }
    return { kind: g.kind, body, figure, barBack, barFill, alert }
  })

  const projectile = (shape: ProjectileShape, color: number, radius?: number): Projectile => {
    const mesh = createProjectile(shape, color, radius)
    mesh.visible = false
    scene.add(mesh)
    return mesh
  }
  const shot = {
    arrow: projectile('arrow', COLORS.heroArrow),
    bolt: projectile('orb', COLORS.heroBolt),
  }
  const fireball = projectile('orb', COLORS.fireball, 0.22)

  const hero = new Group()
  scene.add(hero)
  const heroBody = new Mesh(new CylinderGeometry(0.3, 0.3, 0.7, 20), new MeshLambertMaterial({ color: COLORS.hero[heroId] }))
  heroBody.position.y = 0.35
  hero.add(heroBody)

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

  const refs: SceneRefs = {
    scene, guardians, projectiles: [], shot, fireball, hero, heroBody, heroView: null, treasure, barricades, models, traps, trapZones, room,
    barrier, flash, walls, floor, fog: null, fogView: null, missedShot: null,
  }
  refs.fog = createRoomFog(room)
  if (refs.fog) refs.fogView = createFogView(scene, refs.fog)
  if (heroModel) attachHeroModel(refs, heroModel)
  return refs
}

// Remplace le cylindre par le héros animé, à la construction ou dès que son modèle arrive pendant la partie.
export function attachHeroModel(refs: SceneRefs, model: HeroModel): void {
  if (refs.heroView) return
  if (refs.heroBody) {
    refs.hero.remove(refs.heroBody)
    refs.heroBody.geometry.dispose()
    refs.heroBody.material.dispose()
    refs.heroBody = null
  }
  refs.heroView = new HeroView(refs.hero, instantiateHero(model))
}

// Aligne la scène sur l'état de la simulation. `alpha` (0 à 1) place le héros entre le tick précédent et le courant ;
// `seconds` est le temps de jeu écoulé depuis l'image précédente (0 en pause), pour les animations.
export function updateRoomScene(refs: SceneRefs, state: RaidState, prev: { x: number; y: number }, alpha: number, seconds = 0): void {
  const { hero } = state
  refs.fog?.visitAt(hero.x, hero.y, state.tick)
  // Éclair du héros animé : il disparaît d'abord là où il était, la simulation l'a déjà déplacé.
  const origin = refs.heroView ? blinkOrigin(state, alpha) : null
  refs.hero.position.x = toWorld(origin ? origin.x : prev.x + (hero.x - prev.x) * alpha)
  refs.hero.position.z = toWorld(origin ? origin.y : prev.y + (hero.y - prev.y) * alpha)

  const def = state.def
  if (refs.heroBody) {
    const attacking = hero.attackCooldown > def.attack.cooldown - 4
    const guarded = hero.invulnTicks > 0 && hero.invulnFromSkill
    const hurt = hero.invulnTicks > 0 && !hero.invulnFromSkill && state.tick % 4 < 2
    const color = attacking ? COLORS.heroAttack : guarded ? COLORS.heroGuard : hurt ? COLORS.heroHurt : COLORS.hero[state.heroId]
    refs.heroBody.material.color.setHex(color)
  }
  refs.heroView?.update(state, prev, seconds, alpha)
  // Le personnage (son modèle, qui peut arriver en cours de partie, sinon le cylindre) est dessiné en silhouette quand un mur le cache ;
  // pas le cercle d'ombre à ses pieds, qui est dans le même groupe.
  const figure = refs.heroView?.body ?? refs.heroBody
  if (figure) setLayer(figure, HERO_LAYER, true)

  // Barrière d'énergie : un anneau autour du héros tant qu'elle tient.
  refs.barrier.visible = hero.barrier > 0
  refs.barrier.position.x = refs.hero.position.x
  refs.barrier.position.z = refs.hero.position.z
  refs.barrier.scale.setScalar(0.65)

  // Éclat de la dernière compétence : un disque qui s'estompe, au rayon de l'effet.
  // La boule de feu part d'abord vers sa cible : l'éclat n'apparaît qu'à l'arrivée.
  const skill = hero.fxSkill > 0 ? def.skills[hero.fxSkill - 1] : undefined
  const fireballFlight =
    skill?.effect.type === 'fireball' ? Math.ceil(Math.hypot(hero.fxX - hero.fxFromX, hero.fxY - hero.fxFromY) / SHOT_SPEED.fireball) : 0
  // La salve touche à la décoche, au bout de sa charge : l'éclat attend aussi.
  const charge = skill?.effect.type === 'volley' ? skill.effect.root : 0
  const age = state.tick - hero.fxTick - fireballFlight - charge
  refs.flash.visible = !!skill && hero.fxTick >= 0 && age >= 0 && age < SKILL_FLASH_TICKS
  if (skill && refs.flash.visible) {
    refs.flash.position.x = toWorld(hero.fxX)
    refs.flash.position.z = toWorld(hero.fxY)
    refs.flash.scale.setScalar(Math.max(0.3, toWorld(skill.fxRadius)))
    refs.flash.material.opacity = 0.5 * (1 - age / SKILL_FLASH_TICKS)
  }

  if (refs.models) updateModelDecor(refs, refs.models, state)
  else updatePlainDecor(refs, state)
  refs.treasure.visible = !hiddenCell(refs, state.tick, refs.room.treasure)

  updateShots(refs, state, alpha)
  updateGuardians(refs, state, alpha, seconds)
}

// Au-delà de cette distance au héros (en cases), un gardien garde sa pose : la caméra ne le montre pas. Les petits
// châteaux s'animent en entier (vue d'ensemble du replay).
const ANIMATED_RADIUS = 12
const ALWAYS_ANIMATED = 12

// La case est-elle dans une salle que le héros n'a pas encore découverte ? Le brouillard la recouvre : gardiens, pièges et barricades se
// devinent à travers, mais le trésor, les barres de vie, les alertes, les silhouettes et le voile du brasier ne sont pas dessinés.
function hiddenCell(refs: SceneRefs, tick: number, cell: { x: number; y: number } | undefined): boolean {
  return !!cell && !!refs.fog && refs.fog.isHiddenCell(cell.x, cell.y, tick)
}

// Le brouillard des salles cachées (fondu et mouvement) : à appeler après updateRoomScene. `seconds` est le temps écoulé (0 en pause), `instant` supprime le fondu et le mouvement.
export function updateRoomFog(refs: SceneRefs, tick: number, seconds: number, instant: boolean): void {
  if (refs.fog && refs.fogView) updateFogView(refs.fogView, refs.fog, tick, seconds, instant)
}

// Le voile du brasier annonce sa zone avant de s'allumer, puis la remplit.
function updateTrapZone(refs: SceneRefs, index: number, look: TrapLook, hidden: boolean): void {
  const zone = refs.trapZones[index]
  if (!zone) return
  zone.visible = !hidden && (look === 'warning' || look === 'active')
  zone.material.opacity = look === 'active' ? (refs.models ? 0.28 : 0.4) : 0.15
}

function updatePlainDecor(refs: SceneRefs, state: RaidState): void {
  state.barricades.forEach((b, i) => {
    const mesh = refs.barricades[i] as Mesh | undefined
    if (!mesh) return
    mesh.visible = b.hp > 0
    mesh.scale.y = b.hp === 1 ? 0.6 : 1
    ;(mesh.material as MeshLambertMaterial).color.setHex(b.hp === 1 ? COLORS.barricadeDamaged : COLORS.barricade)
  })

  state.traps.forEach((t, i) => {
    const mesh = refs.traps[i]
    if (!mesh) return
    const look = trapLook(t, state.tick)
    const hidden = hiddenCell(refs, state.tick, refs.room.traps[i])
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
    updateTrapZone(refs, i, look, hidden)
  })
}

function updateModelDecor(refs: SceneRefs, models: ModelRoom, state: RaidState): void {
  models.won = state.status === 'won'
  state.barricades.forEach((b, i) => {
    const group = models.barricades[i]
    if (!group) return
    group.visible = b.hp > 0
    const [intact, broken] = group.children
    intact!.visible = b.hp > 1
    broken!.visible = b.hp === 1
  })
  state.traps.forEach((t, i) => {
    const view = models.traps[i]
    if (!view) return
    const look = trapLook(t, state.tick)
    let offset = { x: 0, z: 0 }
    if (t.kind === 'blade-h' || t.kind === 'blade-v') {
      const c = bladeCenter(refs.room, t, state.tick)
      offset = { x: toWorld(c.x) - (t.x + 0.5), z: toWorld(c.y) - (t.y + 0.5) }
    }
    poseTrap(view, { look, tick: state.tick, offset, spent: t.spent })
    const hidden = hiddenCell(refs, state.tick, refs.room.traps[i])
    updateTrapZone(refs, i, look, hidden)
  })
}

// Libère ce que la scène a envoyé à la carte graphique : les modèles, gardés en mémoire, serviront à la suivante.
export function disposeRoomScene(refs: SceneRefs): void {
  for (const projectile of [refs.shot.arrow, refs.shot.bolt, refs.fireball, ...refs.projectiles]) disposeProjectile(projectile)
  refs.heroView?.dispose()
  for (const view of refs.guardians) view.figure?.dispose()
  refs.scene.traverse((object) => {
    if (object instanceof InstancedMesh) object.dispose()
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    for (const material of [object.material].flat()) material.dispose()
  })
}

// Place un mouvement rectiligne : de (fromX, fromY) vers (toX, toY), `age` ticks après le départ à `speed` unités par tick.
// Renvoie la position en cases et l'angle, ou null si le projectile est arrivé (ou pas encore parti).
function flight(fromX: number, fromY: number, toX: number, toY: number, age: number, speed: number): { x: number; z: number; angle: number } | null {
  const distance = Math.hypot(toX - fromX, toY - fromY)
  if (age < 0 || distance === 0 || age * speed >= distance) return null
  const t = (age * speed) / distance
  return { x: toWorld(fromX + (toX - fromX) * t), z: toWorld(fromY + (toY - fromY) * t), angle: -Math.atan2(toY - fromY, toX - fromX) }
}

// Tirs visibles du héros : la flèche de l'archer, le trait du mage, la boule de feu. Les dégâts sont déjà posés par la simulation ;
// ici on ne fait que montrer le projectile qui part.
function updateShots(refs: SceneRefs, state: RaidState, alpha: number): void {
  const { hero } = state
  const ranged = state.heroId === 'archer' || state.heroId === 'mage'
  const speed = SHOT_SPEED[state.heroId as 'archer' | 'mage']
  let attackShot =
    ranged && hero.shotTick >= 0 ? flight(hero.shotFromX, hero.shotFromY, hero.shotToX, hero.shotToY, state.tick - hero.shotTick + alpha, speed) : null
  const missed = ranged && !attackShot ? missedShot(refs, state) : null
  if (missed) attackShot = flight(missed.fromX, missed.fromY, missed.toX, missed.toY, state.tick - missed.start + alpha, speed)
  const mesh = state.heroId === 'archer' ? refs.shot.arrow : refs.shot.bolt
  refs.shot.arrow.visible = false
  refs.shot.bolt.visible = false
  if (attackShot) {
    mesh.visible = true
    mesh.position.set(attackShot.x, 0.5, attackShot.z)
    mesh.rotation.y = attackShot.angle
  }

  const skill = hero.fxSkill > 0 ? state.def.skills[hero.fxSkill - 1] : undefined
  const ball =
    skill?.effect.type === 'fireball' && hero.fxTick >= 0
      ? flight(hero.fxFromX, hero.fxFromY, hero.fxX, hero.fxY, state.tick - hero.fxTick + alpha, SHOT_SPEED.fireball)
      : null
  refs.fireball.visible = ball !== null
  if (ball) refs.fireball.position.set(ball.x, 0.5, ball.z)
}

// Tir sans cible : la simulation ne tire pas, mais le héros a fait le geste. Le trait part droit devant, jusqu'à sa
// portée ou au premier mur.
function missedShot(refs: SceneRefs, state: RaidState): SceneRefs['missedShot'] {
  const { hero } = state
  const def = state.def.attack
  if (hero.attackCooldown <= 0 || state.status !== 'running') return null
  const start = state.tick - 1 - (def.cooldown - hero.attackCooldown)
  if (hero.shotTick === start) return null
  if (refs.missedShot?.start === start) return refs.missedShot
  const length = Math.hypot(hero.faceX, hero.faceY)
  if (length === 0) return null
  const { room } = refs
  const stepX = (hero.faceX / length) * (UNIT / 10)
  const stepY = (hero.faceY / length) * (UNIT / 10)
  let x = hero.x
  let y = hero.y
  for (let travelled = 0; travelled < def.range; travelled += UNIT / 10) {
    const tx = Math.floor((x + stepX) / UNIT)
    const ty = Math.floor((y + stepY) / UNIT)
    if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height || room.walls[ty * room.width + tx]) break
    x += stepX
    y += stepY
  }
  refs.missedShot = { start, fromX: hero.x, fromY: hero.y, toX: x, toY: y }
  return refs.missedShot
}

function updateGuardians(refs: SceneRefs, state: RaidState, alpha: number, seconds: number): void {
  const everyone = state.guardians.length <= ALWAYS_ANIMATED
  state.guardians.forEach((g, i) => {
    const view = refs.guardians[i]
    if (view?.figure) {
      const near = Math.hypot(g.x - state.hero.x, g.y - state.hero.y) <= ANIMATED_RADIUS * UNIT
      view.figure.anchor.scale.setScalar(1)
      view.figure.update(g, state.tick, alpha, state.hero, seconds, everyone || near)
    }
    if (!view) return
    const hidden = !!refs.fog && refs.fog.isHiddenAt(g.x, g.y, state.tick)
    // Seul un gardien vivant et près du héros est montré à travers les murs : les autres restent à découvrir.
    const showThrough = g.hp > 0 && !hidden && Math.hypot(g.x - state.hero.x, g.y - state.hero.y) <= GUARDIAN_NEAR * UNIT
    if (view.xray !== showThrough) {
      setLayer(view.figure ? view.figure.anchor : view.body, GUARDIAN_LAYER, showThrough)
      view.xray = showThrough
    }
    const def = GUARDIANS[g.kind]
    const style = GUARDIAN_STYLE[g.kind]
    const alive = g.hp > 0
    view.body.visible = alive && !view.figure
    view.barBack.visible = alive && !hidden
    view.barFill.visible = alive && !hidden
    view.alert.visible = alive && !hidden && g.alerted
    if (!alive) return
    // Avec son modèle, la barre suit la position interpolée du gardien et se pose au-dessus de sa tête.
    const x = view.figure ? view.figure.anchor.position.x : toWorld(g.x)
    const z = view.figure ? view.figure.anchor.position.z : toWorld(g.y)
    const height = view.figure ? guardianHeight(g.kind) : style.height
    view.body.position.set(x, style.height / 2, z)
    // Touché : blanc un instant ; frappe ou tir : un petit gonflement.
    view.body.material.color.setHex(state.tick - g.hitTick < 3 ? COLORS.guardianHit : style.color)
    view.body.scale.setScalar(state.tick - g.actTick < 4 ? 1.2 : 1)
    const barWidth = 0.8
    const barY = height + 0.2
    view.barBack.position.set(x - barWidth / 2, barY, z)
    view.barBack.scale.set(barWidth, 0.11, 1)
    view.barFill.position.set(x - barWidth / 2, barY, z)
    view.barFill.scale.set(Math.max(0.001, (barWidth * g.hp) / def.hp), 0.07, 1)
    view.alert.position.set(x, height + 0.55, z)
  })

  // Projectiles des gardiens : on garde un maillage par projectile en vol et on cache les autres.
  while (refs.projectiles.length < state.projectiles.length) {
    const mesh = createProjectile('arrow', COLORS.guardianArrow)
    refs.scene.add(mesh)
    refs.projectiles.push(mesh)
  }
  refs.projectiles.forEach((mesh, i) => {
    const p = state.projectiles[i]
    mesh.visible = p !== undefined
    if (!p) return
    mesh.position.set(toWorld(p.x), 0.5, toWorld(p.y))
    mesh.rotation.y = -Math.atan2(p.vy, p.vx)
    // Flèche d'un archer, ou orbe du mage noir.
    const magic = p.affinity === 'magic'
    styleProjectile(mesh, magic ? 'orb' : 'arrow', magic ? COLORS.guardianSpell : COLORS.guardianArrow)
  })
}
