import {
  AnimationMixer, BufferAttribute, CircleGeometry, Color, LoopOnce, LoopRepeat, Mesh, MeshBasicMaterial, MeshLambertMaterial,
} from 'three'
import type { AnimationAction, Object3D } from 'three'
import { TICK_RATE, UNIT } from '@pylfaur/sim'
import type { RaidState } from '@pylfaur/sim'
import type { HeroModel } from './hero-models.ts'

// Taille du héros en cases (les murs font 0,86) ; les fichiers le dessinent plus grand pour le lecteur.
export const HERO_HEIGHT = 0.8
export const MODEL_HEIGHT = 1.24
export const HERO_SCALE = HERO_HEIGHT / MODEL_HEIGHT
// Vitesse du pied posé dans la course des bibliothèques, en unités du fichier par seconde : à cette vitesse de
// déplacement, les pieds ne glissent pas.
export const RUN_GROUND_SPEED = 4.3
const FADE_SECONDS = 0.15
// Vitesse à laquelle le héros se tourne vers sa direction (plus grand = plus vif).
const TURN_RATE = 14
const HURT_GLOW = new Color(0xff2a1a)

export const HERO_CLIPS = ['idle', 'run', 'attack', 'skill1', 'skill2', 'skill3', 'hurt', 'death', 'victory'] as const
export type HeroClip = (typeof HERO_CLIPS)[number]
const ONCE: readonly HeroClip[] = ['death', 'victory']

// Ce que montre le héros pour un état de la simulation.
export function heroClip(state: RaidState, moving: boolean): HeroClip {
  if (state.status === 'dead') return 'death'
  if (state.status === 'won') return 'victory'
  return moving && state.status === 'running' ? 'run' : 'idle'
}

// Direction du regard (simulation : x à droite, y vers le bas de l'écran) en angle autour de la verticale ; le
// modèle regarde vers +z.
export const facingAngle = (x: number, y: number): number => Math.atan2(x, y)

// Ombre ronde et douce : le jeu n'a pas d'ombres portées, elle pose le héros sur le sol.
function shadow(): Mesh {
  const geometry = new CircleGeometry(0.3, 24)
  const count = geometry.getAttribute('position').count
  const colors = new Float32Array(count * 4)
  // Le premier sommet est le centre du disque : sombre au centre, transparent au bord.
  colors[3] = 0.45
  geometry.setAttribute('color', new BufferAttribute(colors, 4))
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.02
  mesh.name = 'hero-shadow'
  return mesh
}

// Le héros animé dans une scène. `anchor` est placé par la scène à la position du héros ; la vue y ajoute le modèle
// (tourné et mis à l'échelle) et son ombre.
export class HeroView {
  readonly body: Object3D
  private readonly mixer: AnimationMixer
  private readonly actions = new Map<HeroClip, AnimationAction>()
  private readonly glowing: MeshLambertMaterial[] = []
  private current: HeroClip | null = null
  private yaw: number | null = null

  constructor(anchor: Object3D, model: HeroModel) {
    this.body = model.root
    this.body.scale.setScalar(HERO_SCALE)
    anchor.add(shadow(), this.body)
    this.mixer = new AnimationMixer(this.body)
    for (const clip of model.clips) {
      const name = clip.name as HeroClip
      if (!HERO_CLIPS.includes(name)) continue
      const action = this.mixer.clipAction(clip)
      if (ONCE.includes(name)) {
        action.setLoop(LoopOnce, 1)
        action.clampWhenFinished = true
      } else action.setLoop(LoopRepeat, Infinity)
      this.actions.set(name, action)
    }
    this.body.traverse((object) => {
      if (!(object instanceof Mesh)) return
      const material = object.material as MeshLambertMaterial
      if (material.isMeshLambertMaterial && !material.name.startsWith('glow:')) this.glowing.push(material)
    })
  }

  get clip(): HeroClip | null {
    return this.current
  }

  get facing(): number {
    return this.yaw ?? 0
  }

  // `prev` : position au tick précédent ; `seconds` : temps de jeu écoulé depuis la dernière image (0 en pause).
  update(state: RaidState, prev: { x: number; y: number }, seconds: number): void {
    const { hero } = state
    const step = Math.hypot(hero.x - prev.x, hero.y - prev.y)
    const clip = heroClip(state, step > 0)
    this.play(clip)
    const run = this.actions.get('run')
    if (run) run.timeScale = Math.max(0.6, Math.min(2.4, ((step * TICK_RATE) / UNIT / HERO_SCALE / RUN_GROUND_SPEED) || 1))

    if (hero.faceX !== 0 || hero.faceY !== 0) this.turn(facingAngle(hero.faceX, hero.faceY), seconds)

    // Touché : clignote en rouge pendant l'invulnérabilité qui suit le coup, comme le cylindre.
    const hurt = state.status === 'running' && hero.invulnTicks > 0 && !hero.invulnFromSkill && state.tick % 4 < 2
    for (const material of this.glowing) {
      if (hurt) material.emissive.copy(HURT_GLOW).multiplyScalar(0.55)
      else material.emissive.setScalar(0)
    }

    this.mixer.update(seconds)
  }

  private play(clip: HeroClip): void {
    if (clip === this.current) return
    const next = this.actions.get(clip)
    if (!next) return
    const previous = this.current ? this.actions.get(this.current) : undefined
    next.reset().play()
    if (previous) next.crossFadeFrom(previous, FADE_SECONDS, false)
    this.current = clip
  }

  private turn(target: number, seconds: number): void {
    if (this.yaw === null) this.yaw = target
    else {
      const gap = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw))
      this.yaw += gap * (1 - Math.exp(-TURN_RATE * seconds))
    }
    this.body.rotation.y = this.yaw
  }

  dispose(): void {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.body)
  }
}
