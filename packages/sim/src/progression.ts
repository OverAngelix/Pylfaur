import { MAX_LEVEL, levelDef, nextUpgrade } from './levels.ts'
import { lootOf, materialsLoot, regenerateMaterials } from './economy.ts'

// Estimation de la progression d'un joueur : combien de temps pour monter de niveau, selon son rythme.
// Rien ici ne sert au jeu : c'est un outil de réglage des prix de l'Atelier (`npm run economy`), avec des hypothèses explicites.
export interface ProgressionOptions {
  // Raids lancés par jour (le quota est de 15) et part de ces raids qui réussissent.
  raidsPerDay: number
  winRate: number
  // Part du plafond que contient en moyenne le trésor d'un château pillé (les raids et la reconstitution le font varier).
  treasureFill: number
  // On cesse de simuler au bout de ce nombre de jours.
  maxDays?: number
}

export interface LevelReached {
  level: number
  // Heures de jeu écoulées quand ce niveau est atteint ; null s'il n'est pas atteint dans le délai.
  hours: number | null
}

const HOUR_MS = 3_600_000

// Hypothèse : le joueur pille des châteaux du même niveau que le sien, et améliore dès qu'il en a les moyens.
// Le temps avance par heures entières ; les raids du jour sont répartis également sur les 24 heures.
export function simulateProgression(options: ProgressionOptions): LevelReached[] {
  const { raidsPerDay, winRate, treasureFill } = options
  const maxHours = (options.maxDays ?? 365) * 24
  const reached: LevelReached[] = [{ level: 1, hours: 0 }]
  let level = 1
  let gold = 0
  let materials = 0

  for (let hour = 1; hour <= maxHours && level < MAX_LEVEL; hour++) {
    const wins = (raidsPerDay / 24) * winRate
    const cap = levelDef(level).treasureCap
    gold += wins * lootOf(Math.round(cap * treasureFill), cap)
    materials = regenerateMaterials(Math.floor(materials), (hour - 1) * HOUR_MS, hour * HOUR_MS, level).amount + wins * materialsLoot(level) + (materials - Math.floor(materials))
    for (let next = nextUpgrade(level); next && gold >= next.gold && materials >= next.materials; next = nextUpgrade(level)) {
      gold -= next.gold
      materials -= next.materials
      level = next.level
      reached.push({ level, hours: hour })
    }
  }
  for (let l = level + 1; l <= MAX_LEVEL; l++) reached.push({ level: l, hours: null })
  return reached
}
