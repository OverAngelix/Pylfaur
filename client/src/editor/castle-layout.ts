import { MIN_ROOMS, ROOM_H, ROOM_W, defaultTreasureCellOf, emptyRoomRows, gridOf, occupiedSlots, roomLayout, roomSlotAt, roomsConnected, slotOrigin, startCellOf } from '@castle-raid/sim'
import type { RoomSlot } from '@castle-raid/sim'

// D'où vient une salle du nouveau château : de quelle salle de l'ancien (`from`, null si elle est neuve) et si son contenu
// (pièges, gardiens, barricades, murs ajoutés) la suit. Les portes gardent leur état seulement si la salle n'a pas bougé.
export interface RoomSource {
  from: number | null
  content: boolean
}

export const NEW_ROOM: RoomSource = { from: null, content: false }

// Porte entre deux cases de salle voisines (dans l'ordre de lecture), en cases du château ; null si elles ne se touchent pas.
function doorCell(a: number, b: number, cols: number): { x: number; y: number } | null {
  const [low, high] = a < b ? [a, b] : [b, a]
  const origin = slotOrigin(low, cols)
  if (high === low + 1 && Math.floor(high / cols) === Math.floor(low / cols)) return { x: origin.x + ROOM_W, y: origin.y + Math.floor(ROOM_H / 2) }
  if (high === low + cols) return { x: origin.x + Math.floor(ROOM_W / 2), y: origin.y + ROOM_H }
  return null
}

// Recalcule les lignes d'un château quand ses salles changent (ajout, retrait, déplacement, nouveau modèle) :
// départ et trésor reposés selon les règles, contenu des salles conservées recopié, portes mises à jour.
// `sources[n]` dit d'où vient la salle de la case n du nouveau château.
export function relayout(oldRooms: readonly RoomSlot[], oldRows: readonly string[], newRooms: readonly RoomSlot[], sources: readonly RoomSource[]): string[] {
  const grid = gridOf(newRooms.length)
  if (!grid) throw new RangeError('Grille de salles inconnue')
  const rows = emptyRoomRows(newRooms).map((row) => row.replaceAll('S', '.').replaceAll('T', '.').split(''))
  let treasure = null as { x: number; y: number } | null

  newRooms.forEach((id, slot) => {
    const source = sources[slot]
    if (id === null || !source || source.from === null || !source.content || oldRooms[source.from] !== id) return
    const from = slotOrigin(source.from, grid.cols)
    const to = slotOrigin(slot, grid.cols)
    for (let dy = 0; dy < ROOM_H; dy++) {
      for (let dx = 0; dx < ROOM_W; dx++) {
        const tile = oldRows[from.y + dy]?.[from.x + dx]
        if (tile === undefined) continue
        if (tile === 'T') treasure = { x: to.x + dx, y: to.y + dy }
        else if (tile !== 'S') (rows[to.y + dy] as string[])[to.x + dx] = tile
      }
    }
  })

  // Une porte fermée par le joueur le reste tant que ses deux salles sont là où elles étaient.
  const layout = roomLayout(newRooms)
  for (let a = 0; a < newRooms.length; a++) {
    for (const b of [a + 1, a + grid.cols]) {
      const door = b < newRooms.length ? doorCell(a, b, grid.cols) : null
      if (!door || layout[door.y]?.[door.x]?.kind !== 'door') continue
      if (sources[a]?.from !== a || sources[b]?.from !== b) continue
      if (oldRows[door.y]?.[door.x] === '#') (rows[door.y] as string[])[door.x] = '#'
    }
  }

  const start = startCellOf(newRooms)
  ;(rows[start.y] as string[])[start.x] = 'S'
  const first = occupiedSlots(newRooms)[0]
  const spot = treasure && roomSlotAt(treasure.x, treasure.y, newRooms.length) !== first ? treasure : defaultTreasureCellOf(newRooms)
  ;(rows[spot.y] as string[])[spot.x] = 'T'
  return rows.map((row) => row.join(''))
}

// Cases de salle voisines (par un côté) d'une case de la grille.
export function neighbourSlots(slot: number, slots: number): number[] {
  const grid = gridOf(slots)
  if (!grid) return []
  const col = slot % grid.cols
  return [col > 0 ? slot - 1 : -1, col < grid.cols - 1 ? slot + 1 : -1, slot - grid.cols, slot + grid.cols].filter((n) => n >= 0 && n < slots)
}

const without = (rooms: readonly RoomSlot[], slot: number): RoomSlot[] => rooms.map((id, i) => (i === slot ? null : id))

// Peut-on retirer cette salle : il en reste assez, d'un seul bloc ?
export function canRemoveRoom(rooms: readonly RoomSlot[], slot: number): boolean {
  return rooms[slot] != null && occupiedSlots(rooms).length > MIN_ROOMS && roomsConnected(without(rooms, slot))
}

// Peut-on poser une salle ici : la case est vide et touche une salle ?
export function canAddRoom(rooms: readonly RoomSlot[], slot: number): boolean {
  return rooms[slot] === null && neighbourSlots(slot, rooms.length).some((n) => rooms[n] != null)
}

// Peut-on déplacer une salle vers une case vide, sans couper le château en deux ?
export function canMoveRoom(rooms: readonly RoomSlot[], from: number, to: number): boolean {
  if (rooms[from] == null || rooms[to] !== null || from === to) return false
  const moved = without(rooms, from).map((id, i) => (i === to ? rooms[from]! : id))
  return roomsConnected(moved)
}
