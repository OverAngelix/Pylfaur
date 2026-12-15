import { DEFAULT_BUILD } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import type { HeroState, WorkshopInfo } from '../../client/src/profile-api.ts'

// L'Atelier d'un compte neuf, tel que le serveur le renvoie (niveau 1) ; les tests changent ce dont ils ont besoin.
// Les instants sont fixes : un test qui rejoue le temps part de `WORKSHOP_NOW`.
export const WORKSHOP_NOW = Date.UTC(2026, 5, 1, 12)

export const WORKSHOP: WorkshopInfo = {
  nowMs: WORKSHOP_NOW,
  woodAtMs: WORKSHOP_NOW,
  miners: 1,
  maxMiners: 3,
  minerPrice: 120,
  lumberjacks: 1,
  maxLumberjacks: 2,
  lumberjackPrice: 100,
  warehouse: { level: 1, cap: 400, nextCap: 800, price: 300 },
  mine: { depth: 1, cells: 36, dug: 10, stonePerCell: 2, status: 'digging', descentCost: 100, atMs: WORKSHOP_NOW },
  woodPerHour: 6,
  stonePerHour: 8,
}

// Les trois héros d'un compte neuf : niveau 1, aucune expérience, plafond du château de niveau 1.
const fresh: HeroState = {
  xp: 0, level: 1, cap: 5, xpInLevel: 0, xpForNext: 52, blocked: false, build: DEFAULT_BUILD, points: { total: 2, spent: 0 }, respecCost: 0,
}
export const HERO_PROGRESS: Record<HeroId, HeroState> = { sword: { ...fresh }, archer: { ...fresh }, mage: { ...fresh } }
