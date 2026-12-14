import { AnimationMixer, Group, LoopOnce, LoopRepeat, Mesh, Sphere, Vector3 } from 'three'
import type { AnimationAction, Material, MeshLambertMaterial, Object3D, SkinnedMesh } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GUARDIANS, TICK_RATE, UNIT } from '@pylfaur/sim'
import type { Guardian, GuardianKind } from '@pylfaur/sim'
import type { GameModel } from './game-models.ts'
import { HERO_SCALE, RUN_GROUND_SPEED } from './hero-view.ts'

// Les gardiens sont à l'échelle des héros ; le bouclier est un peu plus grand, le chef nettement.
export const GUARDIAN_SCALE = HERO_SCALE
const MODEL_HEIGHT: Record<GuardianKind, number> = { soldier: 1.24, bowman: 1.24, priest: 1.24, darkmage: 1.24, shield: 1.29, chief: 1.43 }
export const guardianHeight = (kind: GuardianKind): number => MODEL_HEIGHT[kind] * GUARDIAN_SCALE

const FADE_SECONDS = 0.15
const TURN_RATE = 10
// Mort : le temps de tomber et de rester à terre, puis le corps s'enfonce dans le sol avant de disparaître.
export const DEATH_LIE_SECONDS = 3.2
const DEATH_SINK_SECONDS = 0.7
const SINK_DEPTH = 0.4

type Segment = readonly [from: number, to: number, seconds: number]
// Passage joué de chaque attaque et sa durée à l'écran : le coup (ou le tir) tombe juste après le tick où la simulation
// l'applique, et le geste tient dans la recharge du gardien.
const ATTACK: Record<GuardianKind, Segment> = {
  soldier: [0.1, 1.4, 0.9],
  shield: [0.15, 0.83, 0.6],
  bowman: [0.6, 1.33, 0.75],
  priest: [0.4, 1.46, 1.0],
  darkmage: [0.55, 1.46, 0.85],
  chief: [0.3, 2.0, 1.5],
}
const HURT: Segment = [0, 0.33, 0.33]

export type GuardianClip = 'idle' | 'move' | 'attack' | 'hurt' | 'death'

// Ce que montre un gardien vivant, d'après la simulation : son dernier coup donné, le dernier reçu, sinon il marche ou attend.
export function guardianClip(kind: GuardianKind, g: Guardian, tick: number, moving: boolean, alpha = 0): { clip: GuardianClip; time?: number } {
  if (g.hp <= 0) return { clip: 'death' }
  const since = (at: number) => (tick - 1 - at + alpha) / TICK_RATE
  const [from, to, seconds] = ATTACK[kind]
  if (g.actTick >= 0 && since(g.actTick) >= 0 && since(g.actTick) < seconds) {
    return { clip: 'attack', time: from + ((to - from) * since(g.actTick)) / seconds }
  }
  if (g.hitTick >= 0 && since(g.hitTick) >= 0 && since(g.hitTick) < HURT[2]) return { clip: 'hurt', time: HURT[0] + since(g.hitTick) }
  return { clip: moving ? 'move' : 'idle' }
}

// Copie pour une scène : squelette propre, et une peinture à lui pour l'éclat blanc quand il est touché.
function instantiate(model: GameModel): { root: Object3D; paint: MeshLambertMaterial[] } {
  const root = clone(model.root)
  const paint: MeshLambertMaterial[] = []
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const material = object.material as Material
    if (material.name === 'paint') {
      const own = (material as MeshLambertMaterial).clone()
      object.material = own
      paint.push(own)
    }
    // Une boule assez grande pour toutes ses poses : un gardien hors de l'écran n'est pas dessiné.
    const skinned = object as SkinnedMesh
    if (skinned.isSkinnedMesh) skinned.boundingSphere = new Sphere(new Vector3(0, 0.7, 0), 1.3)
  })
  return { root, paint }
}

// Un gardien animé dans une scène. La scène place `anchor` ; la figure interpole sa position d'un tick à l'autre.
export class GuardianFigure {
  readonly anchor = new Group()
  private readonly body: Object3D
  private readonly paint: MeshLambertMaterial[]
  private readonly mixer: AnimationMixer
  private readonly actions = new Map<GuardianClip, AnimationAction>()
  private current: GuardianClip | null = null
  private yaw = 0
  private turned = false
  private seenTick = -1
  private last = { x: 0, y: 0 }
  private now = { x: 0, y: 0 }
  private moving = false
  private dead = 0

  constructor(
    readonly kind: GuardianKind,
    model: GameModel,
  ) {
    const { root, paint } = instantiate(model)
    this.body = root
    this.paint = paint
    this.body.scale.setScalar(GUARDIAN_SCALE)
    this.anchor.add(this.body)
    this.mixer = new AnimationMixer(this.body)
    for (const clip of model.clips) {
      const name = clip.name as GuardianClip
      const action = this.mixer.clipAction(clip)
      if (name === 'death') {
        action.setLoop(LoopOnce, 1)
        action.clampWhenFinished = true
      } else action.setLoop(LoopRepeat, Infinity)
      if (name === 'attack' || name === 'hurt') action.timeScale = 0
      this.actions.set(name, action)
    }
  }

  get clip(): GuardianClip | null {
    return this.current
  }

  get facing(): number {
    return this.yaw
  }

  // `hero` : position du héros (unités de la simulation) ; `animate` faux : pose figée (gardien loin de l'écran).
  update(g: Guardian, tick: number, alpha: number, hero: { x: number; y: number }, seconds: number, animate = true): void {
    if (tick !== this.seenTick) {
      // Nouveau tick : on garde la position d'avant pour interpoler, et on note s'il a bougé.
      this.last = this.seenTick < 0 || tick < this.seenTick ? { x: g.x, y: g.y } : this.now
      this.now = { x: g.x, y: g.y }
      this.moving = this.last.x !== g.x || this.last.y !== g.y
      this.seenTick = tick
    }
    const x = this.last.x + (this.now.x - this.last.x) * alpha
    const y = this.last.y + (this.now.y - this.last.y) * alpha
    this.anchor.position.set(x / UNIT, 0, y / UNIT)

    const shown = guardianClip(this.kind, g, tick, this.moving, alpha)
    this.dead = g.hp > 0 ? 0 : this.dead + seconds
    this.play(shown.clip, seconds)
    const action = this.actions.get(shown.clip)
    if (action && shown.time !== undefined) action.time = shown.time
    const move = this.actions.get('move')
    if (move) move.timeScale = Math.max(0.5, Math.min(2, (GUARDIANS[this.kind].speed * TICK_RATE) / UNIT / GUARDIAN_SCALE / RUN_GROUND_SPEED))

    // Il fait face au héros une fois alerté, sinon il regarde où il va.
    if (g.hp > 0) {
      const dx = g.alerted ? hero.x - g.x : this.now.x - this.last.x
      const dy = g.alerted ? hero.y - g.y : this.now.y - this.last.y
      if (dx !== 0 || dy !== 0) this.turn(Math.atan2(dx, dy), seconds)
    }

    // Touché : un éclat blanc, comme les formes simples.
    const flash = g.hp > 0 && g.hitTick >= 0 && tick - g.hitTick < 3
    for (const material of this.paint) material.emissive.setScalar(flash ? 0.6 : 0)

    // À terre un moment, puis il s'enfonce dans le sol et disparaît.
    const sinking = Math.max(0, this.dead - DEATH_LIE_SECONDS) / DEATH_SINK_SECONDS
    this.anchor.position.y = -SINK_DEPTH * Math.min(1, sinking)
    this.anchor.visible = sinking < 1
    if (animate || seconds === 0) this.mixer.update(animate ? seconds : 0)
  }

  // Hors d'un raid (éditeur en 3D) : il attend sur place, tourné vers le sud de la grille.
  idleAt(x: number, z: number, seconds: number): void {
    this.anchor.position.set(x, 0, z)
    this.anchor.visible = true
    this.body.rotation.y = 0
    for (const material of this.paint) material.emissive.setScalar(0)
    this.play('idle', seconds)
    this.mixer.update(seconds)
  }

  private play(clip: GuardianClip, seconds: number): void {
    if (clip === this.current) return
    const next = this.actions.get(clip)
    if (!next) return
    const previous = this.current ? this.actions.get(this.current) : undefined
    next.reset().play()
    // En pause (saut dans un replay), aucun fondu ne pourrait avancer : le changement est immédiat.
    if (previous && seconds > 0) next.crossFadeFrom(previous, FADE_SECONDS, false)
    else previous?.stop()
    this.current = clip
  }

  private turn(target: number, seconds: number): void {
    if (!this.turned) {
      this.yaw = target
      this.turned = true
    } else {
      const gap = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw))
      this.yaw += gap * (1 - Math.exp(-TURN_RATE * seconds))
    }
    this.body.rotation.y = this.yaw
  }

  dispose(): void {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.body)
    for (const material of this.paint) material.dispose()
  }
}
