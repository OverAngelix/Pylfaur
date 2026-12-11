import { ATTACK_COOLDOWN, ATTACK_RANGE, HERO_HALF, HERO_MAX_HP, HERO_SPEED, TICK_RATE } from './config.ts'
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
  // 'all' : toutes les cibles à portée (mêlée) ; 'nearest' : la plus proche seulement (visée automatique).
  targets: 'all' | 'nearest'
  // Rayon de zone autour de la cible visée (0 = aucune).
  splash: number
}

export type SkillEffect =
  | { type: 'sweep'; radius: number; damage: number }
  | { type: 'volley'; range: number; damage: number }
  | { type: 'fireball'; range: number; radius: number; damage: number }
  | { type: 'guard'; ticks: number }
  // Bond dans la direction du regard : `speed` unités par tick pendant `ticks` ticks, invulnérable `invuln` ticks.
  | { type: 'dash'; speed: number; ticks: number; invuln: number }
  | { type: 'blink'; distance: number }
  | { type: 'disarm'; radius: number; ticks: number }
  | { type: 'barrier'; absorb: number; ticks: number }

export interface SkillDef {
  id: string
  cooldown: number
  effect: SkillEffect
  // Rayon de l'éclat dessiné au déclenchement (rendu seulement), en unités.
  fxRadius: number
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
}

export const HEROES: Record<HeroId, HeroDef> = {
  // Solide et lent, frappe tout ce qui est au contact.
  sword: {
    id: 'sword',
    maxHp: 130,
    speed: 115,
    half: HERO_HALF,
    attack: { range: ATTACK_RANGE, damage: 1, cooldown: ATTACK_COOLDOWN, targets: 'all', splash: 0 },
    skills: [
      { id: 'whirlwind', cooldown: seconds(5), effect: { type: 'sweep', radius: 1.5 * UNIT, damage: 2 }, fxRadius: 1.5 * UNIT },
      { id: 'guard', cooldown: seconds(12), effect: { type: 'guard', ticks: seconds(1.5) }, fxRadius: 0.8 * UNIT },
      { id: 'charge', cooldown: seconds(8), effect: { type: 'dash', speed: 500, ticks: 6, invuln: 0 }, fxRadius: 0.8 * UNIT },
    ],
  },
  // Rapide et fragile, tire de loin sur la cible la plus proche.
  archer: {
    id: 'archer',
    maxHp: 80,
    speed: 150,
    half: HERO_HALF,
    attack: { range: 4 * UNIT, damage: 1, cooldown: 18, targets: 'nearest', splash: 0 },
    skills: [
      { id: 'roll', cooldown: seconds(6), effect: { type: 'dash', speed: 500, ticks: 4, invuln: seconds(0.5) }, fxRadius: 0.8 * UNIT },
      { id: 'volley', cooldown: seconds(9), effect: { type: 'volley', range: 5 * UNIT, damage: 1 }, fxRadius: 5 * UNIT },
      { id: 'disarm', cooldown: seconds(14), effect: { type: 'disarm', radius: 3 * UNIT, ticks: seconds(3) }, fxRadius: 3 * UNIT },
    ],
  },
  // Polyvalent : dégâts de zone, déplacement instantané, bouclier d'énergie. Reprend les valeurs de base du prototype.
  mage: {
    id: 'mage',
    maxHp: HERO_MAX_HP,
    speed: HERO_SPEED,
    half: HERO_HALF,
    attack: { range: 3 * UNIT, damage: 1, cooldown: 24, targets: 'nearest', splash: UNIT },
    skills: [
      { id: 'fireball', cooldown: seconds(7), effect: { type: 'fireball', range: 5 * UNIT, radius: 2 * UNIT, damage: 3 }, fxRadius: 2 * UNIT },
      { id: 'blink', cooldown: seconds(10), effect: { type: 'blink', distance: 4 * UNIT }, fxRadius: 0.8 * UNIT },
      { id: 'barrier', cooldown: seconds(15), effect: { type: 'barrier', absorb: 30, ticks: seconds(5) }, fxRadius: 0.8 * UNIT },
    ],
  },
}
