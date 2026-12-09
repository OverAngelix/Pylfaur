import { ATTACK_COOLDOWN, ATTACK_RANGE, HERO_HALF, HERO_MAX_HP, HERO_SPEED } from './config.ts'

// Contenu du jeu décrit par des données : la simulation lit ces définitions, elle n'a pas de valeurs en dur par classe.
// Les héros forment un triangle (épéiste > mage > archer > épéiste) ; archer et mage arrivent en 4b.
export const HERO_IDS = ['sword'] as const

export type HeroId = (typeof HERO_IDS)[number]

export const DEFAULT_HERO: HeroId = 'sword'

export interface HeroDef {
  id: HeroId
  maxHp: number
  // Unités par tick.
  speed: number
  // Demi-côté de la boîte de collision, en unités.
  half: number
  attackCooldown: number
  attackRange: number
}

export const HEROES: Record<HeroId, HeroDef> = {
  sword: {
    id: 'sword',
    maxHp: HERO_MAX_HP,
    speed: HERO_SPEED,
    half: HERO_HALF,
    attackCooldown: ATTACK_COOLDOWN,
    attackRange: ATTACK_RANGE,
  },
}

export function isHeroId(value: unknown): value is HeroId {
  return typeof value === 'string' && (HERO_IDS as readonly string[]).includes(value)
}
