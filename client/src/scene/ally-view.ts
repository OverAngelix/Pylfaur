import { AnimationMixer, Group, LoopOnce, LoopRepeat } from 'three'
import type { AnimationAction, Object3D } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { TICK_RATE, UNIT } from '@pylfaur/sim'
import type { Ally } from '@pylfaur/sim'
import type { GameModel } from './game-models.ts'

// La Sentinelle de l'Éveil des sentinelles : un petit automate de béton, animé d'après l'état de la simulation (rendu seulement).
export type AllyClip = 'idle' | 'move' | 'attack'

const SPAWN_SECONDS = 0.4
const SPAWN_DEPTH = 0.35
// Les dernières secondes : elle s'enfonce dans le sol avant de disparaître.
const SINK_TICKS = TICK_RATE * 0.5
const SINK_DEPTH = 0.4
const ATTACK_SECONDS = 0.5
const FADE_SECONDS = 0.12
const FOLLOW = 18
const TURN_RATE = 14
const SNAP_DISTANCE = 1.5
const HALO_TURN = 0.7
const ARRIVED = 0.03

export function allyClip(attacking: boolean, moving: boolean): AllyClip {
  return attacking ? 'attack' : moving ? 'move' : 'idle'
}

// Hauteur de la Sentinelle pendant son apparition et sa disparition : 0 au sol, négatif enfoncée.
export function allyDepth(age: number, ticks: number): number {
  const rise = Math.min(1, age / SPAWN_SECONDS)
  const sink = ticks < SINK_TICKS ? 1 - Math.max(0, ticks) / SINK_TICKS : 0
  return -SPAWN_DEPTH * (1 - rise) * (1 - rise) - SINK_DEPTH * sink
}

export class AllyFigure {
  readonly anchor = new Group()
  private readonly body: Object3D
  private readonly halo: Object3D | undefined
  private readonly mixer: AnimationMixer
  private readonly actions = new Map<AllyClip, AnimationAction>()
  private current: AllyClip | null = null
  private at: { x: number; z: number } | null = null
  private yaw = 0
  private age = 0
  private cooldown = 0
  private attackLeft = 0

  constructor(model: GameModel) {
    this.anchor.name = 'fx-ally'
    this.body = clone(model.root)
    this.anchor.add(this.body)
    this.halo = this.body.getObjectByName('halo')
    this.mixer = new AnimationMixer(this.body)
    for (const clip of model.clips) {
      const name = clip.name as AllyClip
      const action = this.mixer.clipAction(clip)
      action.setLoop(name === 'attack' ? LoopOnce : LoopRepeat, Infinity)
      action.clampWhenFinished = name === 'attack'
      this.actions.set(name, action)
    }
    this.anchor.visible = false
  }

  get clip(): AllyClip | null {
    return this.current
  }

  get facing(): number {
    return this.yaw
  }

  hide(): void {
    this.anchor.visible = false
    this.at = null
    this.age = 0
    this.cooldown = 0
    this.attackLeft = 0
  }

  // `foe` : le gardien le plus proche (unités de la simulation), vers qui elle se tourne quand elle frappe.
  show(ally: Ally, foe: { x: number; y: number } | null, seconds: number): void {
    const goal = { x: ally.x / UNIT, z: ally.y / UNIT }
    if (!this.at || Math.hypot(goal.x - this.at.x, goal.z - this.at.z) > SNAP_DISTANCE) this.at = { ...goal }
    this.anchor.visible = true
    this.age += seconds

    const dx = goal.x - this.at.x
    const dz = goal.z - this.at.z
    const moving = Math.hypot(dx, dz) > ARRIVED
    const follow = 1 - Math.exp(-FOLLOW * seconds)
    this.at.x += dx * follow
    this.at.z += dz * follow

    // Un coup donné remet sa recharge à son maximum.
    const struck = ally.cooldown > this.cooldown
    this.cooldown = ally.cooldown
    if (struck) this.attackLeft = ATTACK_SECONDS
    else this.attackLeft = Math.max(0, this.attackLeft - seconds)

    const attacking = this.attackLeft > 0
    if (attacking && foe) this.turn(Math.atan2(foe.x / UNIT - this.at.x, foe.y / UNIT - this.at.z), seconds)
    else if (moving) this.turn(Math.atan2(dx, dz), seconds)

    this.anchor.position.set(this.at.x, allyDepth(this.age, ally.ticks), this.at.z)
    this.play(allyClip(attacking, moving), struck, seconds)
    this.mixer.update(seconds)
    if (this.halo) this.halo.rotation.z += HALO_TURN * seconds
  }

  private play(clip: AllyClip, restart: boolean, seconds: number): void {
    const next = this.actions.get(clip)
    if (!next || (clip === this.current && !restart)) return
    const previous = this.current ? this.actions.get(this.current) : undefined
    next.reset().play()
    if (previous && previous !== next && seconds > 0) next.crossFadeFrom(previous, FADE_SECONDS, false)
    else if (previous && previous !== next) previous.stop()
    this.current = clip
  }

  private turn(target: number, seconds: number): void {
    const gap = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw))
    this.yaw += gap * (1 - Math.exp(-TURN_RATE * seconds))
    this.body.rotation.y = this.yaw
  }

  dispose(): void {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.body)
  }
}
