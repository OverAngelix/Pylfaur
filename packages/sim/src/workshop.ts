import { MATERIALS_LOOT_BASE } from './config.ts'
import { assertCount, regenerate } from './economy.ts'
import type { Treasure } from './economy.ts'
import { createRng, nextInt, nextU32 } from './rng.ts'

// L'Atelier (étape 4g) : une mine et une clairière qui produisent seules du bois et de la pierre, jamais d'horloge ici.
// Tout est en entiers et calculé à la lecture depuis le dernier instant compté (comme le trésor) : le client dessine, le serveur compte.
const HOUR_MS = 3_600_000

export type WorkerKind = 'miner' | 'lumberjack'

export const WORKER_KINDS: readonly WorkerKind[] = ['miner', 'lumberjack']

// Chaque compte commence avec un mineur et un bûcheron : l'Atelier n'est jamais vide.
export const START_WORKERS = 1
export const MINER_CELLS_PER_HOUR = 4
export const LUMBERJACK_WOOD_PER_HOUR = 6

// Le n-ième travailleur coûte n fois le prix de base (le premier est offert). Le nombre maximal suit le niveau du château.
const WORKER_PRICE_BASE: Record<WorkerKind, number> = { miner: 60, lumberjack: 50 }
const WORKER_MAX: Record<WorkerKind, { base: number; perLevel: number }> = {
  miner: { base: 2, perLevel: 1 },
  lumberjack: { base: 1, perLevel: 1 },
}

export function maxWorkers(kind: WorkerKind, level: number): number {
  assertCount('level', level)
  return WORKER_MAX[kind].base + WORKER_MAX[kind].perLevel * level
}

// Prix d'embauche du travailleur suivant quand on en a déjà `owned`.
export function workerPrice(kind: WorkerKind, owned: number): number {
  assertCount('owned', owned)
  if (owned < 1) throw new RangeError('on commence avec au moins un travailleur')
  return WORKER_PRICE_BASE[kind] * (owned + 1)
}

// La mine : des grilles carrées de plus en plus grandes et de plus en plus riches ; la suivante s'ouvre en payant de l'or.
export const MINE_FIRST_SIDE = 6
export const MINE_MAX_SIDE = 12
export const MINE_MAX_DEPTH = 20
const STONE_PER_CELL_BASE = 1
const DESCENT_GOLD_PER_DEPTH_SQUARED = 100

function assertDepth(depth: number): void {
  if (!Number.isInteger(depth) || depth < 1 || depth > MINE_MAX_DEPTH) throw new RangeError(`profondeur inconnue : ${depth}`)
}

export function mineSide(depth: number): number {
  assertDepth(depth)
  return Math.min(MINE_MAX_SIDE, MINE_FIRST_SIDE + depth - 1)
}

export function mineCells(depth: number): number {
  return mineSide(depth) ** 2
}

export function stonePerCell(depth: number): number {
  assertDepth(depth)
  return STONE_PER_CELL_BASE + depth
}

// Prix pour passer de cette profondeur à la suivante ; null tout au fond.
export function descentCost(depth: number): number | null {
  assertDepth(depth)
  return depth >= MINE_MAX_DEPTH ? null : DESCENT_GOLD_PER_DEPTH_SQUARED * depth * depth
}

// L'entrepôt (un seul niveau pour le bois et la pierre) : capacité de chaque ressource et prix en or pour passer au niveau suivant.
export const WAREHOUSE_LEVELS: readonly { cap: number; price?: number }[] = [
  { cap: 400 },
  { cap: 800, price: 300 },
  { cap: 1400, price: 800 },
  { cap: 2200, price: 2000 },
  { cap: 3200, price: 4500 },
  { cap: 4500, price: 9000 },
  { cap: 6200, price: 16000 },
  { cap: 8200, price: 28000 },
  { cap: 10500, price: 45000 },
  { cap: 13000, price: 70000 },
]
export const MAX_WAREHOUSE = WAREHOUSE_LEVELS.length

function assertWarehouse(level: number): void {
  if (!Number.isInteger(level) || level < 1 || level > MAX_WAREHOUSE) throw new RangeError(`niveau d'entrepôt inconnu : ${level}`)
}

export function warehouseCap(level: number): number {
  assertWarehouse(level)
  return (WAREHOUSE_LEVELS[level - 1] as (typeof WAREHOUSE_LEVELS)[number]).cap
}

// Prix pour passer au niveau d'entrepôt suivant ; null au niveau maximum.
export function warehouseUpgradePrice(level: number): number | null {
  assertWarehouse(level)
  return WAREHOUSE_LEVELS[level]?.price ?? null
}

// Plus petit niveau d'entrepôt dont la capacité atteint `amount` ; null si aucun n'y suffit.
export function warehouseLevelFor(amount: number): number | null {
  assertCount('amount', amount)
  const index = WAREHOUSE_LEVELS.findIndex((l) => l.cap >= amount)
  return index === -1 ? null : index + 1
}

export const woodPerHour = (lumberjacks: number): number => {
  assertCount('lumberjacks', lumberjacks)
  return lumberjacks * LUMBERJACK_WOOD_PER_HOUR
}

// Pierre par heure tant que les mineurs creusent la grille de cette profondeur.
export const stonePerHour = (miners: number, depth: number): number => {
  assertCount('miners', miners)
  return miners * MINER_CELLS_PER_HOUR * stonePerCell(depth)
}

export interface MineState {
  depth: number
  // Cases déjà creusées de la grille de cette profondeur (de 0 à `mineCells(depth)`).
  dug: number
  // Pierre en stock.
  stone: number
  // Instant jusqu'auquel le travail des mineurs est compté.
  atMs: number
}

export type MineStatus = 'digging' | 'finished' | 'full'

// Une grille finie attend qu'on paie la descente ; un entrepôt trop plein pour une case de plus arrête aussi les mineurs.
export function mineStatus(state: MineState, cap: number): MineStatus {
  if (state.dug >= mineCells(state.depth)) return 'finished'
  return cap - state.stone < stonePerCell(state.depth) ? 'full' : 'digging'
}

// Les mineurs creusent case par case, la pierre de chaque case va à l'entrepôt. Seules les cases entières comptent : la fraction de case
// en cours reste « en cours », si bien que lire souvent ou rarement donne le même résultat. À l'arrêt (grille finie, entrepôt plein),
// le temps ne s'accumule pas : les mineurs ne rattrapent rien une fois repartis.
export function advanceMine(state: MineState, miners: number, cap: number, nowMs: number): MineState {
  assertCount('dug', state.dug)
  assertCount('stone', state.stone)
  assertCount('miners', miners)
  assertCount('cap', cap)
  assertCount('atMs', state.atMs)
  assertCount('nowMs', nowMs)
  const total = mineCells(state.depth)
  if (state.dug > total) throw new RangeError(`cases creusées au-delà de la grille : ${state.dug} / ${total}`)
  if (nowMs <= state.atMs) return state

  const perCell = stonePerCell(state.depth)
  const canDig = Math.min(total - state.dug, Math.floor(Math.max(0, cap - state.stone) / perCell))
  const perHour = miners * MINER_CELLS_PER_HOUR
  if (canDig === 0 || perHour === 0) return { ...state, atMs: nowMs }

  const byTime = Math.floor(((nowMs - state.atMs) * perHour) / HOUR_MS)
  const cells = Math.min(byTime, canDig)
  return {
    depth: state.depth,
    dug: state.dug + cells,
    stone: state.stone + cells * perCell,
    atMs: cells < byTime ? nowMs : state.atMs + Math.floor((cells * HOUR_MS) / perHour),
  }
}

// Le bois : chaque bûcheron en coupe à heure fixe jusqu'à la capacité de l'entrepôt.
export function advanceWood(wood: Treasure, lumberjacks: number, cap: number, nowMs: number): Treasure {
  return regenerate(wood.amount, wood.atMs, nowMs, cap, woodPerHour(lumberjacks))
}

// Passe à la grille suivante : seulement quand la grille est finie ; les mineurs repartent de l'instant donné.
export function descend(state: MineState, nowMs: number): MineState {
  if (state.dug < mineCells(state.depth)) throw new RangeError('la grille en cours n’est pas finie')
  if (descentCost(state.depth) === null) throw new RangeError('on ne descend pas plus bas')
  return { depth: state.depth + 1, dug: 0, stone: state.stone, atMs: nowMs }
}

// Butin de matériaux d'un raid gagné : peu, réparti entre bois et pierre (l'or reste le gros du butin).
export function raidLoot(defenderLevel: number): { wood: number; stone: number } {
  assertCount('defenderLevel', defenderLevel)
  const total = MATERIALS_LOOT_BASE + defenderLevel
  const wood = Math.floor(total / 2)
  return { wood, stone: total - wood }
}

// Graine de la mine d'un compte : la même à chaque lecture, différente d'un compte à l'autre (FNV-1a sur son identifiant).
export function mineSeedOf(accountId: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < accountId.length; i++) hash = Math.imul(hash ^ accountId.charCodeAt(i), 0x01000193) >>> 0
  return hash
}

export interface MineLayout {
  side: number
  // Case de l'escalier (rangée du haut) : la première creusée.
  entry: number
  // Les cases dans l'ordre où les mineurs les creusent : chacune touche une case déjà creusée. `order[dug]` est la prochaine.
  order: readonly number[]
  // Cases à veine de minerai : décor seulement, chaque case rapporte autant.
  veins: readonly number[]
}

// Forme de la grille d'une profondeur pour un compte : même graine et même profondeur, même grille. Seul le décor varie, pas l'économie.
// Les cases sont numérotées par rangée (index = y × côté + x).
export function mineLayout(seed: number, depth: number): MineLayout {
  const side = mineSide(depth)
  const cells = side * side
  const rng = createRng((seed ^ Math.imul(depth, 0x9e3779b1)) >>> 0)
  nextU32(rng)

  const entry = nextInt(rng, side)
  const queued = new Uint8Array(cells)
  const frontier: number[] = [entry]
  queued[entry] = 1
  const order: number[] = []
  while (frontier.length > 0) {
    const pick = nextInt(rng, frontier.length)
    const cell = frontier[pick] as number
    frontier[pick] = frontier[frontier.length - 1] as number
    frontier.pop()
    order.push(cell)
    const x = cell % side
    const y = Math.floor(cell / side)
    for (const [nx, ny] of [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]] as const) {
      if (nx < 0 || ny < 0 || nx >= side || ny >= side) continue
      const next = ny * side + nx
      if (queued[next]) continue
      queued[next] = 1
      frontier.push(next)
    }
  }

  const veinCount = Math.max(2, Math.floor(cells / 8))
  const veins = new Set<number>()
  while (veins.size < veinCount) veins.add(nextInt(rng, cells))
  return { side, entry, order, veins: [...veins].sort((a, b) => a - b) }
}

// Temps restant avant la fin de la grille au rythme actuel des mineurs ; null sans mineur. Ne tient pas compte de l'entrepôt.
export function mineRemainingMs(state: MineState, miners: number, nowMs: number): number | null {
  assertCount('miners', miners)
  assertCount('nowMs', nowMs)
  const left = mineCells(state.depth) - state.dug
  if (left <= 0) return 0
  if (miners === 0) return null
  const perHour = miners * MINER_CELLS_PER_HOUR
  return Math.max(0, Math.ceil((left * HOUR_MS) / perHour) - Math.max(0, nowMs - state.atMs))
}

// Temps restant avant que le stock atteigne la capacité de l'entrepôt ; null si rien ne le remplit.
export function stockFullMs(amount: number, cap: number, perHour: number, atMs: number, nowMs: number): number | null {
  assertCount('amount', amount)
  assertCount('cap', cap)
  assertCount('perHour', perHour)
  if (amount >= cap) return 0
  if (perHour === 0) return null
  return Math.max(0, Math.ceil(((cap - amount) * HOUR_MS) / perHour) - Math.max(0, nowMs - atMs))
}
