import type { HeroId } from './content.ts'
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
  // Compétence demandée (1 à SKILL_COUNT), 0 ou absente = aucune. Enregistrée dès maintenant, utilisée à partir de 4b.
  skill?: number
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
  // Classe jouée ; ses valeurs viennent de HEROES. Absent de l'empreinte : le replay l'annonce.
  heroId: HeroId
  tick: number
  status: RaidStatus
  rng: Rng
  hero: Hero
  barricades: Barricade[]
  traps: Trap[]
}
