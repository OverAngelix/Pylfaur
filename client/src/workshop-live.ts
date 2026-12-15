import { advanceMine, advanceWood, mineRemainingMs, stockFullMs } from '@pylfaur/sim'
import type { MineState } from '@pylfaur/sim'
import type { WorkshopInfo } from './profile-api.ts'

// L'Atelier « en direct » : le serveur envoie l'état à son heure, le client rejoue la production avec le même code (`packages/sim`)
// pour que les compteurs et la carte avancent entre deux lectures, sans jamais s'écarter de ce que le serveur comptera.

// Écart entre l'horloge du serveur et celle de l'appareil à la réception du profil : une horloge d'appareil fausse ne change rien.
export const clockOffset = (workshop: WorkshopInfo, localNowMs: number): number => workshop.nowMs - localNowMs

export interface LiveWorkshop {
  wood: number
  stone: number
  mine: MineState
  // Durées restantes en millisecondes ; null quand ça n'arrivera pas (mineurs à l'arrêt, ressource qui ne se remplit plus).
  mineFinishMs: number | null
  woodFullMs: number | null
  stoneFullMs: number | null
}

export function liveWorkshop(stock: { wood: number; stone: number }, workshop: WorkshopInfo, nowMs: number): LiveWorkshop {
  // Jamais avant l'instant du serveur : le temps ne recule pas.
  const now = Math.max(nowMs, workshop.nowMs)
  const cap = workshop.warehouse.cap
  const { depth, dug, atMs } = workshop.mine
  const mine = advanceMine({ depth, dug, stone: stock.stone, atMs }, workshop.miners, cap, now)
  const wood = advanceWood({ amount: stock.wood, atMs: workshop.woodAtMs }, workshop.lumberjacks, cap, now)

  const finish = mineRemainingMs(mine, workshop.miners, now)
  const digging = mine.dug < workshop.mine.cells && stock.stone < cap
  const mineFinishMs = mine.dug >= workshop.mine.cells ? 0 : digging ? finish : null
  const stoneFull = digging ? stockFullMs(mine.stone, cap, workshop.stonePerHour, mine.atMs, now) : mine.stone >= cap ? 0 : null
  // Une grille qui se finit avant que l'entrepôt ne soit plein ne le remplira pas : les mineurs attendront la descente.
  const stoneFullMs = stoneFull !== null && stoneFull > 0 && mineFinishMs !== null && mineFinishMs < stoneFull ? null : stoneFull
  return {
    wood: wood.amount,
    stone: mine.stone,
    mine,
    mineFinishMs,
    woodFullMs: stockFullMs(wood.amount, cap, workshop.woodPerHour, wood.atMs, now),
    stoneFullMs,
  }
}
