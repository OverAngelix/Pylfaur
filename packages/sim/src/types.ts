import type { Affinity, GuardianKind, HeroDef, HeroId, TrapKind } from './content.ts'
import type { Rng } from './rng.ts'

export interface Cell {
  x: number
  y: number
}

// Salle décodée : les coordonnées de cases sont des entiers, pas des unités.
export interface RoomTrap extends Cell {
  kind: TrapKind
}

export interface RoomGuardian extends Cell {
  kind: GuardianKind
}

export interface Room {
  width: number
  height: number
  walls: boolean[]
  start: Cell
  treasure: Cell
  barricades: Cell[]
  traps: RoomTrap[]
  guardians: RoomGuardian[]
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
  // Immobilisé par une compétence (salve) : ticks restants pendant lesquels les déplacements sont ignorés.
  rootTicks: number
  // Salve en charge : la flèche part, et touche, quand l'immobilisation prend fin.
  charging: boolean
  // Reste des bonus de dégâts sur les gardiens (en centièmes de dixième) : un +6 % ne rajoute rien à un coup de 10 dixièmes, mais le reste
  // s'accumule d'un coup à l'autre et finit par donner un dixième de plus. Absent de l'empreinte tant qu'il est nul.
  damageCarry: number
  // Barrière d'énergie : dégâts qu'elle peut encore absorber, et ticks avant qu'elle disparaisse.
  barrier: number
  barrierTicks: number
  // Dernier éclat de compétence (rendu seulement, hors empreinte) : numéro 1 à 3 et tick, 0 / -1 si aucun.
  fxSkill: number
  fxTick: number
  // Où dessiner l'éclat : le héros, ou le point d'impact (boule de feu).
  fxX: number
  fxY: number
  // D'où part l'éclat (la boule de feu quitte le héros à cet endroit).
  fxFromX: number
  fxFromY: number
  // L'invulnérabilité vient d'une compétence (garde, roulade) et non d'un coup reçu : rendu seulement, hors empreinte.
  invulnFromSkill: boolean
  // Dernier tir de l'attaque à distance (rendu seulement, hors empreinte) : tick (-1 si aucun), départ et cible.
  shotTick: number
  shotFromX: number
  shotFromY: number
  shotToX: number
  shotToY: number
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

export interface Guardian {
  kind: GuardianKind
  // Position en unités (le gardien se déplace une fois alerté).
  x: number
  y: number
  // Points de vie en dixièmes ; 0 = vaincu (il reste dans la liste pour garder les indices).
  hp: number
  // A vu le héros (ou été touché) : poursuit jusqu'à la mort.
  alerted: boolean
  cooldown: number
  // Derniers coup reçu et coup donné (rendu seulement, hors empreinte).
  hitTick: number
  actTick: number
}

// Projectile d'un gardien archer : avance en ligne droite jusqu'à toucher le héros, un mur ou la fin de sa course.
export interface Projectile {
  x: number
  y: number
  vx: number
  vy: number
  ticks: number
  damage: number
  // Affinité du tireur : le triangle s'applique aux projectiles comme aux coups.
  affinity: Affinity
}

export interface RaidState {
  // Classe jouée ; ses valeurs viennent de HEROES. Absent de l'empreinte : le replay l'annonce.
  heroId: HeroId
  // Le héros tel qu'il joue ce raid (compétences choisies et améliorées, bonus de l'arbre de talents) : c'est lui, pas la table de base, que lit la simulation.
  def: HeroDef
  tick: number
  status: RaidStatus
  rng: Rng
  hero: Hero
  barricades: Barricade[]
  traps: Trap[]
  guardians: Guardian[]
  projectiles: Projectile[]
}
