// Cadence fixe de la simulation, identique côté client et serveur.
export const TICK_RATE = 30
// Durée maximale d'un raid du prototype : 60 s.
export const RAID_MAX_TICKS = 60 * TICK_RATE

// Les axes d'entrée sont des entiers : un joystick analogique est quantifié sur cette plage.
export const INPUT_AXIS_MAX = 127
// Nombre de compétences par héros (touches 1 à 3) ; 0 = aucune.
export const SKILL_COUNT = 3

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

// Économie (étape 3). Valeurs de départ, toutes réglables ici.
// Trésor d'un château : plein à la publication, se reconstitue de TREASURE_INCOME_PER_HOUR jusqu'au plafond.
export const TREASURE_CAP = 1000
export const TREASURE_INCOME_PER_HOUR = 100
// Butin d'un raid réussi : un pourcentage du trésor, plafonné. Un raid raté ne vole rien.
export const LOOT_PERCENT = 20
export const LOOT_MAX = 200
// Bouclier après un pillage réussi : 10 min pendant les tests (8 h prévues pour la bêta).
export const SHIELD_MINUTES = 10
// Quotas sur une fenêtre glissante : par attaquant et par château, puis au total.
export const QUOTA_WINDOW_HOURS = 24
export const MAX_RAIDS_PER_CASTLE_PER_WINDOW = 3
export const MAX_RAIDS_PER_WINDOW = 15
// Trophées (jamais sous 0).
export const TROPHIES_ATTACKER_WIN = 25
export const TROPHIES_ATTACKER_LOSS = -10
export const TROPHIES_DEFENDER_LOSS = -15
export const TROPHIES_DEFENDER_HOLD = 10
// Délai minimal entre deux publications d'un même château (empêche d'effacer un bouclier ou un butin en republiant).
export const REPUBLISH_COOLDOWN_MINUTES = 10
// Trophées d'un nouveau compte (de quoi voir une défaite se traduire par un recul).
export const START_TROPHIES = 100
// Nombre de châteaux affichés dans la liste des adversaires (disponibles d'abord, trophées proches en premier).
export const MATCH_LIST_SIZE = 10
// Un raid lancé doit être terminé dans ce délai, sinon il est abandonné (compté comme un échec pour l'attaquant).
export const RAID_VALIDITY_MINUTES = 5
