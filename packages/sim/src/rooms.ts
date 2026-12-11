// Salles prédéfinies et assemblage d'un château en version 4.
// Un château est un carré de COLS × ROWS salles de ROOM_W × ROOM_H cases, séparées par des murs ; deux salles voisines sont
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
export const WALL_COST = 3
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

// Le départ est fixe : au milieu du côté gauche de la première salle.
export const START_CELL = { x: 1, y: 3 } as const
// Où le trésor est posé dans un château neuf : au milieu du côté droit de la dernière salle.
export const DEFAULT_TREASURE_CELL = { x: 15, y: 9 } as const

export const DEFAULT_ROOMS: readonly RoomTemplateId[] = ['square', 'square', 'square', 'square']

// Coin haut-gauche (en cases du château) de l'intérieur d'une salle.
export function slotOrigin(slot: number): { x: number; y: number } {
  return { x: 1 + (slot % ROOM_COLS) * (ROOM_W + 1), y: 1 + Math.floor(slot / ROOM_COLS) * (ROOM_H + 1) }
}

export type CellKind = 'border' | 'wall' | 'floor' | 'door'

export interface CellInfo {
  kind: CellKind
  // Salle dont la case fait partie (-1 : mur extérieur, séparation ou porte).
  slot: number
}

// Nature de chaque case d'un château bâti avec ces salles, ligne par ligne.
export function roomLayout(rooms: readonly RoomTemplateId[]): CellInfo[][] {
  const grid: CellInfo[][] = []
  for (let y = 0; y < ROOM_CASTLE_HEIGHT; y++) {
    const line: CellInfo[] = []
    for (let x = 0; x < ROOM_CASTLE_WIDTH; x++) {
      const border = x === 0 || y === 0 || x === ROOM_CASTLE_WIDTH - 1 || y === ROOM_CASTLE_HEIGHT - 1
      const sepX = (x - 1) % (ROOM_W + 1) === ROOM_W
      const sepY = (y - 1) % (ROOM_H + 1) === ROOM_H
      if (border) line.push({ kind: 'border', slot: -1 })
      else if (sepX || sepY) {
        // Une porte au milieu de chaque séparation entre deux salles (pas au croisement des deux séparations).
        const door =
          (sepX && !sepY && (y - 1) % (ROOM_H + 1) === Math.floor(ROOM_H / 2)) || (sepY && !sepX && (x - 1) % (ROOM_W + 1) === Math.floor(ROOM_W / 2))
        line.push({ kind: door ? 'door' : 'wall', slot: -1 })
      } else {
        const slot = Math.floor((y - 1) / (ROOM_H + 1)) * ROOM_COLS + Math.floor((x - 1) / (ROOM_W + 1))
        const origin = slotOrigin(slot)
        const tile = ROOM_TEMPLATES[rooms[slot] as RoomTemplateId].rows[y - origin.y]?.[x - origin.x]
        line.push({ kind: tile === '#' ? 'wall' : 'floor', slot })
      }
    }
    grid.push(line)
  }
  return grid
}

// Château neuf : aucune dépense, départ et trésor à leur place.
export function emptyRoomRows(rooms: readonly RoomTemplateId[] = DEFAULT_ROOMS): string[] {
  const layout = roomLayout(rooms)
  return layout.map((line, y) =>
    line
      .map((cell, x) => {
        if (x === START_CELL.x && y === START_CELL.y) return 'S'
        if (x === DEFAULT_TREASURE_CELL.x && y === DEFAULT_TREASURE_CELL.y) return 'T'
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
export function freeCellsPerRoom(rooms: readonly RoomTemplateId[], rows: readonly string[]): number[] {
  const free = rooms.map(() => 0)
  roomLayout(rooms).forEach((line, y) =>
    line.forEach((cell, x) => {
      if (cell.kind === 'floor' && rows[y]?.[x] === '.') free[cell.slot] = (free[cell.slot] ?? 0) + 1
    }),
  )
  return free
}
