import {
  AnimationClip, AnimationMixer, BufferAttribute, CircleGeometry, Color, LoopOnce, LoopRepeat, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PropertyBinding,
} from 'three'
import type { AnimationAction, Object3D } from 'three'
import { HEROES, TICK_RATE, TRAP_INVULN_TICKS, UNIT } from '@pylfaur/sim'
import type { HeroId, RaidState } from '@pylfaur/sim'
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
// Un geste propre à chaque compétence à débloquer de l'archer, nommé comme elle ; les autres compétences jouent le clip de leur emplacement.
export const SKILL_CLIPS = ['retreat', 'camouflage', 'bind', 'thunder', 'huntertrap', 'poison', 'quake', 'deathblow', 'secondwind', 'bloodlust', 'fury', 'divine', 'frostnova', 'chainlightning', 'rift', 'dominate', 'sanctuary', 'timebreak'] as const
export type SkillClip = (typeof SKILL_CLIPS)[number]
export type HeroClip = (typeof HERO_CLIPS)[number] | SkillClip
type ActionClip = 'attack' | 'skill1' | 'skill2' | 'skill3' | 'hurt'
const isSkillClip = (id: string): id is SkillClip => (SKILL_CLIPS as readonly string[]).includes(id)

// Passages joués d'un clip : [début, fin] dans le clip (secondes), et leur durée à l'écran. Les clips des bibliothèques
// sont plus longs que les gestes du jeu (une attaque de l'épéiste se recharge en 0,4 s, son clip dure 1,5 s).
type Segment = readonly [from: number, to: number, seconds: number]
interface ActionTiming {
  segments: readonly Segment[]
  // En courant, seul le haut du corps joue l'action, les jambes continuent de courir.
  upper: boolean
}

// L'attaque se joue pendant la recharge : sa durée vient de la simulation.
const attackSeconds = (hero: HeroId) => HEROES[hero].attack.cooldown / TICK_RATE

// Éclair : la mage rétrécit sur place (le décalage visuel), puis regrossit à l'arrivée.
export const BLINK_VANISH_SECONDS = 0.2

const TIMINGS: Readonly<Record<HeroId, Readonly<Record<ActionClip, ActionTiming>>>> = {
  sword: {
    // Le coup seul : levée, frappe, lame en bas.
    attack: { segments: [[0.13, 0.8, attackSeconds('sword')]], upper: true },
    skill1: { segments: [[0, 1.4, 1.1]], upper: false },
    skill2: { segments: [[0, 1.23, 1.5]], upper: true },
    // Fond de garde, fente et retour.
    skill3: { segments: [[0.13, 1.57, 0.7]], upper: false },
    hurt: { segments: [[0, 0.33, 0.33]], upper: true },
  },
  archer: {
    // Corde déjà tirée : la décoche (image 20) tombe au tick du tir, quand la flèche part dans la simulation.
    attack: { segments: [[0.6, 1.33, attackSeconds('archer')]], upper: true },
    skill1: { segments: [[0, 1.47, 0.6]], upper: false },
    // Salve : une flèche bandée pendant la demi-seconde où la simulation le garde sur place, lâchée à 0,5 s.
    skill2: { segments: [[0, 0.9, 0.9]], upper: true },
    // À genoux, puis directement le relevé : le geste du milieu dure plusieurs secondes.
    skill3: { segments: [[0, 1, 0.7], [4.35, 5.2, 0.6]], upper: true },
    hurt: { segments: [[0, 0.33, 0.33]], upper: true },
  },
  mage: {
    // Boule déjà formée : elle part de la main (image 20) au moment du tir.
    attack: { segments: [[0.55, 1.6, attackSeconds('mage')]], upper: true },
    skill1: { segments: [[0.1, 1.33, 0.9]], upper: true },
    skill2: { segments: [[0, 0.57, BLINK_VANISH_SECONDS], [0.57, 2, 1.2]], upper: false },
    skill3: { segments: [[0, 2.07, 1.4]], upper: true },
    hurt: { segments: [[0, 0.33, 0.33]], upper: true },
  },
}

// Les gestes des compétences à débloquer. Ceux qui tirent démarrent près de la corde tendue : la flèche part presque aussitôt après l'appui.
const SKILL_TIMINGS: Readonly<Record<SkillClip, ActionTiming>> = {
  // Tir, puis bond en arrière sur la pointe des pieds.
  retreat: { segments: [[0.1, 0.87, 0.6]], upper: false },
  // Accroupi sous la capuche, puis relevé.
  camouflage: { segments: [[0, 1, 0.7]], upper: false },
  // Tir sec, l'arc s'abaisse.
  bind: { segments: [[0.1, 0.57, 0.4]], upper: true },
  // Longue visée déjà tendue, décoche (0,6 s dans le clip) et buste rejeté en arrière.
  thunder: { segments: [[0.45, 1.4, 0.9]], upper: true },
  // Penché vers le sol, puis le relevé.
  huntertrap: { segments: [[0, 1, 0.45], [2, 2.77, 0.35]], upper: true },
  // Trois tirs en éventail.
  poison: { segments: [[0.1, 0.93, 0.7]], upper: true },
  // Épéiste : une réception sur les deux pieds qui fait trembler le sol, une grande taille (le coup tombe vers 0,4 s), une gorgée qui soigne,
  // un cri de défi, une série de coups rapides, un poing levé qui appelle la lumière.
  quake: { segments: [[0, 1, 0.6]], upper: false },
  deathblow: { segments: [[0, 1.4, 0.9]], upper: true },
  secondwind: { segments: [[0, 1.33, 0.9]], upper: true },
  bloodlust: { segments: [[0, 1.5, 0.9]], upper: true },
  fury: { segments: [[0, 1.5, 0.9]], upper: true },
  divine: { segments: [[0.2, 1.4, 0.8]], upper: true },
  // Mage : les bras qui se lèvent (nova), le geste de lancer (chaîne), la main tendue qui tire (faille), la main qui saisit (emprise), à genoux (sanctuaire), le bras levé (brise-temps).
  frostnova: { segments: [[0, 0.53, 0.5]], upper: true },
  chainlightning: { segments: [[0, 0.5, 0.4]], upper: true },
  rift: { segments: [[0, 1.2, 0.9]], upper: true },
  dominate: { segments: [[0, 1.3, 0.9]], upper: true },
  sanctuary: { segments: [[0, 1.5, 1]], upper: true },
  timebreak: { segments: [[0, 1.5, 0.9]], upper: true },
}

const totalSeconds = (timing: ActionTiming) => timing.segments.reduce((sum, [, , seconds]) => sum + seconds, 0)

// Instant du clip à montrer `age` secondes après le début de l'action.
export function clipTime(timing: ActionTiming, age: number): number {
  let left = Math.max(0, age)
  for (const [from, to, seconds] of timing.segments) {
    if (left <= seconds) return from + ((to - from) * left) / seconds
    left -= seconds
  }
  const last = timing.segments.at(-1)!
  return last[1]
}

export type BodyPart = 'full' | 'upper' | 'lower'
export interface HeroLayer {
  clip: HeroClip
  // Clip à jouer si le modèle n'a pas celui-ci (un modèle d'avant les gestes des compétences).
  fallback?: HeroClip
  part: BodyPart
  // Instant imposé dans le clip (actions), ou absent pour une boucle qui avance avec le temps.
  time?: number
  // Tick de début de l'action : une nouvelle attaque repart de zéro en fondu, même si c'est le même clip.
  start?: number
}

interface ActiveAction {
  clip: ActionClip | SkillClip
  // Le clip de l'emplacement, quand la compétence a son propre geste.
  fallback?: ActionClip
  start: number
  age: number
}

// Emplacement de la compétence jouée (NaN pour une attaque ou un coup reçu) : celui du clip, ou de son clip de secours quand elle a son propre geste.
const actionSlot = (action: ActiveAction): number => Number((action.fallback ?? action.clip).slice(5))

// Action en cours d'après l'état de la simulation : compétence, sinon attaque, sinon coup reçu. `alpha` est la fraction
// du tick suivant déjà écoulée (le rendu est entre deux ticks).
export function currentAction(state: RaidState, alpha = 0): ActiveAction | null {
  const { hero } = state
  const timings = TIMINGS[state.heroId]
  // Après le tick où elle a lieu, la simulation a déjà avancé d'un tick.
  const since = (tick: number) => (state.tick - 1 - tick + alpha) / TICK_RATE
  if (hero.fxSkill > 0 && hero.fxTick >= 0) {
    const slot = `skill${hero.fxSkill}` as ActionClip
    const id = state.def.skills[hero.fxSkill - 1]?.id
    const own = id !== undefined && isSkillClip(id) ? id : null
    const age = since(hero.fxTick)
    if (age >= 0 && age < totalSeconds(own ? SKILL_TIMINGS[own] : timings[slot])) {
      return own ? { clip: own, fallback: slot, start: hero.fxTick, age } : { clip: slot, start: hero.fxTick, age }
    }
  }
  const cooldown = state.def.attack.cooldown
  if (hero.attackCooldown > 0) {
    const start = state.tick - 1 - (cooldown - hero.attackCooldown)
    return { clip: 'attack', start, age: since(start) }
  }
  if (hero.invulnTicks > 0 && !hero.invulnFromSkill) {
    const start = state.tick - 1 - (TRAP_INVULN_TICKS - hero.invulnTicks)
    const age = since(start)
    if (age < totalSeconds(timings.hurt)) return { clip: 'hurt', start, age }
  }
  return null
}

// Ce que montre le héros : une ou deux couches (en courant, les jambes courent et le haut du corps agit).
export function heroLayers(state: RaidState, moving: boolean, alpha = 0): HeroLayer[] {
  if (state.status === 'dead') return [{ clip: 'death', part: 'full' }]
  if (state.status === 'won') return [{ clip: 'victory', part: 'full' }]
  const running = moving && state.status === 'running'
  const action = state.status === 'running' ? currentAction(state, alpha) : null
  if (action) {
    const timing = isSkillClip(action.clip) ? SKILL_TIMINGS[action.clip] : TIMINGS[state.heroId][action.clip]
    const layer = { clip: action.clip, time: clipTime(timing, action.age), start: action.start, ...(action.fallback ? { fallback: action.fallback } : {}) }
    if (running && timing.upper) return [{ clip: 'run', part: 'lower' }, { ...layer, part: 'upper' }]
    return [{ ...layer, part: 'full' }]
  }
  return [{ clip: running ? 'run' : 'idle', part: 'full' }]
}

export function heroClip(state: RaidState, moving: boolean): HeroClip {
  return heroLayers(state, moving).at(-1)!.clip
}

// Éclair en cours, avant la disparition : la mage est encore dessinée à son point de départ.
export function blinkOrigin(state: RaidState, alpha = 0): { x: number; y: number } | null {
  const action = currentAction(state, alpha)
  if (!action || state.def.skills[actionSlot(action) - 1]?.effect.type !== 'blink') return null
  // La simulation note le point de départ de l'éclair comme point de l'effet.
  return action.age < BLINK_VANISH_SECONDS ? { x: state.hero.fxX, y: state.hero.fxY } : null
}

// Direction du regard (simulation : x à droite, y vers le bas de l'écran) en angle autour de la verticale ; le
// modèle regarde vers +z.
export const facingAngle = (x: number, y: number): number => Math.atan2(x, y)

// Où regarde le héros : vers sa cible quand il tire ou lance une boule de feu, sinon dans sa dernière direction.
export function heroFacing(state: RaidState, alpha = 0): number | null {
  const { hero } = state
  const action = currentAction(state, alpha)
  if (action?.clip === 'attack' && hero.shotTick === action.start && state.heroId !== 'sword') {
    return facingAngle(hero.shotToX - hero.shotFromX, hero.shotToY - hero.shotFromY)
  }
  const skill = action && action.clip !== 'attack' && action.clip !== 'hurt' ? state.def.skills[actionSlot(action) - 1] : undefined
  if (skill?.effect.type === 'fireball') return facingAngle(hero.fxX - hero.fxFromX, hero.fxY - hero.fxFromY)
  return hero.faceX !== 0 || hero.faceY !== 0 ? facingAngle(hero.faceX, hero.faceY) : null
}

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

// Os du haut du corps : la colonne et tout ce qu'elle porte (bras, tête, arme, boule).
export function upperBones(root: Object3D): Set<string> {
  const names = new Set<string>()
  root.getObjectByName('spine_01')?.traverse((object) => names.add(object.name))
  return names
}

export function partOf(clip: AnimationClip, part: BodyPart, upper: Set<string>): AnimationClip {
  if (part === 'full') return clip
  const tracks = clip.tracks.filter((track) => upper.has(PropertyBinding.parseTrackName(track.name).nodeName) === (part === 'upper'))
  return new AnimationClip(`${clip.name}:${part}`, clip.duration, tracks)
}

// Le héros animé dans une scène. `anchor` est placé par la scène à la position du héros ; la vue y ajoute le modèle
// (tourné et mis à l'échelle) et son ombre.
export class HeroView {
  readonly body: Object3D
  private readonly mixer: AnimationMixer
  private readonly clips = new Map<string, AnimationClip>()
  private readonly upper: Set<string>
  private readonly glowing: MeshLambertMaterial[] = []
  // Actions jouées, par couche : deux exemplaires de chaque action, pour fondre une attaque dans la suivante.
  private readonly actions = new Map<string, AnimationAction>()
  private active = new Map<string, AnimationAction>()
  private readonly instances = new Map<string, { start: number; copy: number }>()
  private layers: HeroLayer[] = []
  private yaw: number | null = null

  constructor(anchor: Object3D, model: HeroModel) {
    this.body = model.root
    this.body.scale.setScalar(HERO_SCALE)
    anchor.add(shadow(), this.body)
    this.mixer = new AnimationMixer(this.body)
    this.upper = upperBones(this.body)
    for (const clip of model.clips) this.clips.set(clip.name, clip)
    this.body.traverse((object) => {
      if (!(object instanceof Mesh)) return
      const material = object.material as MeshLambertMaterial
      if (material.isMeshLambertMaterial && !material.name.startsWith('glow:')) this.glowing.push(material)
    })
  }

  // Clip principal montré (celui du haut du corps quand il y en a deux).
  get clip(): HeroClip | null {
    return this.layers.at(-1)?.clip ?? null
  }

  get shown(): readonly HeroLayer[] {
    return this.layers
  }

  get facing(): number {
    return this.yaw ?? 0
  }

  // `prev` : position au tick précédent ; `alpha` : fraction du tick suivant ; `seconds` : temps de jeu écoulé depuis
  // la dernière image (0 en pause).
  update(state: RaidState, prev: { x: number; y: number }, seconds: number, alpha = 0): void {
    const { hero } = state
    const step = Math.hypot(hero.x - prev.x, hero.y - prev.y)
    this.show(heroLayers(state, step > 0, alpha), seconds)
    const speed = (step * TICK_RATE) / UNIT / HERO_SCALE / RUN_GROUND_SPEED
    for (const part of ['full', 'lower'] as const) {
      const run = this.actions.get(`run:${part}:0`)
      if (run) run.timeScale = Math.max(0.6, Math.min(2.4, speed || 1))
    }

    const facing = heroFacing(state, alpha)
    if (facing !== null) this.turn(facing, seconds)

    // Touché : clignote en rouge pendant l'invulnérabilité qui suit le coup, comme le cylindre.
    const hurt = state.status === 'running' && hero.invulnTicks > 0 && !hero.invulnFromSkill && state.tick % 4 < 2
    // Camouflé : le héros s'efface à moitié.
    const camouflaged = hero.camoTicks > 0
    for (const material of this.glowing) {
      if (hurt) material.emissive.copy(HURT_GLOW).multiplyScalar(0.4)
      else material.emissive.setScalar(0)
      material.transparent = camouflaged
      material.opacity = camouflaged ? 0.35 : 1
    }

    this.mixer.update(seconds)
  }

  private action(layer: HeroLayer): [key: string, action: AnimationAction] | null {
    // Une nouvelle action (autre tick de début) prend l'autre exemplaire : l'ancienne s'efface en fondu.
    const base = `${layer.clip}:${layer.part}`
    let copy = 0
    if (layer.start !== undefined) {
      const known = this.instances.get(base)
      copy = known && known.start !== layer.start ? 1 - known.copy : (known?.copy ?? 0)
      this.instances.set(base, { start: layer.start, copy })
    }
    const key = `${base}:${copy}`
    let action = this.actions.get(key)
    if (!action) {
      const clip = this.clips.get(layer.clip) ?? (layer.fallback ? this.clips.get(layer.fallback) : undefined)
      if (!clip) return null
      // Chaque exemplaire a son propre clip : le mélangeur garde une seule action par clip.
      action = this.mixer.clipAction(partOf(clip, layer.part, this.upper).clone())
      if (layer.clip === 'death' || layer.clip === 'victory') {
        action.setLoop(LoopOnce, 1)
        action.clampWhenFinished = true
      } else action.setLoop(LoopRepeat, Infinity)
      // Les actions suivent l'instant imposé par la simulation, pas l'horloge du mélangeur.
      if (layer.time !== undefined) action.timeScale = 0
      this.actions.set(key, action)
    }
    return [key, action]
  }

  private show(layers: HeroLayer[], seconds: number): void {
    const next = new Map<string, AnimationAction>()
    const first = this.active.size === 0
    for (const layer of layers) {
      const found = this.action(layer)
      if (!found) continue
      const [key, action] = found
      next.set(key, action)
      if (layer.time !== undefined) action.time = layer.time
      if (this.active.has(key)) continue
      action.enabled = true
      // Une boucle reprise par une autre partie du corps garde son rythme (les jambes de la course ne sautent pas).
      if (layer.time === undefined) {
        const twin = [...this.active].find(([other]) => other.startsWith(`${layer.clip}:`))?.[1]
        action.reset()
        if (twin) action.time = twin.time
      }
      action.play()
      if (first || seconds === 0) action.stopFading().setEffectiveWeight(1)
      else action.stopFading().fadeIn(FADE_SECONDS)
    }
    for (const [key, action] of this.active) {
      if (next.has(key)) continue
      // En pause (saut dans le replay), le changement est immédiat : aucun fondu ne pourrait avancer.
      if (seconds === 0) action.stopFading().stop()
      else action.fadeOut(FADE_SECONDS)
    }
    this.active = next
    this.layers = layers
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
