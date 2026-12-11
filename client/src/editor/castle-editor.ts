import { CASTLE_VERSION, DEFAULT_CASTLE_LIMITS, GUARDIANS, GUARDIAN_KINDS, TRAPS, TRAP_KINDS, TILE_COSTS, castleCost, emptyCastle, validateCastle } from '@castle-raid/sim'
import type { CastleLimits, CastlePlan, CastleValidation, GuardianKind, TrapKind } from '@castle-raid/sim'

// Le sol sert aussi de gomme : peindre du sol efface ce qui était là.
// Un outil par type de piège et de gardien (même identifiant), plus les éléments de base.
export type Tool = 'wall' | TrapKind | GuardianKind | 'barricade' | 'start' | 'treasure' | 'erase'

export const TOOL_TILE: Readonly<Record<Tool, string>> = {
  wall: '#',
  ...(Object.fromEntries(TRAP_KINDS.map((kind) => [kind, TRAPS[kind].char])) as Record<TrapKind, string>),
  ...(Object.fromEntries(GUARDIAN_KINDS.map((kind) => [kind, GUARDIANS[kind].char])) as Record<GuardianKind, string>),
  barricade: 'B',
  start: 'S',
  treasure: 'T',
  erase: '.',
}

export type PaintResult = 'changed' | 'unchanged' | 'outside' | 'border' | 'protected' | 'budget'

const HISTORY_LIMIT = 100

export interface Cell {
  x: number
  y: number
}

// Cases traversées par un segment (Bresenham), extrémités comprises : un doigt qui glisse vite saute des cases.
export function cellsOnLine(from: Cell, to: Cell): Cell[] {
  const cells: Cell[] = []
  const dx = Math.abs(to.x - from.x)
  const dy = -Math.abs(to.y - from.y)
  const sx = from.x < to.x ? 1 : -1
  const sy = from.y < to.y ? 1 : -1
  let err = dx + dy
  let x = from.x
  let y = from.y
  for (;;) {
    cells.push({ x, y })
    if (x === to.x && y === to.y) return cells
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
}

interface Stroke {
  startRows: string[]
  changed: boolean
  last: Cell | null
}

// Modèle d'édition d'un château : pur, sans écran ni souris. Les gestes (glisser, pincer) le pilotent
// par beginStroke / paintTo / endStroke ; un geste complet forme un seul pas d'annulation.
export class CastleEditor {
  tool: Tool = 'wall'
  // Dernier refus du geste en cours ou du dernier geste (l'interface s'en sert pour prévenir le joueur).
  lastRefusal: Exclude<PaintResult, 'changed' | 'unchanged' | 'outside'> | null = null

  private rows: string[]
  private past: string[][] = []
  private future: string[][] = []
  private stroke: Stroke | null = null
  private validationCache: CastleValidation | null = null
  private readonly listeners = new Set<() => void>()

  constructor(
    plan: CastlePlan = emptyCastle(),
    readonly limits: CastleLimits = DEFAULT_CASTLE_LIMITS,
  ) {
    this.rows = this.checked(plan)
  }

  get plan(): CastlePlan {
    return { version: CASTLE_VERSION, rows: [...this.rows] }
  }

  get validation(): CastleValidation {
    this.validationCache ??= validateCastle(this.plan, this.limits)
    return this.validationCache
  }

  get cost(): number {
    return castleCost(this.rows)
  }

  get budget(): number {
    return this.limits.budget
  }

  get remaining(): number {
    return this.limits.budget - this.cost
  }

  get width(): number {
    return this.limits.width
  }

  get height(): number {
    return this.limits.height
  }

  // Indépendants du geste en cours : l'interface relit ces valeurs à chaque notification, y compris en plein glissement.
  // (undo et redo restent sans effet tant qu'un geste est en cours.)
  get canUndo(): boolean {
    return this.past.length > 0
  }

  get canRedo(): boolean {
    return this.future.length > 0
  }

  get painting(): boolean {
    return this.stroke !== null
  }

  tileAt(x: number, y: number): string | null {
    return this.rows[y]?.[x] ?? null
  }

  setTool(tool: Tool): void {
    if (this.tool === tool) return
    this.tool = tool
    this.notify()
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  beginStroke(): void {
    if (this.stroke) this.endStroke()
    if (this.lastRefusal !== null) {
      this.lastRefusal = null
      this.notify()
    }
    this.stroke = { startRows: [...this.rows], changed: false, last: null }
  }

  // Peint la case (et celles entre la précédente du geste et celle-ci). Renvoie le résultat de la case visée.
  paintTo(x: number, y: number): PaintResult {
    const stroke = this.stroke
    if (!stroke) throw new Error('Aucun geste en cours : appeler beginStroke d’abord')
    const target = { x, y }
    // Départ et trésor se posent à l'endroit visé : les cases intermédiaires n'ont pas de sens.
    const moving = this.tool === 'start' || this.tool === 'treasure'
    const cells = stroke.last && !moving ? cellsOnLine(stroke.last, target).slice(1) : [target]

    let result: PaintResult = 'unchanged'
    for (const cell of cells) result = this.applyTool(cell)
    stroke.last = target
    return result
  }

  endStroke(): void {
    const stroke = this.stroke
    if (!stroke) return
    this.stroke = null
    if (!stroke.changed) return
    this.past.push(stroke.startRows)
    if (this.past.length > HISTORY_LIMIT) this.past.shift()
    this.future = []
    // Le pas d'annulation vient d'apparaître : l'interface doit le savoir sans attendre la prochaine modification.
    this.notify()
  }

  // Abandonne le geste en cours : tout ce qu'il avait peint est défait, sans trace dans l'historique.
  cancelStroke(): void {
    const stroke = this.stroke
    if (!stroke) return
    this.stroke = null
    if (stroke.changed) {
      this.rows = stroke.startRows
      this.changed()
    }
  }

  // Un geste d'une seule case (clic ou toucher).
  paintOnce(x: number, y: number): PaintResult {
    this.beginStroke()
    const result = this.paintTo(x, y)
    this.endStroke()
    return result
  }

  undo(): boolean {
    const previous = this.past.pop()
    if (!previous || this.stroke) {
      if (previous) this.past.push(previous)
      return false
    }
    this.future.push(this.rows)
    this.rows = previous
    this.changed()
    return true
  }

  redo(): boolean {
    if (this.stroke) return false
    const next = this.future.pop()
    if (!next) return false
    this.past.push(this.rows)
    this.rows = next
    this.changed()
    return true
  }

  // Efface tout le château (retour au château vide) en un pas d'annulation : une erreur de bouton se rattrape.
  clear(): boolean {
    if (this.stroke) return false
    const empty = emptyCastle(this.limits).rows
    if (empty.every((row, i) => row === this.rows[i])) return false
    this.past.push(this.rows)
    if (this.past.length > HISTORY_LIMIT) this.past.shift()
    this.future = []
    this.rows = empty
    this.changed()
    return true
  }

  // Remplace le château (chargement d'un plan, nouveau départ) et vide l'historique.
  load(plan: CastlePlan): void {
    this.rows = this.checked(plan)
    this.past = []
    this.future = []
    this.stroke = null
    this.lastRefusal = null
    this.changed()
  }

  reset(): void {
    this.load(emptyCastle(this.limits))
  }

  private checked(plan: CastlePlan): string[] {
    const { width, height } = this.limits
    if (plan.rows.length !== height || plan.rows.some((r) => r.length !== width)) {
      throw new RangeError(`Le château doit faire ${width} × ${height} cases`)
    }
    return [...plan.rows]
  }

  private applyTool(cell: Cell): PaintResult {
    const { x, y } = cell
    const { width, height } = this.limits
    const refuse = (reason: 'border' | 'protected' | 'budget'): PaintResult => {
      const changed = this.lastRefusal !== reason
      this.lastRefusal = reason
      if (changed) this.notify()
      return reason
    }

    if (x < 0 || y < 0 || x >= width || y >= height) return 'outside'
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return refuse('border')

    const current = this.rows[y]?.[x] as string
    const next = TOOL_TILE[this.tool]
    if (current === next) return 'unchanged'
    // Le départ et le trésor ne s'écrasent pas : on les déplace avec leur propre outil.
    if (current === 'S' || current === 'T') return refuse('protected')

    const delta = (TILE_COSTS[next] ?? 0) - (TILE_COSTS[current] ?? 0)
    if (delta > 0 && this.cost + delta > this.limits.budget) return refuse('budget')

    if (this.tool === 'start' || this.tool === 'treasure') {
      this.rows = this.rows.map((row) => row.replaceAll(next, '.'))
    }
    this.rows = this.rows.map((r, i) => (i === y ? r.slice(0, x) + next + r.slice(x + 1) : r))
    if (this.stroke) this.stroke.changed = true
    this.changed()
    return 'changed'
  }

  private changed(): void {
    this.validationCache = null
    this.notify()
  }

  private notify(): void {
    for (const listener of this.listeners) listener()
  }
}
