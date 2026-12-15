import { createRng, nextInt } from '@pylfaur/sim'
import type { WorkshopInfo } from '../profile-api.ts'
import { MapLoop, clamp01 } from './map-loop.ts'
import type { MapLoopOptions } from './map-loop.ts'

// La clairière vue de dessus : des arbres que les bûcherons coupent à tour de rôle, et qui repoussent. Le bois du joueur vient du serveur
// (6 par heure et par bûcheron) ; ce qui est dessiné est un décor qui ne dépend que de l'heure et du nombre de bûcherons : même heure,
// même image, rien à mémoriser. La disposition des arbres est propre à chaque compte (même graine que la mine).

export const TREE_COUNT = 12
const COLUMNS = 4
const ROWS = 3

// Durée d'un tour (marcher, couper, abattre) en secondes : un décor, pas le vrai rythme de production.
export const CYCLE_SECONDS = 18
// Un bûcheron démarre un peu après le précédent : ils ne bougent pas tous ensemble.
const STAGGER = 0.2
const WALK_END = 0.25
const CHOP_END = 0.75
const FALL_END = 0.85
const GROW_FRACTION = 0.3

export interface TreeSpot {
  u: number
  v: number
  // Taille relative, de 0,8 à 1,1.
  size: number
}

// Coordonnées dans le carré de la clairière : u et v de 0 à 1 ; le bas reste libre pour les pas des bûcherons.
export function treeSpots(seed: number): TreeSpot[] {
  const rng = createRng((seed ^ 0x5bd1e995) >>> 0)
  const jitter = (): number => (nextInt(rng, 1000) / 1000 - 0.5) * 0.1
  return Array.from({ length: TREE_COUNT }, (_, k) => ({
    u: (((k % COLUMNS) + 0.5) / COLUMNS) + jitter(),
    v: 0.1 + (Math.floor(k / COLUMNS) + 0.5) / ROWS * 0.72 + jitter(),
    size: 0.8 + nextInt(rng, 31) / 100,
  }))
}

const mod = (n: number, m: number): number => ((n % m) + m) % m

export type CutterAction = 'walk' | 'chop' | 'fall' | 'idle'

export interface CutterView {
  id: number
  u: number
  v: number
  action: CutterAction
  // De 0 à 1 pendant la coupe : sert à balancer la hache.
  chop: number
  facing: -1 | 1
}

export type TreeState = 'standing' | 'falling' | 'stump'

export interface TreeView extends TreeSpot {
  state: TreeState
  // Chute de 0 à 1 ; pousse de 0,4 à 1.
  fall: number
  grow: number
}

export interface ClearingFrame {
  trees: TreeView[]
  cutters: CutterView[]
}

// Le bûcheron j coupe, au tour c, l'arbre (j + c × n) modulo le nombre d'arbres : à un tour donné, deux bûcherons ne visent jamais le même.
const treeOf = (lumberjack: number, cycle: number, count: number): number => mod(lumberjack + cycle * count, TREE_COUNT)
// Quel bûcheron (sur n) coupe l'arbre k au tour c, s'il y en a un.
const cutterOf = (tree: number, cycle: number, count: number): number | null => {
  const j = mod(tree - cycle * count, TREE_COUNT)
  return j < count ? j : null
}

const standSpot = (spot: TreeSpot, lumberjack: number): { u: number; v: number } => ({
  u: spot.u + (lumberjack % 2 === 0 ? -1 : 1) * 0.07 * spot.size,
  v: spot.v + 0.06,
})

// Phase d'un bûcheron dans son tour, de 0 à 1 (après son départ décalé).
const phaseOf = (lumberjack: number, progress: number): number => clamp01((progress - ((lumberjack * 0.618) % 1) * STAGGER) / (1 - STAGGER))

export function clearingFrame(workshop: { lumberjacks: number }, spots: readonly TreeSpot[], nowMs: number): ClearingFrame {
  const n = Math.min(workshop.lumberjacks, TREE_COUNT)
  const t = nowMs / 1000 / CYCLE_SECONDS
  const cycle = Math.floor(t)
  const progress = t - cycle

  const cutters: CutterView[] = []
  for (let j = 0; j < n; j++) {
    const q = phaseOf(j, progress)
    const spot = spots[treeOf(j, cycle, n)] as TreeSpot
    const previous = spots[treeOf(j, cycle - 1, n)] as TreeSpot
    const here = standSpot(spot, j)
    const from = standSpot(previous, j)
    const walking = q < WALK_END
    const k = walking ? q / WALK_END : 1
    const action: CutterAction = walking ? 'walk' : q < CHOP_END ? 'chop' : q < FALL_END ? 'fall' : 'idle'
    cutters.push({
      id: j,
      u: from.u + (here.u - from.u) * k,
      v: from.v + (here.v - from.v) * k,
      action,
      chop: action === 'chop' ? (q - WALK_END) / (CHOP_END - WALK_END) : 0,
      facing: j % 2 === 0 ? 1 : -1,
    })
  }

  const trees: TreeView[] = spots.map((spot, k) => {
    const now = cutterOf(k, cycle, n)
    const last = cutterOf(k, cycle - 1, n)
    const before = cutterOf(k, cycle - 2, n)
    if (now !== null) {
      const q = phaseOf(now, progress)
      if (q >= FALL_END) return { ...spot, state: 'stump', fall: 1, grow: 1 }
      if (q >= CHOP_END) return { ...spot, state: 'falling', fall: (q - CHOP_END) / (FALL_END - CHOP_END), grow: 1 }
      return { ...spot, state: 'standing', fall: 0, grow: 1 }
    }
    if (last !== null) return { ...spot, state: 'stump', fall: 1, grow: 1 }
    // Un arbre coupé il y a deux tours repousse au début de celui-ci.
    const grow = before !== null ? 0.4 + 0.6 * clamp01(progress / GROW_FRACTION) : 1
    return { ...spot, state: 'standing', fall: 0, grow }
  })
  return { trees, cutters }
}

// --- Dessin --------------------------------------------------------------------------------------------------------------------

export const CLEARING_COLORS = {
  ground: '#18221b',
  tuft: '#223226',
  trunk: '#5a3f2a',
  canopy: '#3f7a45',
  canopyDark: '#2c5732',
  edge: '#0a090c',
  cap: '#ff3b2a',
  body: '#3b3436',
  axe: '#8d8278',
  chip: '#f5b041',
} as const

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

export interface ClearingGeometry {
  x: number
  y: number
  size: number
}

// Le carré de la clairière, centré dans le canevas.
export function clearingGeometry(width: number, height: number): ClearingGeometry {
  const margin = Math.max(6, Math.round(Math.min(width, height) * 0.03))
  const size = Math.max(40, Math.min(width, height) - 2 * margin)
  return { x: Math.round((width - size) / 2), y: Math.round((height - size) / 2), size }
}

export function drawClearing(ctx: CanvasRenderingContext2D, frame: ClearingFrame, geometry: ClearingGeometry, width: number, height: number, time: number): void {
  const { x, y, size } = geometry
  const px = (u: number): number => x + u * size
  const py = (v: number): number => y + v * size
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = CLEARING_COLORS.ground
  ctx.fillRect(x, y, size, size)
  ctx.fillStyle = CLEARING_COLORS.tuft
  for (let i = 0; i < 28; i++) ctx.fillRect(x + ((i * 37) % 100) / 100 * size * 0.96, y + ((i * 61) % 100) / 100 * size * 0.96, size * 0.03, size * 0.012)

  ctx.lineWidth = Math.max(1, size * 0.006)
  ctx.strokeStyle = CLEARING_COLORS.edge
  // De haut en bas : un arbre plus bas cache celui de derrière.
  for (const tree of [...frame.trees].sort((a, b) => a.v - b.v)) {
    const r = size * 0.075 * tree.size * tree.grow
    const bx = px(tree.u)
    const by = py(tree.v)
    ctx.fillStyle = CLEARING_COLORS.trunk
    if (tree.state === 'stump') {
      ctx.fillRect(bx - r * 0.3, by - r * 0.15, r * 0.6, r * 0.3)
      ctx.strokeRect(bx - r * 0.3, by - r * 0.15, r * 0.6, r * 0.3)
      continue
    }
    ctx.save()
    ctx.translate(bx, by)
    // La chute pivote autour du pied de l'arbre et le fait disparaître.
    if (tree.state === 'falling') {
      ctx.rotate(tree.fall * 1.3)
      ctx.globalAlpha = 1 - tree.fall * 0.7
    }
    ctx.fillRect(-r * 0.18, -r * 0.9, r * 0.36, r * 0.9)
    ctx.strokeRect(-r * 0.18, -r * 0.9, r * 0.36, r * 0.9)
    ctx.fillStyle = CLEARING_COLORS.canopy
    octagon(ctx, 0, -r * 1.35, r)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = CLEARING_COLORS.canopyDark
    octagon(ctx, r * 0.25, -r * 1.2, r * 0.5)
    ctx.fill()
    ctx.restore()
  }

  for (const cutter of frame.cutters) {
    const cx = px(cutter.u)
    const cy = py(cutter.v)
    const s = size * 0.032
    ctx.fillStyle = CLEARING_COLORS.body
    ctx.fillRect(cx - s * 0.7, cy - s * 0.1, s * 1.4, s * 1.1)
    ctx.strokeRect(cx - s * 0.7, cy - s * 0.1, s * 1.4, s * 1.1)
    ctx.fillStyle = CLEARING_COLORS.cap
    octagon(ctx, cx, cy - s * 0.45, s * 0.62)
    ctx.fill()
    ctx.stroke()
    // La hache se lève et retombe pendant la coupe ; des éclats de bois partent au choc.
    const swing = cutter.action === 'chop' ? Math.sin(cutter.chop * Math.PI * 2 * 5 + time) : 0.4
    const angle = -0.9 + swing * 0.9
    ctx.strokeStyle = CLEARING_COLORS.axe
    ctx.lineWidth = Math.max(1.5, size * 0.007)
    ctx.beginPath()
    ctx.moveTo(cx + cutter.facing * s * 0.6, cy + s * 0.2)
    ctx.lineTo(cx + cutter.facing * (s * 0.6 + Math.cos(angle) * s * 1.4), cy + s * 0.2 + Math.sin(angle) * s * 1.4)
    ctx.stroke()
    ctx.strokeStyle = CLEARING_COLORS.edge
    ctx.lineWidth = Math.max(1, size * 0.006)
    if (cutter.action === 'chop' && swing > 0.7) {
      ctx.fillStyle = CLEARING_COLORS.chip
      ctx.fillRect(cx + cutter.facing * s * 2, cy - s * 0.2, s * 0.3, s * 0.3)
      ctx.fillRect(cx + cutter.facing * s * 2.4, cy - s * 0.6, s * 0.25, s * 0.25)
    }
  }
}

// --- Boucle d'animation --------------------------------------------------------------------------------------------------------

// Image fixe des animations réduites : les bûcherons au milieu de leur coupe.
const STILL_SECONDS = CYCLE_SECONDS * 0.5

export class ClearingMap extends MapLoop {
  private workshop: WorkshopInfo | null = null
  private offset = 0
  private spots: TreeSpot[] = []
  private frame: ClearingFrame | null = null

  constructor(canvas: HTMLCanvasElement, options: MapLoopOptions = {}) {
    super(canvas, options)
    this.resize()
  }

  setWorkshop(workshop: WorkshopInfo, receivedAtMs: number = this.now()): void {
    if (!this.workshop || this.workshop.mine.seed !== workshop.mine.seed) this.spots = treeSpots(workshop.mine.seed)
    this.workshop = workshop
    this.offset = workshop.nowMs - receivedAtMs
    this.restart()
  }

  // Ce que la carte montre en ce moment, pour les tests.
  get current(): ClearingFrame | null {
    return this.frame
  }

  protected ready(): boolean {
    return this.workshop !== null
  }

  protected render(ctx: CanvasRenderingContext2D, seconds: number): void {
    if (!this.workshop) return
    const nowMs = this.reducedMotion ? STILL_SECONDS * 1000 : this.now() + this.offset
    const frame = clearingFrame(this.workshop, this.spots, nowMs)
    this.frame = frame
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    drawClearing(ctx, frame, clearingGeometry(this.width, this.height), this.width, this.height, this.reducedMotion ? 0 : seconds)
  }
}
