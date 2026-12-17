import { AdditiveBlending, DoubleSide, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'
import { GUARDIANS, TICK_RATE, UNIT } from '@pylfaur/sim'
import type { Guardian, RaidState, Zone } from '@pylfaur/sim'
import type { RaidEvent } from '../game/raid-events.ts'
import type { SettingsStore } from '../settings.ts'
import { GUARDIAN_STYLE } from './guardian-style.ts'
import { MAX_PARTICLES, ParticleSystem } from './particles.ts'
import type { Shape } from './particles.ts'
import type { Projectile } from './projectiles.ts'
import { CHEST_OPEN_MS } from './room-models.ts'
import { COLORS, SHOT_SPEED, toWorld } from './room-scene.ts'
import type { SceneRefs } from './room-scene.ts'
import { ArcherEffects, zoneColor } from './archer-effects.ts'
import { SwordEffects } from './sword-effects.ts'
import { SkillEffects } from './skill-effects.ts'
import { BLINK_VANISH_SECONDS } from './hero-view.ts'

// Effets visuels d'un raid (éclats, secousse, chiffres de dégâts, flashs, petits écrasements). Du rendu seulement :
// rien ici ne touche à la simulation, et le hasard n'y change aucun résultat.

export { MAX_PARTICLES }
// Intervalle entre deux traces laissées par un projectile, en ms, et places gardées pour les effets d'impact.
const TRAIL_MS = 22
const TRAIL_RESERVE = 100
// Arrêt sur image à l'impact, en millisecondes, et délai minimal avant le suivant.
export const HIT_STOP = { 'enemy-hit': 25, 'wood-break': 40, hurt: 55, 'enemy-down': 80, explosion: 120 } as const
export const HIT_STOP_REST_MS = 160

// Intervalle entre deux marques de statut sur un gardien (étourdi, immobilisé, ralenti, empoisonné, brûlé), en ms.
const STATUS_MS = 150
const SQUASH_MS = 200
const SLASH_MS = 170
// Décoche de la salve : au bout de sa demi-seconde de charge (la simulation la fait toucher à ce moment).
const VOLLEY_RELEASE_MS = 500
// Coup d'épée : une lame de lumière de SLASH_WIDTH radians balaie l'arc de 120° de la simulation, devant le héros.
const SLASH_WIDTH = 0.8
const SLASH_SWEEP = (2 * Math.PI) / 3 - SLASH_WIDTH
const FALL_MS = 450
// Poussière laissée par la charge et la roulade, pendant et juste après le bond.
const DASH_MS = 260
// Chaque classe a sa lueur, reprise par ses effets ; le rouge est pour les pièges et la garde du château.
export const HERO_GLOW = { sword: 0x6fb8ff, archer: 0x56f08a, mage: 0xc99bff } as const
const EMBER = [0xff8a1f, 0xffd23c, 0xff4a1a] as const
const SMOKE = 0x3a332e

// Le réglage du jeu, ou celui du système.
export function motionReduced(settings: SettingsStore): boolean {
  return settings.get().reduceMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
}

interface Burst {
  count: number
  colors: readonly number[]
  // Vitesses en cases par seconde.
  speed: number
  up: number
  gravity?: number
  size?: number
  life?: number
  wait?: number
  height?: number
  shape?: Shape
}

interface FloatingText {
  node: HTMLSpanElement
  at: Vector3
  age: number
  life: number
}

export interface RaidEffectsOptions {
  reducedMotion: () => boolean
  random?: () => number
}

export class RaidEffects {
  private readonly particles: ParticleSystem
  private trailClock = 0
  private readonly texts: FloatingText[] = []
  private readonly slash: Mesh<RingGeometry, MeshBasicMaterial>
  private readonly skills: SkillEffects
  private readonly archer: ArcherEffects
  private readonly sword: SwordEffects
  // Le dernier état vu : les marques de statut et les zones se dessinent à chaque image, pas seulement quand il se passe quelque chose.
  private state: RaidState | null = null
  private statusClock = 0
  private lastZones: readonly Zone[] = []
  // Projectiles en vol à l'image précédente : quand l'un disparaît, il éclate là où il était.
  private readonly flying = new Map<Projectile, { x: number; y: number; z: number; color: number }>()
  private dashMs = 0
  private facing = Math.PI / 2
  private readonly layer = document.createElement('div')
  private readonly flash = document.createElement('div')
  private readonly random: () => number
  private trauma = 0
  private shake = { x: 0, z: 0 }
  private flashAlpha = 0
  private slashAge = SLASH_MS
  private slashFrom = 0
  private heroSquash = 0
  private fallAge: number | null = null
  private chestMs = 0
  private readonly squashed = new Map<number, number>()
  private sinceHitStop = HIT_STOP_REST_MS

  constructor(
    private readonly container: HTMLElement,
    private readonly refs: SceneRefs,
    private readonly options: RaidEffectsOptions,
  ) {
    this.random = options.random ?? Math.random
    this.particles = new ParticleSystem(refs.scene, this.random)
    this.layer.className = 'fx-layer'
    this.flash.className = 'fx-flash'
    this.layer.append(this.flash)
    container.append(this.layer)

    this.slash = new Mesh(
      new RingGeometry(0.55, 1, 12, 1, -SLASH_WIDTH / 2, SLASH_WIDTH),
      new MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }),
    )
    this.slash.rotation.x = -Math.PI / 2
    this.slash.visible = false
    refs.scene.add(this.slash)
    this.skills = new SkillEffects(refs.scene)
    this.archer = new ArcherEffects(refs.scene)
    this.sword = new SwordEffects(refs.scene)
  }

  get activeParticles(): number {
    return this.particles.count
  }

  get shakeOffset(): Readonly<{ x: number; z: number }> {
    return this.shake
  }

  // Lance les effets d'un tick et renvoie la durée de l'arrêt sur image à respecter (0 le plus souvent).
  handle(events: readonly RaidEvent[], state: RaidState): number {
    const reduced = this.options.reducedMotion()
    let stop = 0
    this.state = state
    for (const event of events) {
      this.show(event, state, reduced)
      stop = Math.max(stop, HIT_STOP[event.kind as keyof typeof HIT_STOP] ?? 0)
    }
    if (reduced || stop === 0 || this.sinceHitStop < HIT_STOP_REST_MS) return 0
    this.sinceHitStop = 0
    return stop
  }

  // À appeler après `updateRoomScene`, qui remet les tailles à zéro : les écrasements s'ajoutent par-dessus.
  update(deltaMs: number, camera: PerspectiveCamera): void {
    const delta = Math.min(100, Math.max(0, deltaMs))
    this.sinceHitStop += delta

    this.emitTrails(delta)
    this.particles.update(delta, camera)

    this.trauma *= Math.exp(-delta / 110)
    if (this.trauma < 0.005) this.trauma = 0
    this.shake = { x: (this.random() * 2 - 1) * this.trauma, z: (this.random() * 2 - 1) * this.trauma }

    this.flashAlpha = Math.max(0, this.flashAlpha - delta / 550)
    this.flash.style.opacity = String(this.flashAlpha)

    this.slashAge += delta
    this.slash.visible = this.slashAge < SLASH_MS
    if (this.slash.visible) {
      const t = this.slashAge / SLASH_MS
      // L'épée frappe devant, de la droite vers la gauche du héros comme sa lame (angle croissant = vers sa gauche).
      this.slash.rotation.z = this.slashFrom - SLASH_SWEEP * (0.5 - t)
      this.slash.position.set(this.refs.hero.position.x, 0.45, this.refs.hero.position.z)
      this.slash.material.opacity = 0.85 * (1 - t * t)
    }

    this.updateDash(delta)
    this.updateImpacts()
    const hero = this.refs.hero.position
    this.skills.update(delta, { x: hero.x, z: hero.z }, this.refs.heroView?.facing ?? this.facing, this.refs.barrier.visible)

    this.archer.update(delta)
    this.sword.update(delta)
    this.sword.syncAllies(this.state?.allies ?? [], this.state?.guardians ?? [])
    this.syncZones()
    this.emitStatuses(delta)
    this.updateHero(delta)
    this.updateGuardians(delta)
    this.updateTexts(delta, camera)
    this.updateChest(delta)
  }

  // Dessine avec la secousse, puis remet la caméra en place (elle n'est pas replacée à chaque image en vue d'ensemble).
  shaken(camera: PerspectiveCamera, draw: () => void): void {
    const { x, z } = this.shake
    camera.position.x += x
    camera.position.z += z
    camera.updateMatrixWorld(true)
    draw()
    camera.position.x -= x
    camera.position.z -= z
    camera.updateMatrixWorld(true)
  }

  reset(): void {
    this.particles.clear()
    this.trailClock = 0
    for (const text of this.texts) text.node.remove()
    this.texts.length = 0
    this.squashed.clear()
    this.trauma = 0
    this.shake = { x: 0, z: 0 }
    this.flashAlpha = 0
    this.flash.style.opacity = '0'
    this.slashAge = SLASH_MS
    this.slash.visible = false
    this.skills.clear()
    this.archer.clear()
    this.sword.clear()
    this.state = null
    this.lastZones = []
    this.statusClock = 0
    this.flying.clear()
    this.dashMs = 0
    this.heroSquash = 0
    this.fallAge = null
    this.chestMs = 0
    this.refs.models?.chest.open(0)
    this.sinceHitStop = HIT_STOP_REST_MS
    const body = this.refs.heroBody
    if (body) {
      body.rotation.z = 0
      body.position.y = 0.35
      body.scale.set(1, 1, 1)
    }
    this.container.classList.remove('raid-lost')
  }

  dispose(): void {
    this.reset()
    this.layer.remove()
    this.refs.scene.remove(this.slash)
    this.slash.geometry.dispose()
    this.slash.material.dispose()
    this.skills.dispose()
    this.archer.dispose()
    this.sword.dispose()
    this.particles.dispose()
  }

  private show(event: RaidEvent, state: RaidState, reduced: boolean): void {
    const hero = state.hero
    const here = { x: toWorld(hero.x), z: toWorld(hero.y) }
    const at = event.at ? { x: toWorld(event.at.x), z: toWorld(event.at.y) } : here
    const burst = (spec: Burst, where = at) => {
      if (!reduced) this.burst(where, spec)
    }
    const shake = (amount: number) => {
      if (!reduced) this.trauma = Math.min(0.35, Math.max(this.trauma, amount))
    }
    const flash = (color: string, alpha: number) => {
      this.flash.style.setProperty('--fx-color', color)
      this.flashAlpha = Math.max(this.flashAlpha, reduced ? alpha / 2 : alpha)
    }
    const squash = () => {
      if (!reduced && event.guardian !== undefined) this.squashed.set(event.guardian, SQUASH_MS)
    }

    const glow = HERO_GLOW[state.heroId]
    const ring = (color: number, from: number, to: number, life: number, wait = 0, where = at, height = 0.1) => {
      if (!reduced) this.skills.ring(where, color, from, to, life, wait, height)
    }
    const flare = (color: number, size: number, life = 160, where = at, height = 0.45, wait = 0) => {
      burst({ count: 1, colors: [color], speed: 0, up: 0, gravity: 0, size, life, wait, height, shape: 'glow' }, where)
    }
    this.facing = Math.atan2(hero.faceX, hero.faceY)

    switch (event.kind) {
      case 'swing': {
        if (reduced) return
        const radius = toWorld(state.def.attack.range)
        this.slash.scale.setScalar(radius)
        this.slashFrom = -Math.atan2(hero.faceY, hero.faceX)
        this.slashAge = 0
        return
      }
      case 'hurt':
        flash('255, 40, 40', 0.65)
        shake(0.16)
        if (!reduced) this.heroSquash = SQUASH_MS
        flare(0xff3b30, 0.9)
        burst({ count: 9, colors: [0xff5a4a, 0xffc2b0], speed: 3.2, up: 2.4, size: 0.1, life: 380, height: 0.45, shape: 'spark' })
        this.text(here, 1, `-${event.amount ?? 0}`, 'hurt')
        return
      case 'barrier-hit':
        if (!reduced) this.skills.hitDome()
        burst({ count: 10, colors: [COLORS.barrier, 0xffffff], speed: 3, up: 1.5, size: 0.1, life: 320, height: 0.55, shape: 'spark' })
        return
      case 'wood-hit':
        flare(0xfff0c8, 0.5, 110)
        burst({ count: 5, colors: this.debris(), speed: 1.8, up: 2.5, height: 0.6 })
        return
      case 'wood-break':
        shake(0.07)
        burst({ count: 16, colors: this.debris(), speed: 2.8, up: 3.5, size: 0.17, life: 750, height: 0.5 })
        burst({ count: 7, colors: [0x8d8880, 0x6f6a63], speed: 0.9, up: 0.7, gravity: -0.4, size: 0.34, life: 700, height: 0.3, shape: 'smoke' })
        return
      case 'enemy-hit':
      case 'enemy-down': {
        const kind = event.guardian === undefined ? undefined : state.guardians[event.guardian]?.kind
        const color = kind ? GUARDIAN_STYLE[kind].color : 0xffffff
        const tone = event.advantage === 1 ? 'strong' : event.advantage === -1 ? 'weak' : 'hit'
        this.text(at, 1.1, String(event.amount ?? 0), tone)
        if (event.kind === 'enemy-hit') {
          squash()
          flare(0xffffff, 0.55, 110)
          burst({ count: 6, colors: [0xffffff, glow], speed: 3.4, up: 1.8, size: 0.09, life: 300, height: 0.5, shape: 'spark' })
        } else {
          shake(0.09)
          flare(color, 1.2, 240)
          ring(color, 0.2, 1, 340)
          burst({ count: 18, colors: [color, color, 0xffffff], speed: 3, up: 3.8, size: 0.17, life: 850, height: 0.5 })
          burst({ count: 8, colors: [0xffffff, color], speed: 4, up: 2.5, size: 0.11, life: 420, height: 0.5, shape: 'spark' })
        }
        return
      }
      case 'explosion':
        flash('255, 150, 40', 0.7)
        shake(0.32)
        flare(0xffd27a, 2.6, 260)
        ring(0xffd27a, 0.3, 2.5, 380)
        burst({ count: 22, colors: EMBER, speed: 4.6, up: 4.2, size: 0.13, life: 650, shape: 'spark' })
        burst({ count: 14, colors: [0x4a3a32, 0x716e69], speed: 3.6, up: 4.5, size: 0.19, life: 800 })
        burst({ count: 12, colors: [SMOKE, 0x55504a], speed: 1.3, up: 1.6, gravity: -0.6, size: 0.55, life: 1000, height: 0.3, shape: 'smoke' })
        return
      case 'fire':
        burst({ count: 7, colors: EMBER, speed: 0.5, up: 1.7, gravity: -1.2, size: 0.22, life: 520, height: 0.2, shape: 'glow' })
        burst({ count: 3, colors: [SMOKE], speed: 0.3, up: 1.1, gravity: -0.5, size: 0.28, life: 800, height: 0.6, shape: 'smoke' })
        return
      case 'spikes':
        burst({ count: 6, colors: [0xffffff, 0xff8a70], speed: 2, up: 3, size: 0.08, life: 260, height: 0.15, shape: 'spark' })
        return
      case 'gate-close':
        burst({ count: 8, colors: [0x8d8880, 0x6f6a63], speed: 1.2, up: 0.6, gravity: 0, size: 0.3, life: 550, height: 0.1, shape: 'smoke' })
        return
      case 'blade':
        burst({ count: 7, colors: [0xffffff, 0xffb37a], speed: 3, up: 2.2, size: 0.09, life: 260, height: 0.4, shape: 'spark' })
        return
      case 'glue':
        burst({ count: 9, colors: [0x9fe04a, 0x6fa82c], speed: 1.2, up: 1.6, size: 0.12, life: 450, height: 0.15 })
        ring(0x9fe04a, 0.15, 0.6, 320)
        return
      case 'enemy-swing':
        flare(0xff6a52, 0.6, 110)
        burst({ count: 4, colors: [0xffffff, 0xff6a52], speed: 2.4, up: 1.2, size: 0.08, life: 220, height: 0.5, shape: 'spark' })
        return
      case 'enemy-arrow':
        flare(COLORS.guardianArrow, 0.55, 140)
        return
      case 'enemy-bolt':
        flare(COLORS.guardianSpell, 0.8, 180)
        return
      case 'heal': {
        ring(0x7dff9a, 0.15, 0.8, 420)
        const cross = { colors: [0x8dff9a, 0xe9ffd0], speed: 0.45, up: 1.1, gravity: -0.3, size: 0.26, life: 900, height: 0.4, shape: 'plus' as const }
        burst({ ...cross, count: 3 })
        // Les signes montent surtout des gardiens soignés : ceux qui sont à portée du mage blanc.
        const healer = event.guardian === undefined ? undefined : state.guardians[event.guardian]
        const reach = healer ? GUARDIANS[healer.kind].healRadius : 0
        state.guardians.forEach((g, i) => {
          if (!healer || i === event.guardian || g.hp <= 0 || Math.hypot(g.x - healer.x, g.y - healer.y) > reach) return
          burst({ ...cross, count: 6 }, { x: toWorld(g.x), z: toWorld(g.y) })
        })
        return
      }
      case 'alert':
        flare(0xffe14d, 0.6, 200, at, 1.2)
        return
      case 'arrow':
      case 'bolt':
        flare(glow, event.kind === 'bolt' ? 0.8 : 0.5, 140)
        return
      case 'whirlwind':
        shake(0.06)
        if (!reduced) this.skills.whirl(toWorld(skillRadius(state, 'sweep')))
        ring(glow, 0.3, toWorld(skillRadius(state, 'sweep')), 320)
        burst({ count: 16, colors: [0xffffff, glow], speed: 5, up: 0.5, gravity: 0, size: 0.11, life: 320, height: 0.45, shape: 'spark' })
        return
      case 'guard':
        // Le bouclier montre la protection : il reste même avec les animations réduites.
        this.skills.guard((skillTicks(state, 'guard') / TICK_RATE) * 1000)
        flare(glow, 1, 180)
        ring(glow, 0.2, 0.75, 260)
        return
      case 'barrier':
        flare(COLORS.barrier, 1.4, 240)
        ring(COLORS.barrier, 0.2, 1.1, 380)
        burst({ count: 14, colors: [COLORS.barrier, 0xffffff], speed: 1.2, up: 2.4, gravity: 0.5, size: 0.09, life: 550, height: 0.2, shape: 'spark' })
        return
      case 'charge':
      case 'roll':
        if (!reduced) this.dashMs = DASH_MS
        burst({ count: 8, colors: [0xb8a98c, 0x8d8270], speed: 1.3, up: 0.6, gravity: 0, size: 0.32, life: 500, height: 0.12, shape: 'smoke' })
        return
      case 'volley': {
        // La flèche part vers le ciel au bout de la charge, puis les impacts retombent tout autour.
        const radius = toWorld(skillRadius(state, 'volley'))
        if (!reduced) this.skills.shootSky(here, VOLLEY_RELEASE_MS)
        flare(glow, 1, 200, here, 0.9, VOLLEY_RELEASE_MS)
        ring(glow, 0.4, radius, 520, VOLLEY_RELEASE_MS + 260)
        for (let i = 0; !reduced && i < 26; i++) {
          const angle = this.random() * Math.PI * 2
          const far = Math.sqrt(this.random()) * radius
          const x = here.x + Math.cos(angle) * far
          const z = here.z + Math.sin(angle) * far
          const wait = VOLLEY_RELEASE_MS + 250 + this.random() * 260
          this.particles.spawn({ shape: 'spark', color: glow, x, y: 2.4, z, vy: -11, size: 0.14, life: 215, wait })
          this.particles.spawn({ shape: 'glow', color: glow, x, y: 0.12, z, size: 0.35, life: 220, wait: wait + 210 })
        }
        return
      }
      case 'disarm': {
        const radius = toWorld(skillRadius(state, 'disarm'))
        ring(0x7fd8ff, 0.3, radius, 520)
        ring(0x7fd8ff, 0.2, radius * 0.66, 520, 90)
        for (const trap of state.traps) {
          if (trap.disabledTicks <= 0) continue
          burst({ count: 6, colors: [0x7fd8ff, 0xffffff], speed: 0.9, up: 2, gravity: 0, size: 0.09, life: 450, height: 0.2, shape: 'spark' }, { x: trap.x + 0.5, z: trap.y + 0.5 })
        }
        return
      }
      case 'blink': {
        const from = { x: toWorld(hero.fxX), z: toWorld(hero.fxY) }
        const arrive = BLINK_VANISH_SECONDS * 1000
        if (!reduced) {
          this.skills.beam(from, glow)
          this.skills.beam(here, glow, arrive)
        }
        const puff = { count: 12, colors: [glow, 0xffffff], speed: 1.8, up: 1.8, gravity: 1, size: 0.11, life: 420, height: 0.4, shape: 'spark' as const }
        burst(puff, from)
        burst({ ...puff, wait: arrive }, here)
        ring(glow, 0.7, 0.1, 260, 0, from)
        ring(glow, 0.1, 0.9, 320, arrive, here)
        return
      }
      case 'fireball': {
        // La boule met un moment à arriver : ses éclats attendent avec elle.
        const distance = Math.hypot(hero.fxX - hero.fxFromX, hero.fxY - hero.fxFromY)
        const wait = (distance / SHOT_SPEED.fireball / TICK_RATE) * 1000
        const target = { x: hero.fxX / UNIT, z: hero.fxY / UNIT }
        const radius = toWorld(skillRadius(state, 'fireball'))
        flare(0xffa23c, radius * 1.6, 260, target, 0.45, wait)
        ring(0xffa23c, 0.3, radius, 420, wait, target)
        burst({ count: 24, colors: EMBER, speed: 3.8, up: 3, size: 0.13, life: 600, wait, height: 0.4, shape: 'spark' }, target)
        burst({ count: 10, colors: [SMOKE], speed: 1.2, up: 1.4, gravity: -0.6, size: 0.45, life: 900, wait, height: 0.4, shape: 'smoke' }, target)
        return
      }
      case 'retreat': {
        // Le tir part et le héros bondit en arrière : poussière et étincelles là d'où il s'est élancé.
        const from = { x: toWorld(hero.fxFromX), z: toWorld(hero.fxFromY) }
        if (!reduced) this.dashMs = DASH_MS
        burst({ count: 10, colors: [0xb8a98c, 0x8d8270], speed: 1.5, up: 0.5, gravity: 0, size: 0.3, life: 500, height: 0.12, shape: 'smoke' }, from)
        burst({ count: 8, colors: [glow, 0xffffff], speed: 2.2, up: 1.2, gravity: 1, size: 0.09, life: 380, height: 0.3, shape: 'spark' }, from)
        ring(glow, 0.2, 0.9, 280, 0, from)
        return
      }
      case 'camouflage':
        // Une brume verte l'enveloppe ; le héros reste ensuite à demi effacé (voir `updateHero`).
        ring(0x7fe0a0, 0.2, 1.2, 520)
        burst({ count: 18, colors: [0x2f8f57, 0x56f08a, 0x1f4d34], speed: 1.1, up: 1.6, gravity: -0.3, size: 0.38, life: 900, height: 0.3, shape: 'smoke' })
        return
      case 'bind':
        // Les flèches se chargent d'un fil d'ocre : la marque de la prochaine immobilisation.
        flare(0xd9b27a, 1.1, 220)
        ring(0xd9b27a, 0.2, 1.4, 360)
        burst({ count: 10, colors: [0xd9b27a, 0xffffff], speed: 1.8, up: 1.2, gravity: 0.8, size: 0.1, life: 450, height: 0.4, shape: 'spark' })
        return
      case 'thunder': {
        // Un trait de lumière du héros jusqu'au bout de la ligne, une déchirure à l'arrivée.
        const target = { x: toWorld(hero.fxX), z: toWorld(hero.fxY) }
        if (!reduced) this.archer.bolt(here, target, glow)
        shake(0.18)
        flash('180, 255, 200', 0.35)
        flare(0xffffff, 1.4, 200, here, 0.5)
        flare(glow, 1.6, 260, target, 0.5)
        ring(glow, 0.3, 1.2, 380, 0, target)
        burst({ count: 20, colors: [glow, 0xffffff], speed: 3.2, up: 2.6, size: 0.12, life: 520, height: 0.4, shape: 'spark' }, target)
        return
      }
      case 'huntertrap':
        // Chaque piège posé s'ouvre d'une onde ambre ; le disque reste ensuite au sol.
        for (const zone of state.zones) {
          if (!zone.trap) continue
          const where = { x: zone.x / UNIT, z: zone.y / UNIT }
          ring(0xf5b041, 0.1, zone.radius / UNIT, 420, 0, where)
          burst({ count: 5, colors: [0xf5b041, 0xffffff], speed: 1.1, up: 1.4, gravity: 1, size: 0.08, life: 380, height: 0.15, shape: 'spark' }, where)
        }
        return
      case 'poison':
        flare(0x7dff5a, 0.9, 200, here, 0.5)
        for (const g of state.guardians) {
          if (g.hp <= 0 || g.poisonTicks <= 0 || g.hitTick !== state.tick - 1) continue
          burst({ count: 8, colors: [0x7dff5a, 0x2f8f57], speed: 1.4, up: 2, gravity: -0.2, size: 0.14, life: 600, height: 0.5, shape: 'glow' }, { x: toWorld(g.x), z: toWorld(g.y) })
        }
        return
      case 'quake': {
        // Le sol cède autour de lui : une onde, de la poussière, des éclats de pierre.
        const radius = toWorld(skillRadius(state, 'quake'))
        shake(0.22)
        ring(0xc9a46a, 0.3, radius, 440)
        ring(glow, 0.2, radius * 0.7, 520, 90)
        burst({ count: 22, colors: [0xb8a98c, 0x8d8270], speed: 2.2, up: 1, gravity: 0, size: 0.4, life: 700, height: 0.12, shape: 'smoke' })
        burst({ count: 14, colors: this.debris(), speed: 3.2, up: 3.2, size: 0.14, life: 600, height: 0.2 })
        return
      }
      case 'deathblow': {
        // Un coup de lame immense devant lui : un éclat blanc, une gerbe d'étincelles au point d'impact.
        const tip = { x: here.x + Math.sin(this.facing) * 1.4, z: here.z + Math.cos(this.facing) * 1.4 }
        shake(0.28)
        flash('255, 255, 255', 0.3)
        flare(0xffffff, 1.8, 220, tip, 0.5)
        ring(glow, 0.2, 1.3, 360, 0, tip)
        burst({ count: 24, colors: [0xffffff, glow, 0xffd23c], speed: 4.2, up: 2.4, size: 0.12, life: 480, height: 0.45, shape: 'spark' }, tip)
        return
      }
      case 'secondwind':
        // Une lumière verte monte autour de lui.
        flare(0x56f08a, 1.4, 320, here, 0.5)
        ring(0x56f08a, 0.2, 1.1, 520)
        burst({ count: 16, colors: [0x56f08a, 0xffffff, 0xb6ffd0], speed: 0.8, up: 3.2, gravity: -0.4, size: 0.12, life: 900, height: 0.2, shape: 'glow' })
        return
      case 'bloodlust':
        // Un halo rouge sombre, des braises qui montent.
        flare(0xd63a30, 1.3, 300, here, 0.5)
        ring(0xd63a30, 0.2, 1.2, 480)
        burst({ count: 14, colors: [0xff5a4a, 0xa01818, 0xffc2b0], speed: 1.2, up: 2.8, gravity: -0.2, size: 0.12, life: 760, height: 0.25, shape: 'glow' })
        return
      case 'fury':
        // Des flammes orange autour de lui, un cri visible.
        shake(0.12)
        flare(0xff8a2a, 1.5, 260, here, 0.5)
        ring(0xff8a2a, 0.2, 1.4, 420)
        burst({ count: 20, colors: [0xff8a2a, 0xffd23c, 0xff4a1a], speed: 2.2, up: 3, gravity: -0.3, size: 0.14, life: 700, height: 0.2, shape: 'spark' })
        return
      case 'divine':
        // Une colonne de lumière dorée, un anneau, les sentinelles apparaissent dedans.
        flash('255, 230, 150', 0.25)
        flare(0xffd86a, 1.8, 360, here, 0.5)
        ring(0xffd86a, 0.2, 1.8, 560)
        burst({ count: 20, colors: [0xffd86a, 0xffffff], speed: 1, up: 4, gravity: -0.5, size: 0.12, life: 900, height: 0.1, shape: 'glow' })
        return
      case 'frostnova': {
        // Un souffle de givre qui s'étend : anneau bleu pâle, flocons, brume froide.
        const radius = toWorld(skillRadius(state, 'nova'))
        flash('180, 225, 255', 0.25)
        ring(0x9fe0ff, 0.2, radius, 460)
        ring(0xffffff, 0.1, radius * 0.7, 540, 80)
        burst({ count: 26, colors: [0xcff1ff, 0x7fd8ff, 0xffffff], speed: 3, up: 1.4, gravity: 0.4, size: 0.12, life: 700, height: 0.3, shape: 'spark' })
        burst({ count: 10, colors: [0xbfe8ff], speed: 1.2, up: 0.8, gravity: -0.2, size: 0.5, life: 900, height: 0.15, shape: 'smoke' })
        return
      }
      case 'chainlightning': {
        // Des traits de foudre du héros au premier gardien, puis de saut en saut.
        const path = hero.fxPath
        for (let i = 0; i + 3 < path.length; i += 2) {
          const from = { x: toWorld(path[i] as number), z: toWorld(path[i + 1] as number) }
          const to = { x: toWorld(path[i + 2] as number), z: toWorld(path[i + 3] as number) }
          if (!reduced) this.archer.bolt(from, to, 0xb6a8ff, 360)
          flare(0xffffff, 0.9, 180, to, 0.5)
          burst({ count: 8, colors: [0xb6a8ff, 0xffffff], speed: 2.6, up: 1.8, size: 0.1, life: 380, height: 0.45, shape: 'spark' }, to)
        }
        shake(0.1)
        return
      }
      case 'rift': {
        // Un anneau violet qui se resserre, des étincelles aspirées vers le centre.
        const radius = toWorld(skillRadius(state, 'rift'))
        ring(0xc99bff, radius, 0.3, 700)
        ring(0xe6d0ff, radius * 0.6, 0.2, 700, 120)
        flare(0xc99bff, 1.3, 260, here, 0.4)
        burst({ count: 22, colors: [0xc99bff, 0xe6d0ff, 0x6a3fb0], speed: 0.6, up: 1.5, gravity: 0, size: 0.12, life: 800, height: 0.3, shape: 'glow' })
        return
      }
      case 'dominate':
        // Un halo violet autour des gardiens pris sous contrôle.
        flare(0xc99bff, 1.2, 240, here, 0.5)
        for (const g of state.guardians) {
          if (g.hp <= 0 || g.dominateTicks <= 0) continue
          const at = { x: toWorld(g.x), z: toWorld(g.y) }
          ring(0xc99bff, 0.2, 1.1, 520, 0, at)
          flare(0xe6d0ff, 1.1, 300, at, 0.6)
          burst({ count: 12, colors: [0xc99bff, 0xe6d0ff], speed: 1, up: 2.4, gravity: -0.3, size: 0.12, life: 800, height: 0.3, shape: 'glow' }, at)
        }
        return
      case 'sanctuary': {
        // Un cercle de lumière claire au sol (la zone elle-même reste dessinée), des particules qui montent.
        const radius = toWorld(skillRadius(state, 'sanctuary'))
        flare(0xd8ffe8, 1.4, 320, here, 0.4)
        ring(0x56f08a, 0.2, radius, 560)
        burst({ count: 18, colors: [0x56f08a, 0xd8ffe8, 0xffffff], speed: 0.7, up: 2.8, gravity: -0.4, size: 0.12, life: 900, height: 0.15, shape: 'glow' })
        return
      }
      case 'timebreak': {
        // Le temps se fige : un flash pâle, un grand anneau, des éclats suspendus.
        const radius = toWorld(skillRadius(state, 'timebreak'))
        flash('210, 220, 255', 0.45)
        shake(0.12)
        ring(0xe0e8ff, 0.3, Math.min(radius, 9), 820)
        ring(0xffffff, 0.2, Math.min(radius, 9) * 0.6, 820, 120)
        burst({ count: 28, colors: [0xe0e8ff, 0xffffff, 0xb6c8ff], speed: 0.5, up: 0.8, gravity: 0, size: 0.14, life: 1400, height: 0.9, shape: 'spark' })
        return
      }
      case 'victory': {
        flash('255, 210, 60', 0.6)
        const treasure = { x: this.refs.room.treasure.x + 0.5, z: this.refs.room.treasure.y + 0.5 }
        flare(0xffd23c, 2.4, 500, treasure, 0.6)
        ring(0xffd23c, 0.3, 2.2, 700, 0, treasure)
        for (let wave = 0; wave < 4; wave++) {
          burst({ count: 16, colors: [COLORS.treasure, 0xffe27a, 0xe0a010], speed: 2, up: 5.5, size: 0.14, life: 1500, wait: wave * 180, height: 0.5, shape: 'coin' }, treasure)
          burst({ count: 4, colors: [0xffe27a], speed: 1, up: 3, gravity: 1, size: 0.3, life: 700, wait: wave * 180, height: 0.6, shape: 'glow' }, treasure)
        }
        return
      }
      case 'defeat':
        flash('150, 0, 0', 0.9)
        shake(0.22)
        this.container.classList.add('raid-lost')
        this.fallAge = reduced ? FALL_MS : 0
        ring(0xff2f22, 1.6, 0.2, 600)
        burst({ count: 18, colors: [glow, 0xd63a30], speed: 2.4, up: 3.5, size: 0.15, life: 900, height: 0.4 })
        burst({ count: 10, colors: [0x2a1614, SMOKE], speed: 0.8, up: 1, gravity: -0.4, size: 0.5, life: 1400, height: 0.2, shape: 'smoke' })
        return
    }
  }

  // Les disques posés au sol suivent la simulation ; un piège qui disparaît alors qu'il lui restait du temps s'est déclenché : il claque.
  private syncZones(): void {
    const zones = this.state?.zones ?? []
    this.archer.syncZones(zones)
    if (!this.options.reducedMotion()) {
      for (const previous of this.lastZones) {
        if (!previous.trap || previous.ticks <= 2 || zones.some((z) => z.x === previous.x && z.y === previous.y)) continue
        const at = { x: previous.x / UNIT, z: previous.y / UNIT }
        this.skills.ring(at, zoneColor(previous), 0.1, previous.radius / UNIT, 300)
        this.burst(at, { count: 10, colors: [zoneColor(previous), 0xffffff], speed: 2.4, up: 2, gravity: 1, size: 0.1, life: 420, height: 0.2, shape: 'spark' })
      }
    }
    this.lastZones = zones.map((zone) => ({ ...zone }))
  }

  // Un gardien frappé d'un statut le montre : étoiles jaunes au-dessus de sa tête (étourdi), poussière brune aux pieds (immobilisé), lueur bleue
  // au sol (ralenti), gouttes vertes (empoisonné), braises (brûlé).
  private emitStatuses(delta: number): void {
    const state = this.state
    if (!state || this.options.reducedMotion()) return
    this.statusClock += delta
    if (this.statusClock < STATUS_MS) return
    this.statusClock = 0
    if (this.particles.count >= this.particles.max - TRAIL_RESERVE) return
    for (const g of state.guardians) if (g.hp > 0) this.markStatus(g)
  }

  private markStatus(g: Guardian): void {
    const x = toWorld(g.x)
    const z = toWorld(g.y)
    const mark = (shape: Shape, color: number, y: number, vy: number, size: number, life: number, spread: number) =>
      this.particles.spawn({ shape, color, x: x + (this.random() - 0.5) * spread, y, z: z + (this.random() - 0.5) * spread, vy, size, life })
    if (g.stunTicks > 0) mark('spark', 0xffe14a, 1.0, 0.3, 0.1, 380, 0.5)
    if (g.rootTicks > 0) mark('smoke', 0x9a7a52, 0.1, 0, 0.26, 420, 0.4)
    if (g.slowTicks > 0) mark('glow', 0x7fd8ff, 0.12, 0, 0.3, 420, 0.4)
    if (g.poisonTicks > 0) mark('glow', 0x7dff5a, 0.4, 0.8, 0.16, 520, 0.3)
    if (g.burnTicks > 0) mark('spark', 0xff7a1a, 0.4, 1.2, 0.12, 420, 0.3)
    // Sous l'emprise du mage : un halo violet à ses pieds et une volute au-dessus de la tête.
    if (g.dominateTicks > 0) {
      mark('glow', 0xc99bff, 0.1, 0, 0.42, 420, 0.3)
      mark('spark', 0xe6d0ff, 1.0, 0.6, 0.1, 460, 0.3)
    }
  }

  private debris(): number[] {
    return this.refs.models ? [0x9a978f, 0x716e69, 0xc5df5c] : [COLORS.barricade, COLORS.barricadeDamaged, 0xb98a55]
  }

  private burst(at: { x: number; z: number }, spec: Burst): void {
    for (let i = 0; i < spec.count; i++) {
      const angle = this.random() * Math.PI * 2
      const speed = spec.speed * (0.4 + this.random() * 0.6)
      this.particles.spawn({
        shape: spec.shape ?? 'shard',
        color: spec.colors[i % spec.colors.length]!,
        x: at.x,
        y: spec.height ?? 0.3,
        z: at.z,
        vx: Math.cos(angle) * speed,
        vy: spec.up * (0.5 + this.random() * 0.5),
        vz: Math.sin(angle) * speed,
        gravity: spec.gravity ?? 11,
        size: (spec.size ?? 0.13) * (0.7 + this.random() * 0.6),
        life: (spec.life ?? 500) * (0.7 + this.random() * 0.3),
        wait: spec.wait,
      })
    }
  }

  // Traînées des projectiles en vol : lueurs derrière les flèches et les orbes, flammes et fumée derrière la boule de feu.
  private emitTrails(delta: number): void {
    if (this.options.reducedMotion()) return
    this.trailClock += delta
    for (let steps = 0; this.trailClock >= TRAIL_MS && steps < 3; steps++) {
      this.trailClock -= TRAIL_MS
      const { shot, fireball, projectiles } = this.refs
      for (const projectile of [shot.arrow, shot.bolt, ...projectiles]) {
        if (!projectile.visible) continue
        const orb = projectile.userData.shape === 'orb'
        this.trail(projectile.position, projectile.material.color.getHex(), orb ? 0.26 : 0.18, orb ? 220 : 170)
      }
      if (fireball.visible) {
        this.trail(fireball.position, this.random() < 0.5 ? COLORS.fireball : 0xffd23c, 0.42, 260)
        this.trail(fireball.position, 0x4a3a32, 0.2, 420, 'smoke')
      }
    }
    this.trailClock = Math.min(this.trailClock, TRAIL_MS)
  }

  private trail(at: { x: number; y: number; z: number }, color: number, size: number, life: number, shape: Shape = 'glow'): void {
    if (this.particles.count >= this.particles.max - TRAIL_RESERVE) return
    const spread = () => (this.random() - 0.5) * size * 0.4
    this.particles.spawn({ shape, color, x: at.x + spread(), y: at.y + spread(), z: at.z + spread(), vy: shape === 'smoke' ? 0.5 : 0, size, life })
  }

  private updateDash(delta: number): void {
    if (this.dashMs <= 0 || delta === 0) return
    this.dashMs -= delta
    const { x, z } = this.refs.hero.position
    this.trail({ x, y: 0.18, z }, 0x9c9282, 0.3, 420, 'smoke')
    this.trail({ x, y: 0.45, z }, 0xffffff, 0.3, 180)
  }

  private updateImpacts(): void {
    const { shot, fireball, projectiles } = this.refs
    for (const projectile of [shot.arrow, shot.bolt, fireball, ...projectiles]) {
      const last = this.flying.get(projectile)
      if (projectile.visible) {
        const { x, y, z } = projectile.position
        this.flying.set(projectile, { x, y, z, color: projectile.material.color.getHex() })
      } else if (last) {
        this.flying.delete(projectile)
        if (this.options.reducedMotion()) continue
        this.burst({ x: last.x, z: last.z }, { count: 6, colors: [last.color, 0xffffff], speed: 2.6, up: 1.8, size: 0.09, life: 260, height: last.y, shape: 'spark' })
      }
    }
  }

  // Écrasement au coup reçu et bascule à la mort : pour le cylindre de secours, le héros animé a ses propres clips.
  private updateHero(delta: number): void {
    const mesh = this.refs.heroBody
    this.heroSquash = Math.max(0, this.heroSquash - delta)
    if (!mesh) return
    const camouflaged = (this.state?.hero.camoTicks ?? 0) > 0
    mesh.material.transparent = camouflaged
    mesh.material.opacity = camouflaged ? 0.35 : 1
    const squash = this.heroSquash / SQUASH_MS
    mesh.scale.set(1 + 0.4 * squash, 1 - 0.35 * squash, 1 + 0.4 * squash)
    if (this.fallAge === null) return
    this.fallAge += delta
    const t = Math.min(1, this.fallAge / FALL_MS)
    mesh.rotation.z = (t * t * Math.PI) / 2
    mesh.position.y = 0.35 - 0.05 * t
  }

  private updateGuardians(delta: number): void {
    for (const [index, left] of this.squashed) {
      const view = this.refs.guardians[index]
      const squash = left / SQUASH_MS
      if (view) {
        // Le modèle animé s'écrase moins que la forme simple : il a déjà son recul.
        const target = view.figure?.anchor ?? view.body
        const strength = view.figure ? 0.4 : 1
        target.scale.x *= 1 + 0.45 * squash * strength
        target.scale.y *= 1 - 0.3 * squash * strength
        target.scale.z *= 1 + 0.45 * squash * strength
      }
      if (left <= delta) this.squashed.delete(index)
      else this.squashed.set(index, left - delta)
    }
  }

  // Le coffre s'ouvre à la victoire ; avec « Animations réduites », il est ouvert d'emblée.
  private updateChest(delta: number): void {
    const models = this.refs.models
    if (!models) return
    this.chestMs = !models.won ? 0 : this.options.reducedMotion() ? CHEST_OPEN_MS : this.chestMs + delta
    models.chest.open(this.chestMs)
  }

  private text(at: { x: number; z: number }, height: number, content: string, tone: string): void {
    const node = document.createElement('span')
    node.className = 'fx-number'
    node.dataset.tone = tone
    node.textContent = content
    node.hidden = true
    this.layer.append(node)
    // Un léger décalage évite que des chiffres simultanés se superposent.
    const spread = (this.random() - 0.5) * 0.5
    this.texts.push({ node, at: new Vector3(at.x + spread, height, at.z), age: 0, life: 750 })
  }

  private updateTexts(delta: number, camera: PerspectiveCamera): void {
    const still = this.options.reducedMotion()
    const point = new Vector3()
    let kept = 0
    for (const text of this.texts) {
      text.age += delta
      if (text.age >= text.life) {
        text.node.remove()
        continue
      }
      const t = text.age / text.life
      point.copy(text.at)
      if (!still) point.y += 0.9 * t
      point.project(camera)
      text.node.hidden = false
      text.node.style.left = `${((point.x + 1) / 2) * 100}%`
      text.node.style.top = `${((1 - point.y) / 2) * 100}%`
      text.node.style.opacity = String(Math.min(1, 2.5 * (1 - t)))
      // Il jaillit un peu plus gros puis reprend sa taille.
      const pop = still ? 1 : 1 + Math.max(0, 0.6 - 4 * t)
      text.node.style.transform = `translate(-50%, -50%) scale(${pop})`
      this.texts[kept++] = text
    }
    this.texts.length = kept
  }
}

// Valeurs de la compétence jouée, lues dans la simulation : les effets ont la portée réelle.
function skillRadius(state: RaidState, type: 'sweep' | 'volley' | 'disarm' | 'fireball' | 'quake' | 'nova' | 'rift' | 'sanctuary' | 'timebreak'): number {
  for (const skill of state.def.skills) {
    const effect = skill.effect
    if (effect.type !== type) continue
    return effect.type === 'volley' ? effect.range : effect.radius
  }
  return UNIT
}

function skillTicks(state: RaidState, type: 'guard'): number {
  for (const skill of state.def.skills) if (skill.effect.type === type) return skill.effect.ticks
  return TICK_RATE
}
