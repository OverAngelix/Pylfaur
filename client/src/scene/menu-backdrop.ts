import anchors from './citadel-anchors.json'

// Décor des menus : la citadelle de nuit est une image rendue par Blender (npm run backdrop), en paysage ou en portrait selon l'écran.
// Par-dessus, un canevas 2D anime ce que l'image ne peut pas : braises qui montent, balises qui clignotent, projecteurs qui balaient
// le ciel et porte qui pulse. Les repères (positions dans l'image, de 0 à 1) viennent du même script Blender.
// Purement décoratif : tout dépend seulement du temps, une même date donne la même image.

export type BackdropVariant = 'wide' | 'tall'
export type Point = readonly [number, number]

export interface BackdropArt {
  src: string
  width: number
  height: number
  // Point de l'image gardé en vue quand l'écran la recadre (object-position).
  focus: Point
  beacons: readonly Point[]
  searchlights: readonly Point[]
  gate: Point
}

const toPoint = (p: number[]): Point => [p[0]!, p[1]!]
const art = (variant: BackdropVariant, focus: Point): BackdropArt => {
  const a = anchors[variant]
  return { src: `/backdrop/citadel-${variant}.webp`, width: a.width, height: a.height, focus, beacons: a.beacons.map(toPoint), searchlights: a.searchlights.map(toPoint), gate: toPoint(a.gate) }
}

export const BACKDROP_ART: Record<BackdropVariant, BackdropArt> = {
  wide: art('wide', [0.72, 0.4]),
  tall: art('tall', [0.5, 0]),
}

export function pickVariant(width: number, height: number): BackdropVariant {
  return width >= height ? 'wide' : 'tall'
}

export interface Cover {
  scale: number
  x: number
  y: number
}

// Même calcul que object-fit: cover avec object-position = focus.
export function coverFit(image: { width: number; height: number; focus: Point }, width: number, height: number): Cover {
  const scale = Math.max(width / image.width, height / image.height)
  return { scale, x: (width - image.width * scale) * image.focus[0], y: (height - image.height * scale) * image.focus[1] }
}

export function toScreen(point: Point, image: { width: number; height: number }, cover: Cover): { x: number; y: number } {
  return { x: cover.x + point[0] * image.width * cover.scale, y: cover.y + point[1] * image.height * cover.scale }
}

// Petit générateur à graine : la disposition des braises ne change pas d'une image à l'autre.
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface EmberSeed { x: number; speed: number; phase: number; sway: number; size: number }
export const EMBER_COUNT = 64
const EMBERS: EmberSeed[] = (() => {
  const random = seeded(11)
  return Array.from({ length: EMBER_COUNT }, () => ({ x: random(), speed: 0.03 + random() * 0.05, phase: random(), sway: 4 + random() * 14, size: 0.8 + random() * 1.8 }))
})()

export interface Ember { x: number; y: number; size: number; alpha: number }

// Braise `index` à l'instant `time` (secondes) dans une zone width × height : elle monte du bas, ondule et s'éteint en haut.
export function emberAt(index: number, time: number, width: number, height: number): Ember {
  const e = EMBERS[index % EMBER_COUNT]!
  const life = (time * e.speed + e.phase) % 1
  return {
    x: e.x * width + Math.sin(time * 0.7 + e.phase * 6.28) * e.sway,
    y: height * (1.02 - life * 1.1),
    size: e.size,
    alpha: Math.min(1, life * 6) * (1 - life) * 0.9,
  }
}

// Balise : deux éclats brefs toutes les 2,4 s, décalés d'une balise à l'autre ; entre deux, une lueur faible.
export function beaconLevel(index: number, time: number): number {
  const t = (time / 2.4 + index * 0.37) % 1
  const flash = (at: number) => Math.max(0, 1 - Math.abs(t - at) / 0.04)
  return Math.max(0.18, flash(0.1), flash(0.22))
}

// Projecteur : balayage lent de part et d'autre de la verticale (radians, 0 = droit vers le haut).
export function beamAngle(index: number, time: number): number {
  return Math.sin(time * 0.35 + index * 2.1) * 0.55 + (index % 2 === 0 ? -0.15 : 0.15)
}

export function gatePulse(time: number): number {
  return 0.55 + 0.45 * Math.sin(time * 1.6) ** 2
}

// Dessine une image des effets. `time` en secondes ; le canevas est à la taille de l'écran multipliée par `ratio`.
export function drawEffects(ctx: CanvasRenderingContext2D, image: BackdropArt, width: number, height: number, ratio: number, time: number): void {
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const cover = coverFit(image, width, height)
  const unit = image.height * cover.scale / 1000
  ctx.globalCompositeOperation = 'lighter'

  image.searchlights.forEach((point, i) => {
    const o = toScreen(point, image, cover)
    const angle = beamAngle(i, time)
    const length = height * 1.3
    const spread = 0.07
    const tip = (a: number) => ({ x: o.x + Math.sin(a) * length, y: o.y - Math.cos(a) * length })
    const left = tip(angle - spread)
    const right = tip(angle + spread)
    const gradient = ctx.createLinearGradient(o.x, o.y, (left.x + right.x) / 2, (left.y + right.y) / 2)
    gradient.addColorStop(0, 'rgba(255, 226, 200, 0.22)')
    gradient.addColorStop(1, 'rgba(255, 226, 200, 0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.moveTo(o.x, o.y)
    ctx.lineTo(left.x, left.y)
    ctx.lineTo(right.x, right.y)
    ctx.closePath()
    ctx.fill()
  })

  const gate = toScreen(image.gate, image, cover)
  const glow = ctx.createRadialGradient(gate.x, gate.y, 0, gate.x, gate.y, 90 * unit)
  glow.addColorStop(0, `rgba(255, 70, 40, ${0.16 * gatePulse(time)})`)
  glow.addColorStop(1, 'rgba(255, 70, 40, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(gate.x - 90 * unit, gate.y - 90 * unit, 180 * unit, 180 * unit)

  image.beacons.forEach((point, i) => {
    const p = toScreen(point, image, cover)
    const level = beaconLevel(i, time)
    const radius = (6 + 14 * level) * unit
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius)
    halo.addColorStop(0, `rgba(255, 90, 60, ${level})`)
    halo.addColorStop(1, 'rgba(255, 40, 20, 0)')
    ctx.fillStyle = halo
    ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2)
  })

  for (let i = 0; i < EMBER_COUNT; i++) {
    const e = emberAt(i, time, width, height)
    if (e.alpha <= 0) continue
    ctx.fillStyle = `rgba(255, 150, 70, ${e.alpha})`
    ctx.beginPath()
    ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
}

export interface MenuBackdropOptions {
  reducedMotion?: boolean
  // Écran flou : image fixe dès le départ.
  paused?: boolean
  // Horloge en secondes, remplaçable dans les tests.
  now?: () => number
}

const FRAME_SECONDS = 1 / 30

// Anime le canevas des effets. Sans contexte 2D (vieux navigateur, tests), il ne dessine rien : l'image suffit.
export class MenuBackdrop {
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly now: () => number
  private reducedMotion: boolean
  private paused: boolean
  private frameId = 0
  private lastDraw = -Infinity
  private disposed = false
  private width = 0
  private height = 0
  private ratio = 1

  constructor(private readonly canvas: HTMLCanvasElement, options: MenuBackdropOptions = {}) {
    this.ctx = canvas.getContext('2d')
    this.reducedMotion = options.reducedMotion ?? false
    this.paused = options.paused ?? false
    this.now = options.now ?? (() => performance.now() / 1000)
    this.resize()
    this.draw()
    this.schedule()
  }

  get variant(): BackdropVariant {
    return pickVariant(this.width, this.height)
  }

  resize(): void {
    this.width = this.canvas.clientWidth || window.innerWidth
    this.height = this.canvas.clientHeight || window.innerHeight
    // Écran flou : image plus légère, la netteté ne se voit pas.
    this.ratio = this.paused ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    this.canvas.width = Math.round(this.width * this.ratio)
    this.canvas.height = Math.round(this.height * this.ratio)
    if (this.frameId === 0) this.draw()
  }

  // Écrans flous (secondaires) : une image fixe suffit, la boucle s'arrête.
  setPaused(paused: boolean): void {
    if (paused === this.paused) return
    this.paused = paused
    this.resize()
    this.stop()
    this.draw()
    this.schedule()
  }

  setReducedMotion(reduced: boolean): void {
    if (reduced === this.reducedMotion || this.disposed) return
    this.reducedMotion = reduced
    this.stop()
    this.draw()
    this.schedule()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stop()
  }

  private draw(): void {
    if (!this.ctx || this.disposed) return
    drawEffects(this.ctx, BACKDROP_ART[this.variant], this.width, this.height, this.ratio, this.reducedMotion ? 12 : this.now())
  }

  private schedule(): void {
    if (this.disposed || this.reducedMotion || this.paused || !this.ctx) return
    this.frameId = requestAnimationFrame(this.frame)
  }

  private stop(): void {
    if (this.frameId !== 0) cancelAnimationFrame(this.frameId)
    this.frameId = 0
  }

  private readonly frame = (): void => {
    this.frameId = 0
    const time = this.now()
    if (time - this.lastDraw >= FRAME_SECONDS) {
      this.lastDraw = time
      this.draw()
    }
    this.schedule()
  }
}
