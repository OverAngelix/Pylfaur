// Salles prédéfinies et assemblage d'un château en version 4 (carré fixe de 2 × 2 salles), 5 (grille modulable de 4 × 3 cases de salle)
// ou 6 (la même grille avec une rangée de plus : 4 × 4).
// Les salles font ROOM_W × ROOM_H cases, séparées par des murs ; deux salles voisines sont
// reliées par une porte d'une case au milieu de leur mur commun. Les murs de chaque modèle sont fixes ; les pièges, gardiens
// et barricades se posent sur n'importe quel sol d'une salle ; tout mur ajouté coûte des points.
export const ROOM_W = 7
export const ROOM_H = 5
export const ROOM_COLS = 2
export const ROOM_ROWS = 2
export const ROOM_SLOTS = ROOM_COLS * ROOM_ROWS
export const ROOM_CASTLE_WIDTH = ROOM_COLS * (ROOM_W + 1) + 1
export const ROOM_CASTLE_HEIGHT = ROOM_ROWS * (ROOM_H + 1) + 1

// Murs ajoutés par le joueur : sur une case libre, ou pour fermer une porte entre deux salles.
export const WALL_COST = 1
export const DOOR_CLOSE_COST = 10

export const ROOM_TEMPLATE_IDS = ['square', 'pillars', 'cross', 'chicane', 'corridors', 'arena', 'nave', 'alcoves'] as const

export type RoomTemplateId = (typeof ROOM_TEMPLATE_IDS)[number]

export interface RoomTemplate {
  id: RoomTemplateId
  label: string
  // ROOM_H lignes de ROOM_W caractères : # mur, . sol (où l'on peut poser un contenu).
  // Le milieu de chacun des quatre côtés est toujours un sol, et les quatre sont reliés entre eux.
  rows: readonly string[]
}

export const ROOM_TEMPLATES: Record<RoomTemplateId, RoomTemplate> = {
  square: { id: 'square', label: 'Carrée', rows: ['.......', '.......', '.......', '.......', '.......'] },
  pillars: { id: 'pillars', label: 'Piliers', rows: ['.......', '.#...#.', '.......', '.#...#.', '.......'] },
  cross: { id: 'cross', label: 'Croix', rows: ['##...##', '#.....#', '.......', '#.....#', '##...##'] },
  chicane: { id: 'chicane', label: 'Chicane', rows: ['.......', '.######', '.......', '######.', '.......'] },
  corridors: { id: 'corridors', label: 'Couloirs', rows: ['.......', '.#####.', '.......', '.#####.', '.......'] },
  arena: { id: 'arena', label: 'Arène', rows: ['#.....#', '.......', '.......', '.......', '#.....#'] },
  nave: { id: 'nave', label: 'Nef', rows: ['.......', '...#...', '.......', '...#...', '.......'] },
  alcoves: { id: 'alcoves', label: 'Alcôves', rows: ['.......', '.#.#.#.', '.......', '.#.#.#.', '.......'] },
}

export function isRoomTemplateId(value: unknown): value is RoomTemplateId {
  return typeof value === 'string' && (ROOM_TEMPLATE_IDS as readonly string[]).includes(value)
}

// Un château en salles est une grille de cases de salle : un modèle, ou null pour une case vide (version 5).
export type RoomSlot = RoomTemplateId | null

// Version 4 : carré fixe de 2 × 2 salles. Versions 5 et 6 : grille modulable dont certaines cases restent vides,
// de 4 × 3 en version 5 et de 4 × 4 en version 6 (le format actuel).
export const MODULAR_COLS = 4
export const MODULAR_ROWS = 4
export const MODULAR_SLOTS = MODULAR_COLS * MODULAR_ROWS
export const V5_ROWS = 3
export const V5_SLOTS = MODULAR_COLS * V5_ROWS

export interface RoomGrid {
  cols: number
  rows: number
  // Taille du château en cases, murs compris.
  width: number
  height: number
}

const gridOfSize = (cols: number, rows: number): RoomGrid => ({ cols, rows, width: cols * (ROOM_W + 1) + 1, height: rows * (ROOM_H + 1) + 1 })

// La grille se déduit du nombre de cases de salle : 4 (version 4), 12 (version 5) ou 16 (version 6).
export function gridOf(slots: number): RoomGrid | null {
  if (slots === ROOM_SLOTS) return gridOfSize(ROOM_COLS, ROOM_ROWS)
  if (slots === V5_SLOTS) return gridOfSize(MODULAR_COLS, V5_ROWS)
  if (slots === MODULAR_SLOTS) return gridOfSize(MODULAR_COLS, MODULAR_ROWS)
  return null
}

// Départ de la version 4 : au milieu du côté gauche de la première salle.
export const START_CELL = { x: 1, y: 3 } as const
// Où le trésor est posé dans un château neuf de la version 4 : au milieu du côté droit de la dernière salle.
export const DEFAULT_TREASURE_CELL = { x: 15, y: 9 } as const

export const DEFAULT_ROOMS: readonly RoomTemplateId[] = ['square', 'square', 'square', 'square']

// Coin haut-gauche (en cases du château) de l'intérieur d'une salle.
export function slotOrigin(slot: number, cols: number = ROOM_COLS): { x: number; y: number } {
  return { x: 1 + (slot % cols) * (ROOM_W + 1), y: 1 + Math.floor(slot / cols) * (ROOM_H + 1) }
}

// Château neuf modulable : quatre salles carrées en carré, dans l'angle haut gauche de la grille.
export const DEFAULT_MODULAR_ROOMS: readonly RoomSlot[] = Array.from({ length: MODULAR_SLOTS }, (_, slot) => ([0, 1, 4, 5].includes(slot) ? 'square' : null))

// Case de salle (intérieur compris) qui contient la case (x, y) du château, ou -1 sur un contour, une séparation ou hors de la grille.
export function roomSlotAt(x: number, y: number, slots: number): number {
  const grid = gridOf(slots)
  if (!grid || x < 1 || y < 1 || x >= grid.width - 1 || y >= grid.height - 1) return -1
  if ((x - 1) % (ROOM_W + 1) === ROOM_W || (y - 1) % (ROOM_H + 1) === ROOM_H) return -1
  return Math.floor((y - 1) / (ROOM_H + 1)) * grid.cols + Math.floor((x - 1) / (ROOM_W + 1))
}

// Salles occupées, dans l'ordre de lecture (de haut en bas, de gauche à droite).
export function occupiedSlots(rooms: readonly RoomSlot[]): number[] {
  return rooms.flatMap((room, slot) => (room === null ? [] : [slot]))
}

// Le départ est fixe : au milieu du côté gauche de la première salle occupée.
export function startCellOf(rooms: readonly RoomSlot[]): { x: number; y: number } {
  const grid = gridOf(rooms.length)
  const first = occupiedSlots(rooms)[0]
  if (!grid || first === undefined) return { ...START_CELL }
  const origin = slotOrigin(first, grid.cols)
  return { x: origin.x, y: origin.y + Math.floor(ROOM_H / 2) }
}

// Trésor d'un château neuf : au milieu du côté droit de la dernière salle occupée.
export function defaultTreasureCellOf(rooms: readonly RoomSlot[]): { x: number; y: number } {
  const grid = gridOf(rooms.length)
  const last = occupiedSlots(rooms).at(-1)
  if (!grid || last === undefined) return { ...DEFAULT_TREASURE_CELL }
  const origin = slotOrigin(last, grid.cols)
  return { x: origin.x + ROOM_W - 1, y: origin.y + Math.floor(ROOM_H / 2) }
}

// Les salles occupées forment-elles un seul bloc (voisines par un côté) ?
export function roomsConnected(rooms: readonly RoomSlot[]): boolean {
  const grid = gridOf(rooms.length)
  const occupied = occupiedSlots(rooms)
  if (!grid || occupied.length === 0) return false
  const seen = new Set<number>([occupied[0] as number])
  const queue = [occupied[0] as number]
  for (let i = 0; i < queue.length; i++) {
    const slot = queue[i] as number
    const col = slot % grid.cols
    const neighbours = [
      col > 0 ? slot - 1 : -1,
      col < grid.cols - 1 ? slot + 1 : -1,
      slot - grid.cols,
      slot + grid.cols,
    ]
    for (const next of neighbours) {
      if (next < 0 || next >= rooms.length || rooms[next] === null || seen.has(next)) continue
      seen.add(next)
      queue.push(next)
    }
  }
  return seen.size === occupied.length
}

export type CellKind = 'border' | 'wall' | 'floor' | 'door'

export interface CellInfo {
  kind: CellKind
  // Salle dont la case fait partie (-1 : mur extérieur, séparation, porte ou case de salle vide).
  slot: number
}

// Nature de chaque case d'un château bâti avec ces salles, ligne par ligne. Une case de salle vide est un mur fixe.
export function roomLayout(rooms: readonly RoomSlot[]): CellInfo[][] {
  const grid = gridOf(rooms.length)
  if (!grid) throw new RangeError(`Un château compte ${ROOM_SLOTS}, ${V5_SLOTS} ou ${MODULAR_SLOTS} cases de salle, pas ${rooms.length}`)
  const out: CellInfo[][] = []
  for (let y = 0; y < grid.height; y++) {
    const line: CellInfo[] = []
    for (let x = 0; x < grid.width; x++) {
      const border = x === 0 || y === 0 || x === grid.width - 1 || y === grid.height - 1
      const sepX = (x - 1) % (ROOM_W + 1) === ROOM_W
      const sepY = (y - 1) % (ROOM_H + 1) === ROOM_H
      const col = Math.floor((x - 1) / (ROOM_W + 1))
      const row = Math.floor((y - 1) / (ROOM_H + 1))
      if (border) line.push({ kind: 'border', slot: -1 })
      else if (sepX || sepY) {
        // Une porte au milieu de chaque séparation entre deux salles occupées (pas au croisement des deux séparations).
        let door = false
        if (sepX && !sepY && (y - 1) % (ROOM_H + 1) === Math.floor(ROOM_H / 2)) {
          door = rooms[row * grid.cols + col] != null && rooms[row * grid.cols + col + 1] != null
        } else if (sepY && !sepX && (x - 1) % (ROOM_W + 1) === Math.floor(ROOM_W / 2)) {
          door = rooms[row * grid.cols + col] != null && rooms[(row + 1) * grid.cols + col] != null
        }
        line.push({ kind: door ? 'door' : 'wall', slot: -1 })
      } else {
        const slot = row * grid.cols + col
        const id = rooms[slot]
        if (id === null || id === undefined) {
          line.push({ kind: 'wall', slot: -1 })
          continue
        }
        const origin = slotOrigin(slot, grid.cols)
        const tile = ROOM_TEMPLATES[id].rows[y - origin.y]?.[x - origin.x]
        line.push({ kind: tile === '#' ? 'wall' : 'floor', slot })
      }
    }
    out.push(line)
  }
  return out
}

// Château neuf : aucune dépense, départ et trésor à leur place.
export function emptyRoomRows(rooms: readonly RoomSlot[] = DEFAULT_ROOMS): string[] {
  const layout = roomLayout(rooms)
  const start = startCellOf(rooms)
  const treasure = defaultTreasureCellOf(rooms)
  return layout.map((line, y) =>
    line
      .map((cell, x) => {
        if (x === start.x && y === start.y) return 'S'
        if (x === treasure.x && y === treasure.y) return 'T'
        return cell.kind === 'border' || cell.kind === 'wall' ? '#' : '.'
      })
      .join(''),
  )
}

// Nombre de cases de sol d'un modèle, où l'on peut poser un contenu ou un mur.
export function roomFloorCells(id: RoomTemplateId): number {
  return ROOM_TEMPLATES[id].rows.join('').split('.').length - 1
}

// Cases de sol encore vides (ni contenu, ni mur ajouté, ni départ, ni trésor) dans chacune des salles.
export function freeCellsPerRoom(rooms: readonly RoomSlot[], rows: readonly string[]): number[] {
  const free = rooms.map(() => 0)
  roomLayout(rooms).forEach((line, y) =>
    line.forEach((cell, x) => {
      if (cell.kind === 'floor' && rows[y]?.[x] === '.') free[cell.slot] = (free[cell.slot] ?? 0) + 1
    }),
  )
  return free
}
