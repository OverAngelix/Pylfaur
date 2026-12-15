import { MAX_LEVEL, levelDef, nextUpgrade } from './levels.ts'
import { lootOf } from './economy.ts'
import type { Treasure } from './economy.ts'
import {
  START_WORKERS, advanceMine, advanceWood, descend, descentCost, maxWorkers, mineStatus, raidLoot, warehouseCap, warehouseUpgradePrice, workerPrice,
} from './workshop.ts'
import type { MineState } from './workshop.ts'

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

// Hypothèse : le joueur pille des châteaux du même niveau que le sien et passe voir son Atelier chaque heure. Il améliore dès qu'il en a
// les moyens ; sinon, quand il manque de bois ou de pierre, il dépense son or pour en produire plus (entrepôt, travailleurs, descente), le moins cher d'abord.
// Le temps avance par heures entières ; les raids du jour sont répartis également sur les 24 heures.
export function simulateProgression(options: ProgressionOptions): LevelReached[] {
  const { raidsPerDay, winRate, treasureFill } = options
  const maxHours = (options.maxDays ?? 365) * 24
  const reached: LevelReached[] = [{ level: 1, hours: 0 }]
  let level = 1
  let gold = 0
  let miners = START_WORKERS
  let lumberjacks = START_WORKERS
  let warehouse = 1
  let mine: MineState = { depth: 1, dug: 0, stone: 0, atMs: 0 }
  let wood: Treasure = { amount: 0, atMs: 0 }
  // Les raids rapportent des fractions de ressource par heure : on garde le reste.
  let woodCarry = 0
  let stoneCarry = 0

  for (let hour = 1; hour <= maxHours && level < MAX_LEVEL; hour++) {
    const nowMs = hour * HOUR_MS
    const wins = (raidsPerDay / 24) * winRate
    const cap = levelDef(level).treasureCap
    gold += wins * lootOf(Math.round(cap * treasureFill), cap)
    const loot = raidLoot(level)
    woodCarry += wins * loot.wood
    stoneCarry += wins * loot.stone
    const wholeWood = Math.floor(woodCarry)
    const wholeStone = Math.floor(stoneCarry)
    woodCarry -= wholeWood
    stoneCarry -= wholeStone

    const stock = warehouseCap(warehouse)
    mine = advanceMine(mine, miners, stock, nowMs)
    wood = advanceWood(wood, lumberjacks, stock, nowMs)
    mine = { ...mine, stone: mine.stone + wholeStone }
    wood = { ...wood, amount: wood.amount + wholeWood }

    for (;;) {
      const next = nextUpgrade(level)
      if (!next) break
      if (gold >= next.gold && wood.amount >= next.wood && mine.stone >= next.stone) {
        gold -= next.gold
        wood = { ...wood, amount: wood.amount - next.wood }
        mine = { ...mine, stone: mine.stone - next.stone }
        level = next.level
        reached.push({ level, hours: hour })
        continue
      }

      // Une dépense qui prépare l'amélioration, la moins chère d'abord ; rien d'abordable : on économise.
      const purchases: { price: number; apply: () => void }[] = []
      const needed = Math.max(next.wood, next.stone)
      const price = warehouseUpgradePrice(warehouse)
      if (warehouseCap(warehouse) < needed) {
        if (price !== null) purchases.push({ price, apply: () => warehouse++ })
      } else {
        if (wood.amount < next.wood && lumberjacks < maxWorkers('lumberjack', level)) {
          purchases.push({ price: workerPrice('lumberjack', lumberjacks), apply: () => lumberjacks++ })
        }
        if (mine.stone < next.stone) {
          if (mineStatus(mine, warehouseCap(warehouse)) === 'finished') {
            const cost = descentCost(mine.depth)
            if (cost !== null) purchases.push({ price: cost, apply: () => (mine = descend(mine, nowMs)) })
          } else if (miners < maxWorkers('miner', level)) {
            purchases.push({ price: workerPrice('miner', miners), apply: () => miners++ })
          }
        }
      }
      const choice = purchases.filter((p) => p.price <= gold).sort((a, b) => a.price - b.price)[0]
      if (!choice) break
      gold -= choice.price
      choice.apply()
    }
  }
  for (let l = level + 1; l <= MAX_LEVEL; l++) reached.push({ level: l, hours: null })
  return reached
}
