import { BoxGeometry, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three'
import type { BufferGeometry, PerspectiveCamera } from 'three'
import { HEROES, TICK_RATE, UNIT } from '@pylfaur/sim'
import type { RaidState } from '@pylfaur/sim'
import type { RaidEvent } from '../game/raid-events.ts'
import type { SettingsStore } from '../settings.ts'
import { GUARDIAN_STYLE } from './guardian-style.ts'
import { CHEST_OPEN_MS } from './room-models.ts'
import { COLORS, SHOT_SPEED, toWorld } from './room-scene.ts'
import type { SceneRefs } from './room-scene.ts'

// Effets visuels d'un raid (éclats, secousse, chiffres de dégâts, flashs, petits écrasements). Du rendu seulement :
// rien ici ne touche à la simulation, et le hasard n'y change aucun résultat.

export const MAX_PARTICLES = 220
// Arrêt sur image à l'impact, en millisecondes, et délai minimal avant le suivant.
export const HIT_STOP = { 'enemy-hit': 25, 'wood-break': 40, hurt: 55, 'enemy-down': 80, explosion: 120 } as const
export const HIT_STOP_REST_MS = 160

const SQUASH_MS = 200
const SLASH_MS = 170
// Décoche de la salve : au bout de sa demi-seconde de charge (la simulation la fait toucher à ce moment).
const VOLLEY_RELEASE_MS = 500
// Coup d'épée : une lame de lumière de SLASH_WIDTH radians balaie l'arc de 120° de la simulation, devant le héros.
const SLASH_WIDTH = 0.8
const SLASH_SWEEP = (2 * Math.PI) / 3 - SLASH_WIDTH
const FALL_MS = 450
const RING_MS = 380

// Le réglage du jeu, ou celui du système.
export function motionReduced(settings: SettingsStore): boolean {
  return settings.get().reduceMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
}

interface Particle {
  mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  vx: number
  vy: number
  vz: number
  gravity: number
  size: number
  age: number
  life: number
  // Attente avant d'apparaître, en ms.
  wait: number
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
  coin?: boolean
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
  private readonly particles: Particle[] = []
  private readonly texts: FloatingText[] = []
  private readonly materials = new Map<number, MeshBasicMaterial>()
  private readonly cube = new BoxGeometry(1, 1, 1)
  private readonly coin = new CylinderGeometry(0.8, 0.8, 0.3, 12)
  private readonly slash: Mesh<RingGeometry, MeshBasicMaterial>
  private readonly shockwave: Mesh<RingGeometry, MeshBasicMaterial>
  private readonly layer = document.createElement('div')
  private readonly flash = document.createElement('div')
  private readonly random: () => number
  private trauma = 0
  private shake = { x: 0, z: 0 }
  private flashAlpha = 0
  private slashAge = SLASH_MS
  private slashFrom = 0
  private ringAge = RING_MS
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
    this.layer.className = 'fx-layer'
    this.flash.className = 'fx-flash'
    this.layer.append(this.flash)
    container.append(this.layer)

    const flat = (geometry: RingGeometry, color: number) => {
      const mesh = new Mesh(geometry, new MeshBasicMaterial({ color, transparent: true, side: DoubleSide, depthWrite: false }))
      mesh.rotation.x = -Math.PI / 2
      mesh.visible = false
      refs.scene.add(mesh)
      return mesh
    }
    this.slash = flat(new RingGeometry(0.55, 1, 12, 1, -SLASH_WIDTH / 2, SLASH_WIDTH), 0xffffff)
    this.shockwave = flat(new RingGeometry(0.75, 1, 40), 0xffd27a)
  }

  get activeParticles(): number {
    return this.particles.length
  }

  get shakeOffset(): Readonly<{ x: number; z: number }> {
    return this.shake
  }

  // Lance les effets d'un tick et renvoie la durée de l'arrêt sur image à respecter (0 le plus souvent).
  handle(events: readonly RaidEvent[], state: RaidState): number {
    const reduced = this.options.reducedMotion()
    let stop = 0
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
    const seconds = delta / 1000
    this.sinceHitStop += delta

    this.updateParticles(delta, seconds)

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

    this.ringAge += delta
    this.shockwave.visible = this.ringAge < RING_MS
    if (this.shockwave.visible) {
      const t = this.ringAge / RING_MS
      this.shockwave.scale.setScalar(0.3 + 2.2 * Math.sqrt(t))
      this.shockwave.material.opacity = 0.9 * (1 - t)
    }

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
    for (const p of this.particles) this.refs.scene.remove(p.mesh)
    this.particles.length = 0
    for (const text of this.texts) text.node.remove()
    this.texts.length = 0
    this.squashed.clear()
    this.trauma = 0
    this.shake = { x: 0, z: 0 }
    this.flashAlpha = 0
    this.flash.style.opacity = '0'
    this.slashAge = SLASH_MS
    this.ringAge = RING_MS
    this.slash.visible = false
    this.shockwave.visible = false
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
    this.refs.scene.remove(this.slash, this.shockwave)
    for (const mesh of [this.slash, this.shockwave]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    for (const material of this.materials.values()) material.dispose()
    this.cube.dispose()
    this.coin.dispose()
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

    switch (event.kind) {
      case 'swing': {
        if (reduced) return
        const radius = toWorld(HEROES[state.heroId].attack.range)
        this.slash.scale.setScalar(radius)
        this.slashFrom = -Math.atan2(hero.faceY, hero.faceX)
        this.slashAge = 0
        return
      }
      case 'hurt':
        flash('255, 40, 40', 0.65)
        shake(0.16)
        if (!reduced) this.heroSquash = SQUASH_MS
        burst({ count: 8, colors: [COLORS.heroHurt, 0xd63a30], speed: 2.2, up: 2.5 })
        this.text(here, 1, `-${event.amount ?? 0}`, 'hurt')
        return
      case 'barrier-hit':
        burst({ count: 10, colors: [COLORS.barrier, 0xffffff], speed: 2.8, up: 1.5, size: 0.08 })
        return
      case 'wood-hit':
        burst({ count: 5, colors: this.debris(), speed: 1.8, up: 2.5, height: 0.6 })
        return
      case 'wood-break':
        shake(0.07)
        burst({ count: 18, colors: this.debris(), speed: 2.8, up: 3.5, size: 0.17, life: 750, height: 0.5 })
        return
      case 'enemy-hit':
      case 'enemy-down': {
        const kind = event.guardian === undefined ? undefined : state.guardians[event.guardian]?.kind
        const color = kind ? GUARDIAN_STYLE[kind].color : 0xffffff
        const tone = event.advantage === 1 ? 'strong' : event.advantage === -1 ? 'weak' : 'hit'
        this.text(at, 1.1, String(event.amount ?? 0), tone)
        if (event.kind === 'enemy-hit') {
          squash()
          burst({ count: 5, colors: [0xffffff, color], speed: 2.4, up: 2, size: 0.08, height: 0.5 })
        } else {
          shake(0.09)
          burst({ count: 22, colors: [color, color, 0xffffff], speed: 3, up: 3.8, size: 0.18, life: 850, height: 0.5 })
        }
        return
      }
      case 'explosion':
        flash('255, 150, 40', 0.7)
        shake(0.32)
        if (!reduced) {
          this.shockwave.position.set(at.x, 0.1, at.z)
          this.ringAge = 0
        }
        burst({ count: 34, colors: [0xff8a1f, 0xffd23c, 0x4a3a32], speed: 4.2, up: 4.5, size: 0.19, life: 800 })
        return
      case 'fire':
        burst({ count: 9, colors: [0xff8a1f, 0xffd23c], speed: 0.8, up: 2, gravity: -1, size: 0.09, life: 600 })
        return
      case 'heal':
        burst({ count: 8, colors: [0x8dff9a, 0xe9ffd0], speed: 0.8, up: 1.4, gravity: 0, size: 0.08, life: 650, height: 0.4 })
        return
      case 'guard':
        burst({ count: 14, colors: [COLORS.heroGuard, 0xffffff], speed: 1.6, up: 2, gravity: 2, size: 0.09 })
        return
      case 'barrier':
        burst({ count: 16, colors: [COLORS.barrier], speed: 1.4, up: 2.2, gravity: 1, size: 0.1, life: 700 })
        return
      case 'whirlwind':
        shake(0.06)
        burst({ count: 26, colors: [0xffffff, 0xbcd4ff], speed: 4.5, up: 0.6, gravity: 1, size: 0.09, life: 380, height: 0.45 })
        return
      case 'charge':
      case 'roll':
        burst({ count: 14, colors: [0xb8a98c, 0x8d8270], speed: 1.4, up: 1.2, gravity: 3, size: 0.14, height: 0.12 })
        return
      case 'volley':
        // Une seule flèche, lâchée vers le ciel au bout de la charge.
        burst({ count: 1, colors: [COLORS.heroArrow], speed: 0, up: 9, gravity: 0, size: 0.16, life: 450, height: 0.9, wait: VOLLEY_RELEASE_MS })
        burst({ count: 6, colors: [COLORS.heroArrow, 0xffffff], speed: 1.2, up: 2, gravity: 1, size: 0.05, life: 300, height: 0.9, wait: VOLLEY_RELEASE_MS })
        return
      case 'disarm':
        burst({ count: 20, colors: [COLORS.trap.disarmed, 0x9fc4e0], speed: 3.5, up: 1, gravity: 1, size: 0.1, life: 500 })
        return
      case 'blink': {
        const puff = { count: 16, colors: [COLORS.heroBolt, 0xffffff], speed: 1.8, up: 1.8, gravity: 1, size: 0.11 }
        burst(puff, { x: toWorld(hero.fxX), z: toWorld(hero.fxY) })
        burst(puff, here)
        return
      }
      case 'fireball': {
        // La boule met un moment à arriver : ses éclats attendent avec elle.
        const distance = Math.hypot(hero.fxX - hero.fxFromX, hero.fxY - hero.fxFromY)
        const wait = (distance / SHOT_SPEED.fireball / TICK_RATE) * 1000
        burst(
          { count: 30, colors: [COLORS.fireball, 0xffd23c, 0xff4a1a], speed: 3.8, up: 3, size: 0.17, life: 600, wait, height: 0.4 },
          { x: hero.fxX / UNIT, z: hero.fxY / UNIT },
        )
        return
      }
      case 'victory': {
        flash('255, 210, 60', 0.6)
        const treasure = { x: this.refs.room.treasure.x + 0.5, z: this.refs.room.treasure.y + 0.5 }
        for (let wave = 0; wave < 4; wave++) {
          burst({ count: 18, colors: [COLORS.treasure, 0xffe27a, 0xe0a010], speed: 2, up: 5.5, size: 0.14, life: 1500, wait: wave * 180, height: 0.5, coin: true }, treasure)
        }
        return
      }
      case 'defeat':
        flash('150, 0, 0', 0.9)
        shake(0.22)
        this.container.classList.add('raid-lost')
        this.fallAge = reduced ? FALL_MS : 0
        burst({ count: 24, colors: [COLORS.hero[state.heroId], 0xd63a30], speed: 2.4, up: 3.5, size: 0.15, life: 900, height: 0.4 })
        return
    }
  }

  private debris(): number[] {
    return this.refs.models ? [0x9a978f, 0x716e69, 0xc5df5c] : [COLORS.barricade, COLORS.barricadeDamaged, 0xb98a55]
  }

  private material(color: number): MeshBasicMaterial {
    let material = this.materials.get(color)
    if (!material) {
      material = new MeshBasicMaterial({ color })
      this.materials.set(color, material)
    }
    return material
  }

  private burst(at: { x: number; z: number }, spec: Burst): void {
    const count = Math.min(spec.count, MAX_PARTICLES - this.particles.length)
    for (let i = 0; i < count; i++) {
      const mesh = new Mesh(spec.coin ? this.coin : (this.cube as BufferGeometry), this.material(spec.colors[i % spec.colors.length]!))
      const angle = this.random() * Math.PI * 2
      const speed = spec.speed * (0.4 + this.random() * 0.6)
      const size = (spec.size ?? 0.13) * (0.7 + this.random() * 0.6)
      mesh.position.set(at.x, spec.height ?? 0.3, at.z)
      mesh.rotation.set(this.random() * 3, this.random() * 3, this.random() * 3)
      mesh.scale.setScalar(size)
      mesh.visible = !spec.wait
      this.refs.scene.add(mesh)
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: spec.up * (0.5 + this.random() * 0.5),
        vz: Math.sin(angle) * speed,
        gravity: spec.gravity ?? 11,
        size,
        age: 0,
        life: (spec.life ?? 500) * (0.7 + this.random() * 0.3),
        wait: spec.wait ?? 0,
      })
    }
  }

  private updateParticles(delta: number, seconds: number): void {
    let kept = 0
    for (const p of this.particles) {
      if (p.wait > 0) {
        p.wait -= delta
        p.mesh.visible = p.wait <= 0
        this.particles[kept++] = p
        continue
      }
      p.age += delta
      if (p.age >= p.life) {
        this.refs.scene.remove(p.mesh)
        continue
      }
      p.vy -= p.gravity * seconds
      p.mesh.position.x += p.vx * seconds
      p.mesh.position.y += p.vy * seconds
      p.mesh.position.z += p.vz * seconds
      // Rebond mou sur le sol.
      if (p.mesh.position.y < p.size / 2 && p.vy < 0) {
        p.mesh.position.y = p.size / 2
        p.vy *= -0.35
        p.vx *= 0.6
        p.vz *= 0.6
      }
      p.mesh.rotation.x += seconds * 7
      p.mesh.rotation.z += seconds * 5
      // Plein pendant la première moitié de sa vie, puis il rétrécit.
      p.mesh.scale.setScalar(p.size * Math.min(1, 2 * (1 - p.age / p.life)))
      this.particles[kept++] = p
    }
    this.particles.length = kept
  }

  // Écrasement au coup reçu et bascule à la mort : pour le cylindre de secours, le héros animé a ses propres clips.
  private updateHero(delta: number): void {
    const mesh = this.refs.heroBody
    this.heroSquash = Math.max(0, this.heroSquash - delta)
    if (!mesh) return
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
