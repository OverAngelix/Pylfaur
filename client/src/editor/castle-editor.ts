import {
  CASTLE_VERSION, DEFAULT_CASTLE_LIMITS, DEFAULT_TREASURE_CELL, GUARDIANS, GUARDIAN_KINDS, ROOM_CASTLE_HEIGHT, ROOM_CASTLE_WIDTH, ROOM_SLOTS, START_CELL,
  TRAPS, TRAP_KINDS, emptyRoomCastle, isRoomTemplateId, planCost, roomLayout, slotOrigin, tileCostAt, validateCastle,
} from '@castle-raid/sim'
import type { CastleLimits, CastlePlan, CastleValidation, CellInfo, GuardianKind, RoomTemplateId, TrapKind } from '@castle-raid/sim'

// Outils de peinture : murs payants, un outil par type de piège et de gardien (même identifiant), barricade, trésor, gomme ;
// et « Salle » qui ne peint pas : il désigne la salle dont on veut changer le modèle. Le départ est fixe.
export type Tool = 'wall' | TrapKind | GuardianKind | 'barricade' | 'treasure' | 'erase' | 'room'

export const TOOL_TILE: Readonly<Record<Tool, string>> = {
  wall: '#',
  ...(Object.fromEntries(TRAP_KINDS.map((kind) => [kind, TRAPS[kind].char])) as Record<TrapKind, string>),
  ...(Object.fromEntries(GUARDIAN_KINDS.map((kind) => [kind, GUARDIANS[kind].char])) as Record<GuardianKind, string>),
  barricade: 'B',
  treasure: 'T',
  erase: '.',
  // Jamais peint : la case reste ce qu'elle est.
  room: '',
}

// 'fixed' : un mur de la salle ; 'floor' : pas sur le sol d'une salle (porte) ; 'zone' : trésor hors des trois dernières salles.
export type PaintResult = 'changed' | 'unchanged' | 'outside' | 'border' | 'protected' | 'budget' | 'fixed' | 'floor' | 'zone'

export type Refusal = Exclude<PaintResult, 'changed' | 'unchanged' | 'outside'>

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


// Un état complet du château : le modèle de chaque salle et les lignes de la grille.
interface Snapshot {
  rooms: RoomTemplateId[]
  rows: string[]
}

interface Stroke {
  start: Snapshot
  changed: boolean
  last: Cell | null
}

// Modèle d'édition d'un château en salles : pur, sans écran ni souris. Les gestes (glisser, pincer) le pilotent
// par beginStroke / paintTo / endStroke ; un geste complet forme un seul pas d'annulation.
export class CastleEditor {
  tool: Tool = 'wall'
  // Dernier refus du geste en cours ou du dernier geste (l'interface s'en sert pour prévenir le joueur).
  lastRefusal: Refusal | null = null
  // Salle désignée par l'outil « Salle » (0 à 3) : l'interface propose alors ses modèles.
  focusSlot: number | null = null

  private rooms: RoomTemplateId[]
  private rows: string[]
  private layoutCache: CellInfo[][] | null = null
  private past: Snapshot[] = []
  private future: Snapshot[] = []
  private stroke: Stroke | null = null
  private validationCache: CastleValidation | null = null
  private readonly listeners = new Set<() => void>()

  constructor(
    plan: CastlePlan = emptyRoomCastle(),
    readonly limits: CastleLimits = DEFAULT_CASTLE_LIMITS,
  ) {
    ;({ rooms: this.rooms, rows: this.rows } = this.checked(plan))
  }

  get plan(): CastlePlan {
    return { version: CASTLE_VERSION, rooms: [...this.rooms], rows: [...this.rows] }
  }

  get roomTemplates(): readonly RoomTemplateId[] {
    return this.rooms
  }

  get validation(): CastleValidation {
    this.validationCache ??= validateCastle(this.plan, this.limits)
    return this.validationCache
  }

  get cost(): number {
    return planCost(this.plan)
  }

  get budget(): number {
    return this.limits.budget
  }

  get remaining(): number {
    return this.limits.budget - this.cost
  }

  get width(): number {
    return ROOM_CASTLE_WIDTH
  }

  get height(): number {
    return ROOM_CASTLE_HEIGHT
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

  // Nature d'une case : mur, sol, porte… et salle d'appartenance.
  cellInfo(x: number, y: number): CellInfo | null {
    this.layoutCache ??= roomLayout(this.rooms)
    return this.layoutCache[y]?.[x] ?? null
  }

  setTool(tool: Tool): void {
    if (this.tool === tool) return
    this.tool = tool
    // Une salle n'est désignée que pendant l'outil « Salle » : en changer referme le choix de modèle.
    if (tool !== 'room') this.focusSlot = null
    this.notify()
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  // Change le modèle d'une salle : son contenu et ses murs ajoutés disparaissent, en un pas d'annulation.
  // Si le trésor s'y trouvait, il est reposé au milieu du côté droit d'une autre salle.
  setRoom(slot: number, template: RoomTemplateId): boolean {
    if (this.stroke || slot < 0 || slot >= ROOM_SLOTS || !isRoomTemplateId(template) || this.rooms[slot] === template) return false
    this.record()
    this.rooms = this.rooms.map((id, i) => (i === slot ? template : id))
    this.layoutCache = null
    const fresh = emptyRoomCastle(this.rooms).rows
    const rows = this.rows.map((row) => row.split(''))
    for (let y = 0; y < ROOM_CASTLE_HEIGHT; y++) {
      for (let x = 0; x < ROOM_CASTLE_WIDTH; x++) {
        if (this.layout(x, y).slot !== slot) continue
        ;(rows[y] as string[])[x] = (fresh[y] as string)[x] === 'T' ? '.' : (fresh[y] as string)[x] as string
      }
    }
    // Les portes qui touchent cette salle gardent leur état : ce n'est pas elle qui les possède.
    this.rows = rows.map((row) => row.join(''))
    if (!this.rows.some((row) => row.includes('T'))) this.placeFallbackTreasure(slot)
    this.changed()
    return true
  }

  // Désigne une salle (outil « Salle »).
  focus(slot: number | null): void {
    if (this.focusSlot === slot) return
    this.focusSlot = slot
    this.notify()
  }

  beginStroke(): void {
    if (this.stroke) this.endStroke()
    if (this.lastRefusal !== null) {
      this.lastRefusal = null
      this.notify()
    }
    this.stroke = { start: this.snapshot(), changed: false, last: null }
  }

  // Peint la case (et celles entre la précédente du geste et celle-ci). Renvoie le résultat de la case visée.
  paintTo(x: number, y: number): PaintResult {
    const stroke = this.stroke
    if (!stroke) throw new Error('Aucun geste en cours : appeler beginStroke d’abord')
    const target = { x, y }
    // Le trésor se pose à l'endroit visé, la salle se désigne à l'endroit touché : les cases intermédiaires n'ont pas de sens.
    const moving = this.tool === 'treasure' || this.tool === 'room'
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
    this.pushPast(stroke.start)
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
      this.restore(stroke.start)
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
    this.future.push(this.snapshot())
    this.restore(previous)
    this.changed()
    return true
  }

  redo(): boolean {
    if (this.stroke) return false
    const next = this.future.pop()
    if (!next) return false
    this.past.push(this.snapshot())
    this.restore(next)
    this.changed()
    return true
  }

  // Efface murs ajoutés, pièges, gardiens et barricades (les salles gardent leur modèle) en un pas d'annulation.
  clear(): boolean {
    if (this.stroke) return false
    const empty = emptyRoomCastle(this.rooms).rows
    if (empty.every((row, i) => row === this.rows[i])) return false
    this.record()
    this.rows = empty
    this.changed()
    return true
  }

  // Remplace le château (chargement d'un plan, nouveau départ) et vide l'historique.
  load(plan: CastlePlan): void {
    ;({ rooms: this.rooms, rows: this.rows } = this.checked(plan))
    this.layoutCache = null
    this.past = []
    this.future = []
    this.stroke = null
    this.lastRefusal = null
    this.focusSlot = null
    this.changed()
  }

  reset(): void {
    this.load(emptyRoomCastle())
  }

  private checked(plan: CastlePlan): Snapshot {
    const { rooms, rows } = plan
    if (plan.version !== CASTLE_VERSION || !Array.isArray(rooms) || rooms.length !== ROOM_SLOTS || !rooms.every(isRoomTemplateId)) {
      throw new RangeError('Ce château n’est pas en salles (ancien format libre)')
    }
    if (rows.length !== ROOM_CASTLE_HEIGHT || rows.some((r) => r.length !== ROOM_CASTLE_WIDTH)) {
      throw new RangeError(`Le château doit faire ${ROOM_CASTLE_WIDTH} × ${ROOM_CASTLE_HEIGHT} cases`)
    }
    return { rooms: [...rooms] as RoomTemplateId[], rows: [...rows] }
  }

  private layout(x: number, y: number): CellInfo {
    this.layoutCache ??= roomLayout(this.rooms)
    return this.layoutCache[y]?.[x] as CellInfo
  }

  private snapshot(): Snapshot {
    return { rooms: [...this.rooms], rows: [...this.rows] }
  }

  private restore(snapshot: Snapshot): void {
    this.rooms = [...snapshot.rooms]
    this.rows = [...snapshot.rows]
    this.layoutCache = null
  }

  private pushPast(snapshot: Snapshot): void {
    this.past.push(snapshot)
    if (this.past.length > HISTORY_LIMIT) this.past.shift()
  }

  // Une modification hors geste : un pas d'annulation à elle seule.
  private record(): void {
    this.pushPast(this.snapshot())
    this.future = []
  }

  private placeFallbackTreasure(skipped: number): void {
    for (const slot of [3, 2, 1]) {
      if (slot === skipped) continue
      const origin = slotOrigin(slot)
      const x = origin.x + 6
      const y = origin.y + 2
      this.rows = this.rows.map((row, i) => (i === y ? row.slice(0, x) + 'T' + row.slice(x + 1) : row))
      return
    }
  }

  private applyTool(cell: Cell): PaintResult {
    const { x, y } = cell
    const refuse = (reason: Refusal): PaintResult => {
      const changed = this.lastRefusal !== reason
      this.lastRefusal = reason
      if (changed) this.notify()
      return reason
    }

    if (x < 0 || y < 0 || x >= ROOM_CASTLE_WIDTH || y >= ROOM_CASTLE_HEIGHT) return 'outside'
    const info = this.layout(x, y)
    if (info.kind === 'border') return refuse('border')

    if (this.tool === 'room') {
      if (info.slot >= 0) this.focus(info.slot)
      return 'unchanged'
    }

    const current = this.rows[y]?.[x] as string
    const next = TOOL_TILE[this.tool]
    // Les murs des salles (et les séparations) ne se déplacent pas ; les portes se ferment avec un mur payant.
    if (info.kind === 'wall') return current === next ? 'unchanged' : refuse('fixed')
    if (current === next) return 'unchanged'
    // Le départ est fixe ; le trésor se déplace avec son propre outil.
    if ((x === START_CELL.x && y === START_CELL.y) || current === 'T') return refuse('protected')
    if (this.tool === 'treasure' && (info.kind === 'door' || info.slot === 0)) return refuse('zone')
    const isContent = this.tool !== 'wall' && this.tool !== 'erase' && this.tool !== 'treasure'
    if (isContent && info.kind !== 'floor') return refuse('floor')

    const delta = tileCostAt(next, info.kind) - tileCostAt(current, info.kind)
    if (delta > 0 && this.cost + delta > this.limits.budget) return refuse('budget')

    if (this.tool === 'treasure') this.rows = this.rows.map((row) => row.replaceAll('T', '.'))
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

// Valeurs utiles aux tests et à l'interface.
export { DEFAULT_TREASURE_CELL, START_CELL }
