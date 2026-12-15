import { MINER_CELLS_PER_HOUR, mineLayout } from '@pylfaur/sim'
import type { MineLayout, MineStatus } from '@pylfaur/sim'
import type { WorkshopInfo } from '../profile-api.ts'
import { liveWorkshop } from '../workshop-live.ts'

// La mine vue de dessus, en canevas 2D : une grille de cases, un escalier en haut, des mineurs qui marchent vers la prochaine case et
// la creusent. Tout est déduit de l'état du serveur et de l'heure (`liveWorkshop`) : la carte montre exactement ce que le serveur compte.
// Un mineur met 15 minutes par case : le pic tourne en boucle sur la case visée, avec sa barre de progression, et le mineur ne marche
// que lorsqu'une case s'ouvre. La grille est propre à chaque compte (`mineLayout`) ; rien de ce qui est dessiné ne change les gains.

const HOUR_MS = 3_600_000

// --- Disposition ---------------------------------------------------------------------------------------------------------------

// Hauteur de l'escalier au-dessus de la grille, en cases.
export const STAIRS_HEIGHT = 0.9

export interface MineGeometry {
  side: number
  // Taille d'une case en pixels.
  cell: number
  originX: number
  originY: number
}

// La grille entière et son escalier tiennent dans le canevas, centrés.
export function mineGeometry(width: number, height: number, side: number): MineGeometry {
  const margin = Math.max(6, Math.round(Math.min(width, height) * 0.03))
  const cell = Math.max(4, Math.floor(Math.min((width - 2 * margin) / side, (height - 2 * margin) / (side + STAIRS_HEIGHT))))
  const originX = Math.round((width - cell * side) / 2)
  const originY = Math.round(margin + STAIRS_HEIGHT * cell + (height - 2 * margin - (side + STAIRS_HEIGHT) * cell) / 2)
  return { side, cell, originX, originY }
}

// Coordonnées en « unités de case » (le centre de la case x, y est x + 0,5, y + 0,5 ; l'escalier est au-dessus, v < 0) vers pixels.
export const toPixels = (geometry: MineGeometry, u: number, v: number): { x: number; y: number } => ({
  x: geometry.originX + u * geometry.cell,
  y: geometry.originY + v * geometry.cell,
})

export const cellColumn = (index: number, side: number): number => index % side
export const cellRow = (index: number, side: number): number => Math.floor(index / side)

// --- État dessiné à un instant ------------------------------------------------------------------------------------------------

export interface Spot {
  u: number
  v: number
}

export interface MinerPlan {
  id: number
  // Case que ce mineur creuse en ce moment ; null s'il n'y en a plus (grille finie) : il attend à l'escalier.
  target: number | null
  // Avancement du creusage de cette case, de 0 à 1.
  progress: number
  // Où il se tient pour creuser.
  goal: Spot
}

export interface MineFrame {
  depth: number
  layout: MineLayout
  // Nombre de cases creusées : ce sont les `dug` premières de `layout.order`.
  dug: number
  status: MineStatus
  miners: readonly MinerPlan[]
  // Rang de chaque case dans l'ordre de creusage ; une case est creusée quand son rang est sous `dug`.
  rank: Uint16Array
}

interface CachedLayout {
  seed: number
  depth: number
  layout: MineLayout
  rank: Uint16Array
}

let cached: CachedLayout | null = null

function layoutOf(seed: number, depth: number): CachedLayout {
  if (cached && cached.seed === seed && cached.depth === depth) return cached
  const layout = mineLayout(seed, depth)
  const rank = new Uint16Array(layout.order.length)
  layout.order.forEach((cell, i) => {
    rank[cell] = i
  })
  cached = { seed, depth, layout, rank }
  return cached
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n))

// Où l'escalier s'ouvre : au-dessus de la case d'entrée.
export const stairsSpot = (layout: MineLayout): Spot => ({ u: cellColumn(layout.entry, layout.side) + 0.5, v: -STAIRS_HEIGHT / 2 })

// Ce que fait chaque mineur : le mineur m creuse la case de rang `k` quand k ≡ m (mod n) parmi les n prochaines. Cette règle ne change pas
// quand une case s'ouvre, donc un mineur garde sa case jusqu'au bout et reprend la suivante qui lui revient.
export function mineFrame(workshop: WorkshopInfo, stock: { wood: number; stone: number }, nowMs: number): MineFrame {
  const live = liveWorkshop(stock, workshop, nowMs)
  const { depth, dug } = live.mine
  const { layout, rank } = layoutOf(workshop.mine.seed, depth)
  const cells = layout.order.length
  const cap = workshop.warehouse.cap
  const status: MineStatus = dug >= cells ? 'finished' : cap - live.mine.stone < workshop.mine.stonePerCell ? 'full' : 'digging'
  const n = workshop.miners

  // Part de case en cours, de 0 à 1 : l'heure écoulée depuis le dernier instant compté, au rythme de tous les mineurs.
  const perHour = n * MINER_CELLS_PER_HOUR
  const fraction = status === 'digging' && perHour > 0 ? clamp01(((Math.max(nowMs, workshop.nowMs) - live.mine.atMs) * perHour) / HOUR_MS) : 0

  const stairs = stairsSpot(layout)
  const miners: MinerPlan[] = []
  for (let m = 0; m < n; m++) {
    const j = (((m - dug) % n) + n) % n
    const k = dug + j
    if (k >= cells) {
      // Plus de case : il attend à l'escalier, les mineurs côte à côte.
      miners.push({ id: m, target: null, progress: 0, goal: { u: stairs.u + (m - (n - 1) / 2) * Math.min(0.32, 3 / n), v: stairs.v } })
      continue
    }
    const target = layout.order[k] as number
    // Chaque case met `n` parts de case à s'ouvrir, et la suivante de la file s'ouvre une part plus tard.
    miners.push({ id: m, target, progress: clamp01(1 - (j + 1 - fraction) / n), goal: standingSpot(layout, rank, dug, target, m) })
  }
  return { depth, layout, dug, status, miners, rank }
}

// La case creusée voisine de la cible d'où le mineur travaille (l'escalier pour la première case) ; sinon la case creusée la plus proche.
function standingSpot(layout: MineLayout, rank: Uint16Array, dug: number, target: number, miner: number): Spot {
  const { side, entry } = layout
  const x = cellColumn(target, side)
  const y = cellRow(target, side)
  if (target === entry) return { u: x + 0.5, v: -0.15 }

  const neighbours = ([[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]] as const)
    .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < side && ny < side && (rank[ny * side + nx] as number) < dug)
    .map(([nx, ny]) => ({ nx, ny }))
  let stand = neighbours.length > 0 ? neighbours[miner % neighbours.length] : undefined
  if (!stand) {
    // Les voisins de la cible sont eux-mêmes en cours de creusage : on se tient sur la case creusée la plus proche.
    let best = Infinity
    for (let i = 0; i < dug; i++) {
      const cell = layout.order[i] as number
      const nx = cellColumn(cell, side)
      const ny = cellRow(cell, side)
      const distance = Math.abs(nx - x) + Math.abs(ny - y)
      if (distance < best) {
        best = distance
        stand = { nx, ny }
      }
    }
  }
  if (!stand) return { u: x + 0.5, v: -0.15 }
  // Un peu vers la cible, comme pour la creuser.
  return { u: stand.nx + 0.5 + (x - stand.nx) * 0.18, v: stand.ny + 0.5 + (y - stand.ny) * 0.18 }
}

// --- Dessin --------------------------------------------------------------------------------------------------------------------

export const COLORS = {
  plate: '#141114',
  rock: '#2c2729',
  rockAlt: '#352f32',
  edge: '#0a090c',
  floor: '#6a5f5a',
  floorAlt: '#5f5551',
  vein: '#8fd3e8',
  amber: '#f5b041',
  red: '#ff3b2a',
  metal: '#8d8278',
  body: '#3b3436',
} as const

// Pas de cercle dans cette direction artistique : un octogone le remplace.
function octagon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const k = r * 0.414
  ctx.beginPath()
  ctx.moveTo(cx - k, cy - r)
  ctx.lineTo(cx + k, cy - r)
  ctx.lineTo(cx + r, cy - k)
  ctx.lineTo(cx + r, cy + k)
  ctx.lineTo(cx + k, cy + r)
  ctx.lineTo(cx - k, cy + r)
  ctx.lineTo(cx - r, cy + k)
  ctx.lineTo(cx - r, cy - k)
  ctx.closePath()
}

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(cx, cy - r)
  ctx.lineTo(cx + r, cy)
  ctx.lineTo(cx, cy + r)
  ctx.lineTo(cx - r, cy)
  ctx.closePath()
}

export interface MineAnimation {
  // Secondes, pour les balancements et les pulsations.
  time: number
  // Où sont les mineurs à l'écran (ils marchent vers leur but).
  positions: readonly Spot[]
  // Apparition de la grille après une descente, de 0 à 1.
  appear: number
}

export function drawMine(ctx: CanvasRenderingContext2D, frame: MineFrame, geometry: MineGeometry, width: number, height: number, anim: MineAnimation): void {
  const { side, cell, originX, originY } = geometry
  ctx.clearRect(0, 0, width, height)
  ctx.save()
  if (anim.appear < 1) {
    // La nouvelle grille se déploie depuis son centre.
    const cx = originX + (cell * side) / 2
    const cy = originY + (cell * side) / 2
    const scale = 0.9 + 0.1 * anim.appear
    ctx.globalAlpha = anim.appear
    ctx.translate(cx, cy)
    ctx.scale(scale, scale)
    ctx.translate(-cx, -cy)
  }

  const gridSize = cell * side
  ctx.fillStyle = COLORS.plate
  ctx.fillRect(originX - 3, originY - 3, gridSize + 6, gridSize + 6)

  const { layout, rank, dug } = frame
  const veins = new Set(layout.veins)
  for (let index = 0; index < side * side; index++) {
    const x = cellColumn(index, side)
    const y = cellRow(index, side)
    const px = originX + x * cell
    const py = originY + y * cell
    const open = (rank[index] as number) < dug
    ctx.fillStyle = open ? ((x + y) % 2 === 0 ? COLORS.floor : COLORS.floorAlt) : (x * 7 + y * 13) % 3 === 0 ? COLORS.rockAlt : COLORS.rock
    ctx.fillRect(px, py, cell, cell)
    if (!open) {
      ctx.strokeStyle = COLORS.edge
      ctx.lineWidth = 1
      ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1)
      if (veins.has(index)) {
        ctx.fillStyle = COLORS.vein
        diamond(ctx, px + cell * 0.5, py + cell * 0.5, cell * 0.2)
        ctx.fill()
        ctx.strokeStyle = COLORS.edge
        ctx.stroke()
      }
    }
  }

  // Cases en cours de creusage : fissures qui s'étendent et barre d'avancement.
  for (const miner of frame.miners) {
    if (miner.target === null) continue
    const px = originX + cellColumn(miner.target, side) * cell
    const py = originY + cellRow(miner.target, side) * cell
    ctx.strokeStyle = COLORS.edge
    ctx.lineWidth = Math.max(1, cell * 0.06)
    const cracks = Math.ceil(miner.progress * 3)
    for (let i = 0; i < cracks; i++) {
      ctx.beginPath()
      ctx.moveTo(px + cell * (0.2 + 0.3 * i), py + cell * 0.15)
      ctx.lineTo(px + cell * (0.35 + 0.25 * i), py + cell * (0.45 + 0.1 * i))
      ctx.lineTo(px + cell * (0.25 + 0.3 * i), py + cell * 0.75)
      ctx.stroke()
    }
    ctx.fillStyle = COLORS.edge
    ctx.fillRect(px + cell * 0.12, py + cell * 0.8, cell * 0.76, Math.max(3, cell * 0.1))
    ctx.fillStyle = COLORS.amber
    ctx.fillRect(px + cell * 0.14, py + cell * 0.8 + 1, Math.max(0, cell * 0.72 * miner.progress), Math.max(1, cell * 0.1 - 2))
  }

  drawStairs(ctx, frame, geometry)

  // Contour : il pulse quand la grille est finie (les mineurs attendent qu'on paie la descente), il s'éteint quand l'entrepôt est plein.
  if (frame.status !== 'digging') {
    const pulse = frame.status === 'finished' ? 0.55 + 0.45 * Math.sin(anim.time * 3) : 0.5
    ctx.globalAlpha = (anim.appear < 1 ? anim.appear : 1) * pulse
    ctx.strokeStyle = frame.status === 'finished' ? COLORS.amber : COLORS.metal
    ctx.lineWidth = 3
    ctx.strokeRect(originX - 1.5, originY - 1.5, gridSize + 3, gridSize + 3)
    ctx.globalAlpha = anim.appear < 1 ? anim.appear : 1
  }

  frame.miners.forEach((miner, i) => {
    const spot = anim.positions[i] ?? miner.goal
    const { x, y } = toPixels(geometry, spot.u, spot.v)
    drawMiner(ctx, x, y, cell, miner, anim.time + i * 0.7, Math.hypot(spot.u - miner.goal.u, spot.v - miner.goal.v) < 0.05)
  })
  ctx.restore()
}

function drawStairs(ctx: CanvasRenderingContext2D, frame: MineFrame, geometry: MineGeometry): void {
  const { cell, originX, originY } = geometry
  const x = originX + cellColumn(frame.layout.entry, frame.layout.side) * cell
  const top = originY - STAIRS_HEIGHT * cell
  ctx.fillStyle = COLORS.edge
  ctx.fillRect(x - 2, top, cell + 4, STAIRS_HEIGHT * cell)
  ctx.fillStyle = COLORS.metal
  for (let step = 0; step < 3; step++) ctx.fillRect(x + 2, top + 2 + step * ((STAIRS_HEIGHT * cell - 4) / 3), cell - 4, Math.max(2, cell * 0.14))
  ctx.fillStyle = COLORS.red
  ctx.fillRect(x - 2, top, 3, 3)
  ctx.fillRect(x + cell - 1, top, 3, 3)
}

function drawMiner(ctx: CanvasRenderingContext2D, x: number, y: number, cell: number, miner: MinerPlan, time: number, working: boolean): void {
  const size = cell * 0.3
  ctx.fillStyle = COLORS.body
  ctx.strokeStyle = COLORS.edge
  ctx.lineWidth = Math.max(1, cell * 0.05)
  ctx.fillRect(x - size * 0.7, y - size * 0.1, size * 1.4, size * 1.1)
  ctx.strokeRect(x - size * 0.7, y - size * 0.1, size * 1.4, size * 1.1)
  ctx.fillStyle = COLORS.amber
  octagon(ctx, x, y - size * 0.45, size * 0.62)
  ctx.fill()
  ctx.stroke()
  // Le pic balance quand le mineur est arrivé à sa case ; sinon il le porte.
  if (miner.target !== null) {
    const angle = working ? -0.9 + 0.9 * Math.sin(time * 6) : -1.2
    ctx.strokeStyle = COLORS.metal
    ctx.lineWidth = Math.max(1.5, cell * 0.07)
    ctx.beginPath()
    ctx.moveTo(x + size * 0.6, y + size * 0.2)
    ctx.lineTo(x + size * 0.6 + Math.cos(angle) * size * 1.5, y + size * 0.2 + Math.sin(angle) * size * 1.5)
    ctx.stroke()
  }
}

// --- Boucle d'animation -------------------------------------------------------------------------------------------------------

export interface WorkshopMapOptions {
  reducedMotion?: boolean
  // Horloge de l'appareil en millisecondes (temps réel), remplaçable dans les tests.
  now?: () => number
}

const FRAME_SECONDS = 1 / 30
// Vitesse des mineurs, en cases par seconde.
const WALK_SPEED = 3
const APPEAR_SECONDS = 0.9

// Anime le canevas. Sans contexte 2D (vieux navigateur, tests), il ne dessine rien.
export class WorkshopMap {
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly now: () => number
  private reducedMotion: boolean
  private workshop: WorkshopInfo | null = null
  private stock = { wood: 0, stone: 0 }
  private offset = 0
  private positions: Spot[] = []
  private frame: MineFrame | null = null
  private shownDepth = 0
  private appearStart = -Infinity
  private frameId = 0
  private lastDraw = -Infinity
  private lastTime = 0
  private disposed = false
  private width = 0
  private height = 0
  private ratio = 1

  constructor(private readonly canvas: HTMLCanvasElement, options: WorkshopMapOptions = {}) {
    this.ctx = canvas.getContext('2d')
    this.reducedMotion = options.reducedMotion ?? false
    this.now = options.now ?? (() => Date.now())
    this.resize()
  }

  // Nouvel état du serveur : `receivedAtMs` est l'heure de l'appareil à la réception, pour recaler l'horloge.
  setWorkshop(workshop: WorkshopInfo, stock: { wood: number; stone: number }, receivedAtMs: number = this.now()): void {
    this.workshop = workshop
    this.stock = stock
    this.offset = workshop.nowMs - receivedAtMs
    // Les mineurs ne sautent pas à leur place : ils continuent de marcher depuis où ils sont.
    this.stop()
    this.draw()
    this.schedule()
  }

  resize(): void {
    this.width = this.canvas.clientWidth || 300
    this.height = this.canvas.clientHeight || 300
    this.ratio = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.round(this.width * this.ratio)
    this.canvas.height = Math.round(this.height * this.ratio)
    this.draw(true)
  }

  setReducedMotion(reduced: boolean): void {
    if (reduced === this.reducedMotion || this.disposed) return
    this.reducedMotion = reduced
    this.stop()
    this.draw(true)
    this.schedule()
  }

  // Ce que la carte montre en ce moment, pour les tests.
  get current(): MineFrame | null {
    return this.frame
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stop()
  }

  // `snap` : les mineurs sont placés tout de suite à leur but (redimensionnement, descente, animations réduites, première image).
  private draw(snap = false): void {
    if (!this.ctx || this.disposed || !this.workshop) return
    const seconds = this.now() / 1000
    const dt = Math.min(0.1, Math.max(0, seconds - this.lastTime))
    this.lastTime = seconds
    const frame = mineFrame(this.workshop, this.stock, this.now() + this.offset)

    if (frame.depth !== this.shownDepth) {
      // Première image : pas d'apparition ; une descente : la nouvelle grille se déploie.
      if (this.shownDepth !== 0 && !this.reducedMotion) this.appearStart = seconds
      this.shownDepth = frame.depth
      snap = true
    }
    this.frame = frame

    const instant = snap || this.reducedMotion || this.positions.length !== frame.miners.length
    this.positions = frame.miners.map((miner, i) => {
      const from = this.positions[i]
      if (instant || !from) return { ...miner.goal }
      const du = miner.goal.u - from.u
      const dv = miner.goal.v - from.v
      const distance = Math.hypot(du, dv)
      const step = WALK_SPEED * dt
      return distance <= step ? { ...miner.goal } : { u: from.u + (du / distance) * step, v: from.v + (dv / distance) * step }
    })

    const appear = this.reducedMotion ? 1 : clamp01((seconds - this.appearStart) / APPEAR_SECONDS)
    const geometry = mineGeometry(this.width, this.height, frame.layout.side)
    this.ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    drawMine(this.ctx, frame, geometry, this.width, this.height, { time: this.reducedMotion ? 0 : seconds, positions: this.positions, appear })
  }

  private schedule(): void {
    if (this.disposed || this.reducedMotion || !this.ctx || !this.workshop) return
    this.frameId = requestAnimationFrame(this.loop)
  }

  private stop(): void {
    if (this.frameId !== 0) cancelAnimationFrame(this.frameId)
    this.frameId = 0
  }

  private readonly loop = (): void => {
    this.frameId = 0
    const seconds = this.now() / 1000
    if (seconds - this.lastDraw >= FRAME_SECONDS) {
      this.lastDraw = seconds
      this.draw()
    }
    this.schedule()
  }
}
