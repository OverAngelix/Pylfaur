import {
  CASTLE_VERSION, CONTENT_UNLOCKS, DEFAULT_CASTLE_LIMITS, GUARDIANS, GUARDIAN_KINDS, MODULAR_SLOTS, TRAPS, TRAP_KINDS, emptyModularCastle, emptyRoomRows, gridOf,
  isRoomTemplateId, occupiedSlots, planCost, roomLayout, roomSlotAt, startCellOf, tileCostAt, validateCastle, upgradeCastlePlan } from '@pylfaur/sim'
import type { CastleLimits, CastlePlan, CastleValidation, CellInfo, GuardianKind, RoomSlot, RoomTemplateId, TrapKind } from '@pylfaur/sim'
import { NEW_ROOM, canAddRoom, canMoveRoom, canRemoveRoom, neighbourSlots, relayout } from './castle-layout.ts'
import type { RoomSource } from './castle-layout.ts'

// Outils de peinture : murs payants, un outil par type de piège et de gardien (même identifiant), barricade, trésor, gomme ;
// et « Salle » qui ne peint pas : il désigne une salle (changer son modèle, la retirer, la déplacer) ou en ajoute une sur une
// case vide voisine d'une salle. Le départ est fixe : toujours dans la première salle.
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

// 'fixed' : un mur de la salle ; 'floor' : pas sur le sol d'une salle (porte) ; 'zone' : trésor dans la salle du départ ;
// 'rooms-max' : plus de salle permise ; 'rooms-min' : il en faut deux ; 'rooms-apart' : la salle doit toucher le château ;
// 'rooms-cut' : cela couperait le château en deux ; 'locked' : contenu pas encore débloqué par le niveau.
export type PaintResult =
  | 'locked' | 'changed' | 'unchanged' | 'outside' | 'border' | 'protected' | 'budget' | 'fixed' | 'floor' | 'zone'
  | 'rooms-max' | 'rooms-min' | 'rooms-apart' | 'rooms-cut'

export type Refusal = Exclude<PaintResult, 'changed' | 'unchanged' | 'outside'>

const HISTORY_LIMIT = 100
// La grille de l'éditeur : 4 × 4 cases de salle, soit 33 × 25 cases.
const GRID = gridOf(MODULAR_SLOTS) as NonNullable<ReturnType<typeof gridOf>>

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


// Un état complet du château : le modèle de chaque case de salle (null : vide) et les lignes de la grille.
interface Snapshot {
  rooms: RoomSlot[]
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
  // Salle désignée par l'outil « Salle » (case de la grille, 0 à 11) : l'interface propose alors ses modèles.
  focusSlot: number | null = null
  // Salle que l'on est en train de déplacer : la prochaine case vide valide touchée la reçoit.
  movingSlot: number | null = null

  private rooms: RoomSlot[]
  private rows: string[]
  private layoutCache: CellInfo[][] | null = null
  private past: Snapshot[] = []
  private future: Snapshot[] = []
  private stroke: Stroke | null = null
  private validationCache: CastleValidation | null = null
  private readonly listeners = new Set<() => void>()

  constructor(
    plan: CastlePlan = emptyModularCastle(),
    public limits: CastleLimits = DEFAULT_CASTLE_LIMITS,
  ) {
    ;({ rooms: this.rooms, rows: this.rows } = this.checked(plan))
  }

  get plan(): CastlePlan {
    return { version: CASTLE_VERSION, rooms: [...this.rooms], rows: [...this.rows] }
  }

  // Change les limites (le niveau du château a changé, ou vient d'être connu) : coût, validation et outils suivent.
  setLimits(limits: CastleLimits): void {
    this.limits = limits
    this.validationCache = null
    this.notify()
  }

  // Un outil de contenu (barricade, piège, gardien) est verrouillé tant que le niveau ne le permet pas.
  isLocked(tool: Tool): boolean {
    const char = TOOL_TILE[tool]
    return CONTENT_UNLOCKS[char] !== undefined && this.limits.unlocked !== undefined && !this.limits.unlocked.has(char)
  }

  // Le modèle de chaque case de salle de la grille de 4 × 3 (null : case vide).
  get roomTemplates(): readonly RoomSlot[] {
    return this.rooms
  }

  get roomCount(): number {
    return occupiedSlots(this.rooms).length
  }

  // Nombre de salles permis (le niveau du château, ou toute la grille).
  get maxRooms(): number {
    return this.limits.maxRooms ?? MODULAR_SLOTS
  }

  // Cases vides où l'on peut ajouter une salle : celles qui touchent le château, tant qu'il reste de la place.
  get addTargets(): number[] {
    if (this.roomCount >= this.maxRooms) return []
    return this.rooms.flatMap((_, slot) => (canAddRoom(this.rooms, slot) ? [slot] : []))
  }

  // Cases vides où la salle en cours de déplacement peut aller.
  get moveTargets(): number[] {
    const from = this.movingSlot
    if (from === null) return []
    return this.rooms.flatMap((_, slot) => (canMoveRoom(this.rooms, from, slot) ? [slot] : []))
  }

  canRemove(slot: number): boolean {
    return canRemoveRoom(this.rooms, slot)
  }

  // Le départ est dans la première salle (haut puis gauche) : sa case change avec la disposition.
  get startCell(): { x: number; y: number } {
    return startCellOf(this.rooms)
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
    return GRID.width
  }

  get height(): number {
    return GRID.height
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
    this.movingSlot = null
    this.notify()
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  // Change le modèle d'une salle : son contenu et ses murs ajoutés disparaissent, en un pas d'annulation.
  // Les portes qui la touchent gardent leur état ; si le trésor s'y trouvait, il est reposé dans la dernière salle.
  setRoom(slot: number, template: RoomTemplateId): boolean {
    if (this.stroke) return false
    return this.changeTemplate(slot, template)
  }

  // Ajoute une salle sur une case vide qui touche le château.
  addRoom(slot: number, template: RoomTemplateId = 'square'): boolean {
    return !this.stroke && this.addAt(slot, template)
  }

  // Retire une salle (et son contenu) si le château reste d'un seul bloc et garde deux salles au moins.
  removeRoom(slot: number): boolean {
    return !this.stroke && this.removeAt(slot)
  }

  // Déplace une salle, avec son contenu, vers une case vide qui garde le château d'un seul bloc.
  moveRoom(from: number, to: number): boolean {
    return !this.stroke && this.moveAt(from, to)
  }

  // Arme le déplacement d'une salle : la prochaine case vide valide touchée la reçoit.
  startMove(slot: number): boolean {
    if (this.stroke || this.rooms[slot] == null) return false
    this.movingSlot = slot
    this.focusSlot = slot
    this.tool = 'room'
    this.notify()
    return true
  }

  cancelMove(): void {
    if (this.movingSlot === null) return
    this.movingSlot = null
    this.notify()
  }

  // Désigne une salle (outil « Salle ») : une case vide ne se désigne pas.
  focus(slot: number | null): void {
    const target = slot !== null && this.rooms[slot] == null ? null : slot
    if (this.focusSlot === target) return
    this.focusSlot = target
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
    const empty = emptyRoomRows(this.rooms)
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
    this.movingSlot = null
    this.changed()
  }

  reset(): void {
    this.load(emptyModularCastle())
  }

  private checked(source: CastlePlan): Snapshot {
    // Un château de la version 5 se retrouve dans la grande grille, sans rien perdre.
    const plan = upgradeCastlePlan(source)
    const { rooms, rows } = plan
    if (plan.version !== CASTLE_VERSION || !Array.isArray(rooms) || rooms.length !== MODULAR_SLOTS || !rooms.every((r) => r === null || isRoomTemplateId(r))) {
      throw new RangeError('Ce château est dans un ancien format : refais-le avec les salles modulables')
    }
    if (rows.length !== GRID.height || rows.some((r) => r.length !== GRID.width)) {
      throw new RangeError(`Le château doit faire ${GRID.width} × ${GRID.height} cases`)
    }
    return { rooms: [...rooms] as RoomSlot[], rows: [...rows] }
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
    this.movingSlot = null
    if (this.focusSlot !== null && this.rooms[this.focusSlot] == null) this.focusSlot = null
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

  private refuse(reason: Refusal): Refusal {
    const changed = this.lastRefusal !== reason
    this.lastRefusal = reason
    if (changed) this.notify()
    return reason
  }

  // Applique un changement de disposition : un pas d'annulation à lui seul, ou une partie du geste en cours.
  private applyLayout(rooms: RoomSlot[], sources: RoomSource[]): void {
    if (this.stroke) this.stroke.changed = true
    else this.record()
    this.rows = relayout(this.rooms, this.rows, rooms, sources)
    this.rooms = rooms
    this.layoutCache = null
    this.movingSlot = null
    if (this.focusSlot !== null && this.rooms[this.focusSlot] == null) this.focusSlot = null
    this.changed()
  }

  // Chaque salle d'avant reste elle-même (contenu et portes conservés).
  private identity(): RoomSource[] {
    return this.rooms.map((room, slot) => (room === null ? NEW_ROOM : { from: slot, content: true }))
  }

  private changeTemplate(slot: number, template: RoomTemplateId): boolean {
    if (this.rooms[slot] == null || !isRoomTemplateId(template) || this.rooms[slot] === template) return false
    const sources = this.identity()
    sources[slot] = { from: slot, content: false }
    this.applyLayout(this.rooms.map((id, i) => (i === slot ? template : id)), sources)
    return true
  }

  private addAt(slot: number, template: RoomTemplateId): boolean {
    if (slot < 0 || slot >= this.rooms.length || this.rooms[slot] !== null || !isRoomTemplateId(template)) return false
    if (this.roomCount >= this.maxRooms) return this.refuse('rooms-max') === null
    if (!canAddRoom(this.rooms, slot)) return this.refuse('rooms-apart') === null
    this.applyLayout(this.rooms.map((id, i) => (i === slot ? template : id)), this.identity())
    this.focusSlot = slot
    this.notify()
    return true
  }

  private removeAt(slot: number): boolean {
    if (this.rooms[slot] == null) return false
    if (this.roomCount <= 2) return this.refuse('rooms-min') === null
    if (!canRemoveRoom(this.rooms, slot)) return this.refuse('rooms-cut') === null
    this.applyLayout(this.rooms.map((id, i) => (i === slot ? null : id)), this.identity())
    return true
  }

  private moveAt(from: number, to: number): boolean {
    if (this.rooms[from] == null || this.rooms[to] !== null || from === to) return false
    if (!canMoveRoom(this.rooms, from, to)) {
      const touches = neighbourSlots(to, this.rooms.length).some((n) => n !== from && this.rooms[n] != null)
      return this.refuse(touches ? 'rooms-cut' : 'rooms-apart') === null
    }
    const sources = this.identity()
    sources[from] = NEW_ROOM
    sources[to] = { from, content: true }
    this.applyLayout(this.rooms.map((id, i) => (i === to ? (this.rooms[from] as RoomTemplateId) : i === from ? null : id)), sources)
    this.focusSlot = to
    this.notify()
    return true
  }

  // Un toucher de l'outil « Salle » : désigner une salle, ajouter une salle sur une case vide, poser la salle en déplacement.
  private tapRoom(cell: Cell): PaintResult {
    // Une seule action par geste : glisser le doigt ne multiplie pas les salles.
    if (this.stroke?.last) return 'unchanged'
    const slot = roomSlotAt(cell.x, cell.y, this.rooms.length)
    const moving = this.movingSlot
    if (slot < 0) {
      this.cancelMove()
      return 'unchanged'
    }
    if (moving !== null && this.rooms[slot] === null) return this.moveAt(moving, slot) ? 'changed' : (this.lastRefusal ?? 'unchanged')
    if (moving !== null) this.movingSlot = null
    if (this.rooms[slot] !== null) {
      this.focus(slot)
      this.notify()
      return 'unchanged'
    }
    return this.addAt(slot, 'square') ? 'changed' : (this.lastRefusal ?? 'unchanged')
  }

  private applyTool(cell: Cell): PaintResult {
    const { x, y } = cell
    if (x < 0 || y < 0 || x >= GRID.width || y >= GRID.height) return 'outside'
    if (this.tool === 'room') return this.tapRoom(cell)
    const info = this.layout(x, y)
    if (info.kind === 'border') return this.refuse('border')

    const current = this.rows[y]?.[x] as string
    const next = TOOL_TILE[this.tool]
    // Les murs des salles (et les séparations) ne se déplacent pas ; les portes se ferment avec un mur payant.
    if (info.kind === 'wall') return current === next ? 'unchanged' : this.refuse('fixed')
    if (current === next) return 'unchanged'
    // Le départ est fixe ; le trésor se déplace avec son propre outil.
    const start = this.startCell
    if ((x === start.x && y === start.y) || current === 'T') return this.refuse('protected')
    if (this.tool === 'treasure' && (info.kind === 'door' || info.slot === occupiedSlots(this.rooms)[0])) return this.refuse('zone')
    const isContent = this.tool !== 'wall' && this.tool !== 'erase' && this.tool !== 'treasure'
    if (isContent && this.isLocked(this.tool)) return this.refuse('locked')
    if (isContent && info.kind !== 'floor') return this.refuse('floor')

    const delta = tileCostAt(next, info.kind) - tileCostAt(current, info.kind)
    if (delta > 0 && this.cost + delta > this.limits.budget) return this.refuse('budget')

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

