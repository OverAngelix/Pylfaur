// Cadence fixe de la simulation, identique côté client et serveur.
export const TICK_RATE = 30
// Durée maximale d'un raid du prototype : 60 s.
export const RAID_MAX_TICKS = 60 * TICK_RATE

// Les axes d'entrée sont des entiers : un joystick analogique est quantifié sur cette plage.
export const INPUT_AXIS_MAX = 127

// Vitesses en unités par tick (130 ≈ 4 cases par seconde), tailles en unités.
export const HERO_SPEED = 130
export const HERO_HALF = 300
export const HERO_MAX_HP = 100

export const ATTACK_COOLDOWN = 12
export const ATTACK_RANGE = 1300
export const BARRICADE_HP = 2

export const TRAP_PERIOD = 60
export const TRAP_ACTIVE_TICKS = 30
export const TRAP_DAMAGE = 10
export const TRAP_INVULN_TICKS = 15

// Châteaux (niveau 1 du prototype) : grille fixe, budget de défense en points.
export const CASTLE_WIDTH = 15
export const CASTLE_HEIGHT = 9
export const CASTLE_BUDGET = 60
export const TRAP_COST = 10
export const BARRICADE_COST = 5
