import { describe, expect, test } from 'vitest'
import { advanceMine, advanceWood } from '@pylfaur/sim'
import type { WorkshopInfo } from '../../client/src/profile-api.ts'
import { clockOffset, liveWorkshop } from '../../client/src/workshop-live.ts'
import { WORKSHOP, WORKSHOP_NOW } from './profile-fixture.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const STOCK = { wood: 50, stone: 20 }
const shop = (over: Partial<WorkshopInfo> = {}, mine: Partial<WorkshopInfo['mine']> = {}): WorkshopInfo => ({ ...WORKSHOP, ...over, mine: { ...WORKSHOP.mine, ...mine } })

describe('horloge', () => {
  test('l’écart est celui du serveur sur l’appareil : une horloge d’appareil fausse ne change rien', () => {
    expect(clockOffset(WORKSHOP, WORKSHOP_NOW)).toBe(0)
    expect(clockOffset(WORKSHOP, WORKSHOP_NOW - 3 * HOUR)).toBe(3 * HOUR)
    expect(clockOffset(WORKSHOP, WORKSHOP_NOW + 5 * MINUTE)).toBe(-5 * MINUTE)
  })
})

describe('liveWorkshop', () => {
  test('à l’instant du serveur : exactement ce que le serveur a envoyé', () => {
    const live = liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW)
    expect(live.wood).toBe(50)
    expect(live.stone).toBe(20)
    expect(live.mine).toEqual({ depth: 1, dug: 10, stone: 20, atMs: WORKSHOP_NOW })
  })

  test('une heure plus tard : 6 bois, 4 cases de pierre (2 chacune) — le même calcul que le serveur', () => {
    const live = liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW + HOUR)
    expect(live.wood).toBe(56)
    expect(live.mine).toEqual({ depth: 1, dug: 14, stone: 28, atMs: WORKSHOP_NOW + HOUR })
    expect(live.mine).toEqual(advanceMine({ depth: 1, dug: 10, stone: 20, atMs: WORKSHOP_NOW }, 1, 400, WORKSHOP_NOW + HOUR))
    expect(live.wood).toBe(advanceWood({ amount: 50, atMs: WORKSHOP_NOW }, 1, 400, WORKSHOP_NOW + HOUR).amount)
  })

  test('le temps ne recule jamais : avant l’heure du serveur, rien ne change', () => {
    expect(liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW - HOUR)).toEqual(liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW))
  })

  test('lire souvent ou rarement donne le même résultat', () => {
    expect(liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW + 3 * HOUR)).toEqual(liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW + 3 * HOUR))
    const half = liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW + 90 * MINUTE)
    expect(half.mine.dug).toBe(16)
    expect(half.wood).toBe(59)
  })

  test('durées restantes : grille et entrepôt', () => {
    const live = liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW)
    expect(live.mineFinishMs).toBe(Math.ceil((26 * HOUR) / 4)) // 26 cases à 4 par heure
    expect(live.woodFullMs).toBe(Math.ceil((350 * HOUR) / 6))
    expect(liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW + HOUR).mineFinishMs).toBe(Math.ceil((22 * HOUR) / 4))
  })

  test('une grille qui se finit avant que l’entrepôt ne soit plein ne le remplira pas', () => {
    // 26 cases × 2 pierres = 52 : loin de remplir 400.
    expect(liveWorkshop(STOCK, WORKSHOP, WORKSHOP_NOW).stoneFullMs).toBeNull()
    // Entrepôt de 60 et 20 de pierre : il se remplit (8 par heure) avant la fin de la grille.
    const small = shop({ warehouse: { ...WORKSHOP.warehouse, cap: 60 } })
    expect(liveWorkshop(STOCK, small, WORKSHOP_NOW).stoneFullMs).toBe(5 * HOUR)
  })

  test('grille finie : les mineurs n’avancent plus et la durée est nulle', () => {
    const done = shop({}, { dug: 36, status: 'finished' })
    const live = liveWorkshop(STOCK, done, WORKSHOP_NOW + 10 * HOUR)
    expect(live.mine.dug).toBe(36)
    expect(live.stone).toBe(20)
    expect(live.mineFinishMs).toBe(0)
  })

  test('sans mineur : la grille n’avance pas et rien ne dit quand elle finira', () => {
    const none = shop({ miners: 0, stonePerHour: 0 })
    const live = liveWorkshop(STOCK, none, WORKSHOP_NOW + 10 * HOUR)
    expect(live.mine.dug).toBe(10)
    expect(live.mineFinishMs).toBeNull()
    expect(live.stoneFullMs).toBeNull()
  })

  test('entrepôt plein de bois : durée nulle ; plus de bûcheron : jamais', () => {
    expect(liveWorkshop({ wood: 400, stone: 0 }, WORKSHOP, WORKSHOP_NOW).woodFullMs).toBe(0)
    expect(liveWorkshop(STOCK, shop({ lumberjacks: 0, woodPerHour: 0 }), WORKSHOP_NOW).woodFullMs).toBeNull()
  })
})
