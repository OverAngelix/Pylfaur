import { ROOM_H, ROOM_W, UNIT } from '@pylfaur/sim'
import type { Room } from '@pylfaur/sim'

// Brouillard par salle : chaque salle d'un château modulable reste noire tant que le héros n'y est pas entré (ou n'a pas posé le pied
// sur une de ses portes). Logique pure, sans rendu : la vue est dans room-fog-view.ts.

export interface FogZone {
  slot: number
  // Coin haut gauche de l'intérieur de la salle et sa taille, en cases du château.
  x: number
  y: number
  width: number
  height: number
}

const CELL = ROOM_W + 1
const ROW = ROOM_H + 1

// Les salles d'un château en version 4 à 6 : la taille de la salle de raid donne la grille, un emplacement entièrement muré est vide.
// Les anciens plans (grille libre de 15 × 9) n'ont pas de salles : aucune zone.
export function fogZones(room: Pick<Room, 'width' | 'height' | 'walls'>): FogZone[] {
  if ((room.width - 1) % CELL !== 0 || (room.height - 1) % ROW !== 0) return []
  const cols = (room.width - 1) / CELL
  const rows = (room.height - 1) / ROW
  if (cols < 2 || rows < 2) return []
  const zones: FogZone[] = []
  for (let slot = 0; slot < cols * rows; slot++) {
    const x = 1 + (slot % cols) * CELL
    const y = 1 + Math.floor(slot / cols) * ROW
    let open = false
    for (let dy = 0; dy < ROOM_H && !open; dy++) {
      for (let dx = 0; dx < ROOM_W; dx++) {
        if (!room.walls[(y + dy) * room.width + x + dx]) {
          open = true
          break
        }
      }
    }
    if (open) zones.push({ slot, x, y, width: ROOM_W, height: ROOM_H })
  }
  return zones
}

export class RoomFog {
  readonly zones: FogZone[]
  // Vue d'ensemble du replay du défenseur : tout le château est montré.
  showAll = false
  // Premier tick où le héros a révélé la salle : un replay qui recule peut ainsi la recouvrir de nouveau.
  private readonly firstSeen = new Map<number, number>()
  private readonly cols: number
  private readonly bySlot = new Map<number, FogZone>()

  constructor(private readonly room: Pick<Room, 'width' | 'height' | 'walls' | 'start'>) {
    this.zones = fogZones(room)
    this.cols = (room.width - 1) / CELL
    for (const zone of this.zones) this.bySlot.set(zone.slot, zone)
    this.visit(room.start.x, room.start.y, 0)
  }

  get active(): boolean {
    return this.zones.length > 0
  }

  // Oublie tout, sauf la salle du départ (nouveau raid).
  reset(): void {
    this.firstSeen.clear()
    this.visit(this.room.start.x, this.room.start.y, 0)
  }

  // Salle d'une case du château, ou -1 sur un mur extérieur, une séparation, une porte ou un emplacement vide.
  slotAt(x: number, y: number): number {
    if (x < 1 || y < 1 || x >= this.room.width - 1 || y >= this.room.height - 1) return -1
    if ((x - 1) % CELL === ROOM_W || (y - 1) % ROW === ROOM_H) return -1
    const slot = Math.floor((y - 1) / ROW) * this.cols + Math.floor((x - 1) / CELL)
    return this.bySlot.has(slot) ? slot : -1
  }

  // Le héros est sur la case (x, y) au tick donné : sa salle, ou celles que la porte relie, se découvrent.
  visit(x: number, y: number, tick: number): void {
    const inside = this.slotAt(x, y)
    const slots = inside >= 0 ? [inside] : [this.slotAt(x - 1, y), this.slotAt(x + 1, y), this.slotAt(x, y - 1), this.slotAt(x, y + 1)]
    for (const slot of slots) {
      if (slot < 0) continue
      const seen = this.firstSeen.get(slot)
      if (seen === undefined || tick < seen) this.firstSeen.set(slot, tick)
    }
  }

  // Version en unités de la simulation, pour la position du héros.
  visitAt(unitsX: number, unitsY: number, tick: number): void {
    this.visit(Math.floor(unitsX / UNIT), Math.floor(unitsY / UNIT), tick)
  }

  isRevealed(slot: number, tick: number): boolean {
    if (this.showAll) return true
    const seen = this.firstSeen.get(slot)
    return seen !== undefined && seen <= tick
  }

  // La case (x, y) est-elle dans une salle encore cachée ?
  isHiddenCell(x: number, y: number, tick: number): boolean {
    const slot = this.slotAt(x, y)
    return slot >= 0 && !this.isRevealed(slot, tick)
  }

  // Même question pour une position en unités de la simulation.
  isHiddenAt(unitsX: number, unitsY: number, tick: number): boolean {
    return this.isHiddenCell(Math.floor(unitsX / UNIT), Math.floor(unitsY / UNIT), tick)
  }
}

// Le brouillard d'une salle de raid, ou null quand elle n'a pas de salles (anciens plans, salle de démonstration).
export function createRoomFog(room: Pick<Room, 'width' | 'height' | 'walls' | 'start'>): RoomFog | null {
  const fog = new RoomFog(room)
  return fog.active ? fog : null
}
