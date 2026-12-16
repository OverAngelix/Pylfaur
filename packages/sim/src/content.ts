import { ATTACK_COOLDOWN, ATTACK_RANGE, HERO_HALF, HERO_MAX_HP, HERO_SPEED, TICK_RATE, TRAP_ACTIVE_TICKS, TRAP_COST, TRAP_DAMAGE, TRAP_PERIOD } from './config.ts'
import { UNIT } from './fixed.ts'

// Contenu du jeu décrit par des données : la simulation lit ces définitions, elle n'a pas de valeurs en dur par classe.
// Les héros forment un triangle (archer > épéiste > mage > archer). Il se jouera pleinement avec les gardiens (4d) ;
// pour l'instant chaque classe se distingue face aux pièges et aux barricades. Valeurs de départ, à régler en 4g.
export const HERO_IDS = ['sword', 'archer', 'mage'] as const

export type HeroId = (typeof HERO_IDS)[number]

export const DEFAULT_HERO: HeroId = 'sword'

export function isHeroId(value: unknown): value is HeroId {
  return typeof value === 'string' && (HERO_IDS as readonly string[]).includes(value)
}

const seconds = (s: number) => s * TICK_RATE

export interface AttackDef {
  // Portée mesurée du centre du héros au centre de la cible, en unités.
  range: number
  damage: number
  cooldown: number
  // 'front' : toutes les cibles à portée dans un arc de 120° devant le héros (mêlée, voir `inFront`) ;
  // 'nearest' : la plus proche seulement, où qu'elle soit (visée automatique).
  targets: 'front' | 'nearest'
  // Rayon de zone autour de la cible visée (0 = aucune).
  splash: number
}

export type SkillEffect =
  | { type: 'sweep'; radius: number; damage: number }
  // Une seule flèche chargée `root` ticks, un genou à terre et sans bouger ; à la décoche, elle touche tout à portée.
  | { type: 'volley'; range: number; damage: number; root: number }
  | { type: 'fireball'; range: number; radius: number; damage: number }
  | { type: 'guard'; ticks: number }
  // Bond dans la direction du regard : `speed` unités par tick pendant `ticks` ticks, invulnérable `invuln` ticks.
  | { type: 'dash'; speed: number; ticks: number; invuln: number }
  | { type: 'blink'; distance: number }
  | { type: 'disarm'; radius: number; ticks: number }
  | { type: 'barrier'; absorb: number; ticks: number }
  // Tire sur la cible la plus proche à portée, puis recule à l'opposé d'elle : `speed` unités par tick pendant `ticks` ticks.
  | { type: 'backshot'; range: number; damage: number; speed: number; ticks: number }
  // Pendant `ticks` ticks, les gardiens qui n'ont pas encore vu le héros ne le voient pas.
  | { type: 'camouflage'; ticks: number }
  // Les `count` prochaines flèches du héros immobilisent leur cible `root` ticks.
  | { type: 'bind'; count: number; root: number }
  // Une flèche en ligne droite devant le héros, jusqu'au premier obstacle ou à `range` : `damage` à chaque gardien touché, `radius` de demi-largeur.
  | { type: 'thunder'; range: number; radius: number; damage: number }
  // Pose `count` pièges sur des cases libres de la pièce du héros ; chacun dure `ticks` ticks, inflige `damage` au premier gardien qui passe et le ralentit `slow` ticks.
  | { type: 'huntertrap'; count: number; ticks: number; damage: number; slow: number; radius: number }
  // `count` flèches sur les gardiens les plus proches, à portée et en vue : `tenths` dixièmes de vie perdus par seconde pendant `ticks` ticks.
  | { type: 'poison'; count: number; range: number; ticks: number; tenths: number }
  // Onde de choc autour du héros : `damage` à chaque gardien dans `radius`, étourdi `ticks` ticks.
  | { type: 'quake'; radius: number; damage: number; ticks: number }
  // Un coup immense sur le gardien en face : le héros reste planté `root` ticks, puis `damage` tombe.
  | { type: 'deathblow'; range: number; damage: number; root: number }
  // Rend `percent` % de la vie maximale.
  | { type: 'heal'; percent: number }
  // Pendant `ticks` ticks, chaque coup donné rend `heal` PV.
  | { type: 'bloodlust'; ticks: number; heal: number }
  // Pendant `ticks` ticks : attaque `speed` % plus rapide et `damage` points en plus par coup.
  | { type: 'fury'; ticks: number; speed: number; damage: number }
  // Invoque `count` petits alliés pendant `ticks` ticks.
  | { type: 'summon'; ticks: number; count: number }
  // Mage. Nova de givre : `damage` et ralentissement de `ticks` ticks dans `radius`.
  | { type: 'nova'; radius: number; damage: number; ticks: number }
  // Chaîne d'éclairs : frappe le gardien le plus proche à `range`, puis rebondit `count` fois sur un voisin à `radius` ; `damage` diminue d'un point à chaque saut.
  | { type: 'chain'; range: number; radius: number; damage: number; count: number }
  // Faille : attire pendant `ticks` ticks les gardiens à moins de `radius`.
  | { type: 'rift'; radius: number; ticks: number }
  // Emprise : prend le contrôle de `count` gardiens en vue pendant `ticks` ticks.
  | { type: 'dominate'; ticks: number; count: number }
  // Sanctuaire : une zone de `radius` pendant `ticks` ticks, qui rend `heal` PV toutes les demi-secondes au héros et ralentit les gardiens.
  | { type: 'sanctuary'; radius: number; ticks: number; heal: number }
  // Brise-temps : fige pendant `ticks` ticks les gardiens à moins de `radius`.
  | { type: 'timebreak'; ticks: number; radius: number }

export interface SkillDef {
  id: string
  cooldown: number
  effect: SkillEffect
  // Rayon de l'éclat dessiné au déclenchement (rendu seulement), en unités.
  fxRadius: number
  // Bonus de dégâts de cette compétence sur les gardiens, en pourcentage (amélioration de l'arbre de talents) ; absent = 0.
  damagePercent?: number
  // Bonus propres posés par l'arbre de talents (voir `extras.ts`) ; absent = aucun.
  extra?: Readonly<Record<string, number>>
}

export interface HeroDef {
  id: HeroId
  maxHp: number
  // Unités par tick.
  speed: number
  // Demi-côté de la boîte de collision, en unités.
  half: number
  attack: AttackDef
  skills: readonly [SkillDef, SkillDef, SkillDef]
  // Bonus de dégâts sur les gardiens, en pourcentage (arbre de talents). Les barricades n'ont que 2 points de vie : un pourcentage n'y changerait rien.
  damagePercent: number
  // Dégâts reçus, en pourcentage (arbre de talents) : négatif = le héros encaisse moins ; absent = 0.
  damageTakenPercent?: number
  // « Chasseur solitaire » : bonus de dégâts s'il n'y a qu'un gardien en vue, moitié moins de malus sinon ; absent = 0.
  soloPercent?: number
  // Les soins sont plus forts de ce pourcentage (arbre de talents) ; absent = 0.
  healPercent?: number
  // Durée des zones et barrières (+ %), durée des statuts qu'il pose (+ %) : arbre de talents ; absents = 0.
  spanPercent?: number
  statusPercent?: number
  // « Acharnement » : une fois par raid, un coup mortel laisse 1 PV.
  surviveOnce?: boolean
}

export const HEROES: Record<HeroId, HeroDef> = {
  // Solide et lent, frappe tout ce qui est au contact.
  sword: {
    id: 'sword',
    maxHp: 120,
    speed: 115,
    half: HERO_HALF,
    attack: { range: ATTACK_RANGE, damage: 1, cooldown: ATTACK_COOLDOWN, targets: 'front', splash: 0 },
    damagePercent: 0,
    skills: [
      { id: 'whirlwind', cooldown: seconds(5), effect: { type: 'sweep', radius: 1.5 * UNIT, damage: 2 }, fxRadius: 1.5 * UNIT },
      { id: 'guard', cooldown: seconds(12), effect: { type: 'guard', ticks: seconds(1.5) }, fxRadius: 0.8 * UNIT },
      { id: 'charge', cooldown: seconds(8), effect: { type: 'dash', speed: 500, ticks: 6, invuln: 0 }, fxRadius: 0.8 * UNIT },
    ],
  },
  // Rapide et fragile, tire de loin sur la cible la plus proche.
  archer: {
    id: 'archer',
    maxHp: 95,
    speed: 150,
    half: HERO_HALF,
    attack: { range: 4 * UNIT, damage: 1, cooldown: 18, targets: 'nearest', splash: 0 },
    damagePercent: 0,
    skills: [
      { id: 'roll', cooldown: seconds(6), effect: { type: 'dash', speed: 500, ticks: 4, invuln: seconds(0.5) }, fxRadius: 0.8 * UNIT },
            { id: 'volley', cooldown: seconds(9), effect: { type: 'volley', range: 5 * UNIT, damage: 1, root: seconds(0.5) }, fxRadius: 5 * UNIT },
      { id: 'disarm', cooldown: seconds(14), effect: { type: 'disarm', radius: 3 * UNIT, ticks: seconds(3) }, fxRadius: 3 * UNIT },
    ],
  },
  // Polyvalent : dégâts de zone, déplacement instantané, bouclier d'énergie. Reprend les valeurs de base du prototype.
  mage: {
    id: 'mage',
    maxHp: 115,
    speed: HERO_SPEED,
    half: HERO_HALF,
    attack: { range: 3 * UNIT, damage: 1, cooldown: 24, targets: 'nearest', splash: UNIT },
    damagePercent: 0,
    skills: [
      { id: 'fireball', cooldown: seconds(7), effect: { type: 'fireball', range: 5 * UNIT, radius: 2 * UNIT, damage: 3 }, fxRadius: 2 * UNIT },
      { id: 'blink', cooldown: seconds(10), effect: { type: 'blink', distance: 4 * UNIT }, fxRadius: 0.8 * UNIT },
      { id: 'barrier', cooldown: seconds(15), effect: { type: 'barrier', absorb: 30, ticks: seconds(5) }, fxRadius: 0.8 * UNIT },
    ],
  },
}

// Les compétences à débloquer de chaque emplacement, après celle de base : le rang dans cette liste (plus 1) est l'option de l'emplacement.
// Elles arrivent classe par classe ; les nœuds de l'arbre qui les débloquent (`unlock`) restent scellés tant qu'elles n'existent pas.
export type SlotExtras = readonly [readonly SkillDef[], readonly SkillDef[], readonly SkillDef[]]

export const HERO_EXTRA_SKILLS: Record<HeroId, SlotExtras> = {
  sword: [
    [
      { id: 'quake', cooldown: seconds(9), effect: { type: 'quake', radius: 3 * UNIT, damage: 2, ticks: seconds(1.5) }, fxRadius: 3 * UNIT },
      { id: 'deathblow', cooldown: seconds(10), effect: { type: 'deathblow', range: 1.8 * UNIT, damage: 12, root: 12 }, fxRadius: 1.4 * UNIT },
    ],
    [
      { id: 'secondwind', cooldown: seconds(20), effect: { type: 'heal', percent: 30 }, fxRadius: 0.8 * UNIT },
      { id: 'bloodlust', cooldown: seconds(16), effect: { type: 'bloodlust', ticks: seconds(8), heal: 2 }, fxRadius: 0.8 * UNIT },
    ],
    [
      { id: 'fury', cooldown: seconds(14), effect: { type: 'fury', ticks: seconds(6), speed: 60, damage: 1 }, fxRadius: 1.2 * UNIT },
      { id: 'divine', cooldown: seconds(20), effect: { type: 'summon', ticks: seconds(10), count: 1 }, fxRadius: 1 * UNIT },
    ],
  ],
  archer: [
    [
      { id: 'retreat', cooldown: seconds(8), effect: { type: 'backshot', range: 4 * UNIT, damage: 5, speed: 500, ticks: 6 }, fxRadius: 0.8 * UNIT },
      { id: 'camouflage', cooldown: seconds(14), effect: { type: 'camouflage', ticks: seconds(4) }, fxRadius: 0.8 * UNIT },
    ],
    [
      { id: 'bind', cooldown: seconds(12), effect: { type: 'bind', count: 5, root: seconds(2) }, fxRadius: 0.8 * UNIT },
      { id: 'thunder', cooldown: seconds(40), effect: { type: 'thunder', range: 24 * UNIT, radius: 500, damage: 6 }, fxRadius: UNIT },
    ],
    [
      { id: 'huntertrap', cooldown: seconds(14), effect: { type: 'huntertrap', count: 3, ticks: seconds(10), damage: 5, slow: seconds(3), radius: 600 }, fxRadius: 0.8 * UNIT },
      { id: 'poison', cooldown: seconds(10), effect: { type: 'poison', count: 3, range: 5 * UNIT, ticks: seconds(4), tenths: 10 }, fxRadius: UNIT },
    ],
  ],
  mage: [
    [
      { id: 'frostnova', cooldown: seconds(10), effect: { type: 'nova', radius: 2.5 * UNIT, damage: 2, ticks: seconds(3) }, fxRadius: 2.5 * UNIT },
      { id: 'chainlightning', cooldown: seconds(9), effect: { type: 'chain', range: 5 * UNIT, radius: 3 * UNIT, damage: 4, count: 2 }, fxRadius: UNIT },
    ],
    [
      { id: 'rift', cooldown: seconds(12), effect: { type: 'rift', radius: 4.5 * UNIT, ticks: seconds(2) }, fxRadius: 4.5 * UNIT },
      { id: 'dominate', cooldown: seconds(25), effect: { type: 'dominate', ticks: seconds(10), count: 1 }, fxRadius: UNIT },
    ],
    [
      { id: 'sanctuary', cooldown: seconds(18), effect: { type: 'sanctuary', radius: 2 * UNIT, ticks: seconds(5), heal: 1 }, fxRadius: 2 * UNIT },
      { id: 'timebreak', cooldown: seconds(30), effect: { type: 'timebreak', ticks: seconds(3), radius: 8 * UNIT }, fxRadius: 8 * UNIT },
    ],
  ],
}

// ---------------------------------------------------------------------------------------------------------------------
// Pièges. Chaque type a son caractère dans le plan du château, son coût en points de budget et son comportement.
// `^` garde son sens de la version 1 : les châteaux déjà publiés restent valides tels quels.
export const TRAP_KINDS = ['spikes', 'fire', 'glue', 'gate', 'blade-h', 'blade-v', 'mine'] as const

export type TrapKind = (typeof TRAP_KINDS)[number]

export type TrapBehavior =
  // Dangereux le début de chaque période (phase tirée de la graine).
  | 'cycle'
  // Toujours actif (ralentissement).
  | 'always'
  // Bloque comme un mur pendant le début de chaque période.
  | 'gate'
  // Se déplace d'un côté à l'autre de sa case, aller-retour sur une période.
  | 'blade'
  // Explose au premier contact, une seule fois.
  | 'mine'

export interface TrapDef {
  id: TrapKind
  // Caractère dans les lignes du plan.
  char: string
  cost: number
  behavior: TrapBehavior
  // Période et durée d'activité (ou de fermeture pour la herse), en ticks ; 0 quand ça n'a pas de sens.
  period: number
  active: number
  damage: number
  // Rayon de la zone en cases autour de la case du piège : 0 = la case seule, 1 = les 3 × 3.
  area: number
}

export const TRAPS: Record<TrapKind, TrapDef> = {
  spikes: { id: 'spikes', char: '^', cost: TRAP_COST, behavior: 'cycle', period: TRAP_PERIOD, active: TRAP_ACTIVE_TICKS, damage: TRAP_DAMAGE, area: 0 },
  fire: { id: 'fire', char: 'F', cost: 9, behavior: 'cycle', period: seconds(3), active: seconds(1), damage: 15, area: 1 },
  glue: { id: 'glue', char: 'G', cost: 3, behavior: 'always', period: 0, active: 0, damage: 0, area: 0 },
  gate: { id: 'gate', char: 'H', cost: 6, behavior: 'gate', period: seconds(3), active: seconds(1.5), damage: 15, area: 0 },
  'blade-h': { id: 'blade-h', char: 'W', cost: 9, behavior: 'blade', period: seconds(4), active: 0, damage: 20, area: 0 },
  'blade-v': { id: 'blade-v', char: 'V', cost: 9, behavior: 'blade', period: seconds(4), active: 0, damage: 20, area: 0 },
  mine: { id: 'mine', char: 'X', cost: 6, behavior: 'mine', period: 0, active: 0, damage: 25, area: 1 },
}

export const TRAP_BY_CHAR: Readonly<Record<string, TrapKind>> = Object.fromEntries(TRAP_KINDS.map((kind) => [TRAPS[kind].char, kind]))

export function isTrapKind(value: unknown): value is TrapKind {
  return typeof value === 'string' && (TRAP_KINDS as readonly string[]).includes(value)
}

// Demi-côté de la lame (en unités) et sa course de chaque côté de sa case : elle va d'une case voisine à l'autre.
export const BLADE_HALF = 450
export const BLADE_REACH = UNIT
// Le ralentissement de la toile : la vitesse est divisée par cette valeur.
export const GLUE_SLOWDOWN = 2

// ---------------------------------------------------------------------------------------------------------------------
// Gardiens. Immobiles à leur poste jusqu'à ce qu'ils voient le héros, puis ils le poursuivent jusqu'à la mort de l'un des deux.
// Leurs points de vie sont en dixièmes de point : les dégâts du héros sont multipliés par DAMAGE_TENTHS puis par le triangle.
export const GUARDIAN_KINDS = ['soldier', 'bowman', 'priest', 'shield', 'chief', 'darkmage'] as const

export type GuardianKind = (typeof GUARDIAN_KINDS)[number]

// Triangle : distance > mêlée > magie > distance. Un héros a l'affinité de sa classe ; le chef n'en a pas.
export type Affinity = 'melee' | 'ranged' | 'magic' | 'neutral'

export const HERO_AFFINITY: Record<HeroId, Affinity> = { sword: 'melee', archer: 'ranged', mage: 'magic' }

const BEATS: Partial<Record<Affinity, Affinity>> = { ranged: 'melee', melee: 'magic', magic: 'ranged' }

// 1 si l'attaquant a l'avantage, -1 s'il a le désavantage, 0 sinon.
export function matchup(attacker: Affinity, defender: Affinity): -1 | 0 | 1 {
  if (BEATS[attacker] === defender) return 1
  if (BEATS[defender] === attacker) return -1
  return 0
}

// Avantage : +50 % ; désavantage : -33 %. Entiers seulement.
export function scaleDamage(amount: number, advantage: -1 | 0 | 1): number {
  if (advantage > 0) return Math.trunc((amount * 5) / 4)
  if (advantage < 0) return Math.trunc((amount * 4) / 5)
  return amount
}

export const DAMAGE_TENTHS = 10
// Distance à laquelle un gardien voit le héros (en ligne droite, sans mur entre eux).
export const GUARDIAN_VISION = 7 * UNIT

export type GuardianRole = 'melee' | 'ranged' | 'healer'

export interface GuardianDef {
  id: GuardianKind
  char: string
  cost: number
  // Points de vie, en dixièmes.
  hp: number
  // Unités par tick.
  speed: number
  // Demi-côté de la boîte, en unités.
  half: number
  affinity: Affinity
  role: GuardianRole
  // Dégâts infligés au héros (points de vie du héros) : coup au contact ou projectile.
  damage: number
  // Mêlée : portée du coup, centre à centre. Distance : distance à laquelle il s'arrête et tire. Soigneur : distance à laquelle il reste.
  reach: number
  cooldown: number
  // Soigneur : points de vie rendus (en dixièmes) aux alliés dans le rayon, à chaque cooldown.
  healAmount: number
  healRadius: number
  // Le héros ne peut pas le traverser : un gardien posé dans une porte barre la route tant qu'il n'est pas vaincu.
  solid: boolean
}

export const PROJECTILE_SPEED = 200
export const PROJECTILE_HALF = 150
export const PROJECTILE_TICKS = 90

export const GUARDIANS: Record<GuardianKind, GuardianDef> = {
  soldier: {
    id: 'soldier', char: '1', cost: 10, hp: 40, speed: 110, half: 300, affinity: 'melee', role: 'melee',
    damage: 10, reach: 800, cooldown: seconds(1), healAmount: 0, healRadius: 0, solid: true,
  },
  bowman: {
    id: 'bowman', char: '2', cost: 12, hp: 45, speed: 80, half: 300, affinity: 'ranged', role: 'ranged',
    damage: 10, reach: 3500, cooldown: seconds(1.5), healAmount: 0, healRadius: 0, solid: true,
  },
  priest: {
    id: 'priest', char: '3', cost: 10, hp: 40, speed: 80, half: 300, affinity: 'magic', role: 'healer',
    damage: 0, reach: 4500, cooldown: seconds(2), healAmount: 20, healRadius: 3 * UNIT, solid: true,
  },
  shield: {
    id: 'shield', char: '4', cost: 12, hp: 120, speed: 60, half: 400, affinity: 'melee', role: 'melee',
    damage: 6, reach: 1000, cooldown: seconds(1), healAmount: 0, healRadius: 0, solid: true,
  },
  // Mage noir : tire de loin des projectiles de magie (le « mage blanc » est le prêtre, qui soigne).
  darkmage: {
    id: 'darkmage', char: '6', cost: 16, hp: 30, speed: 90, half: 300, affinity: 'magic', role: 'ranged',
    damage: 15, reach: 4000, cooldown: seconds(2), healAmount: 0, healRadius: 0, solid: true,
  },
  chief: {
    id: 'chief', char: '5', cost: 25, hp: 180, speed: 100, half: 400, affinity: 'neutral', role: 'melee',
    damage: 25, reach: 1100, cooldown: seconds(2), healAmount: 0, healRadius: 0, solid: true,
  },
}

export const GUARDIAN_BY_CHAR: Readonly<Record<string, GuardianKind>> = Object.fromEntries(GUARDIAN_KINDS.map((kind) => [GUARDIANS[kind].char, kind]))

export function isGuardianKind(value: unknown): value is GuardianKind {
  return typeof value === 'string' && (GUARDIAN_KINDS as readonly string[]).includes(value)
}
