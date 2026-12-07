import type { Rng } from './rng.ts'

export interface Cell {
  x: number
  y: number
}

// Salle décodée : les coordonnées de cases sont des entiers, pas des unités.
export interface Room {
  width: number
  height: number
  walls: boolean[]
  start: Cell
  treasure: Cell
  barricades: Cell[]
  traps: Cell[]
}

export interface RaidInput {
  mx: number
  my: number
  attack: boolean
}

export type RaidStatus = 'running' | 'won' | 'dead' | 'timeout'

export interface Hero {
  x: number
  y: number
  hp: number
  attackCooldown: number
  invulnTicks: number
}

export interface Barricade extends Cell {
  hp: number
}

export interface Trap extends Cell {
  phase: number
}

export interface RaidState {
  tick: number
  status: RaidStatus
  rng: Rng
  hero: Hero
  barricades: Barricade[]
  traps: Trap[]
}
