import type { HeroId, TrapKind } from './content.ts'
import type { Rng } from './rng.ts'

export interface Cell {
  x: number
  y: number
}

// Salle décodée : les coordonnées de cases sont des entiers, pas des unités.
export interface RoomTrap extends Cell {
  kind: TrapKind
}

export interface Room {
  width: number
  height: number
  walls: boolean[]
  start: Cell
  treasure: Cell
  barricades: Cell[]
  traps: RoomTrap[]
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
  // Temps de recharge restant de chacune des compétences.
  skillCooldowns: [number, number, number]
  // Dernière direction demandée (valeurs d'entrée) : sert aux bonds et à l'éclair ; absente de l'empreinte, déduite des entrées.
  faceX: number
  faceY: number
  // Bond en cours : ticks restants et déplacement par tick.
  dashTicks: number
  dashX: number
  dashY: number
  // Barrière d'énergie : dégâts qu'elle peut encore absorber, et ticks avant qu'elle disparaisse.
  barrier: number
  barrierTicks: number
  // Dernier éclat de compétence (rendu seulement, hors empreinte) : numéro 1 à 3 et tick, 0 / -1 si aucun.
  fxSkill: number
  fxTick: number
  // Où dessiner l'éclat : le héros, ou le point d'impact (boule de feu).
  fxX: number
  fxY: number
  // L'invulnérabilité vient d'une compétence (garde, roulade) et non d'un coup reçu : rendu seulement, hors empreinte.
  invulnFromSkill: boolean
}

export interface Barricade extends Cell {
  hp: number
}

export interface Trap extends RoomTrap {
  phase: number
  // Piège désarmé par une compétence : ticks restants pendant lesquels il ne fait rien.
  disabledTicks: number
  // Mine déjà explosée.
  spent: boolean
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
