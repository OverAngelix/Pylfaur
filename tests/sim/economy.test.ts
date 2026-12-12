import { describe, expect, test } from 'vitest'
import {
  LOOT_MAX,
  MAX_RAIDS_PER_CASTLE_PER_WINDOW,
  MAX_RAIDS_PER_WINDOW,
  REPUBLISH_COOLDOWN_MINUTES,
  SHIELD_MINUTES,
  TREASURE_CAP,
  TREASURE_INCOME_PER_HOUR,
  checkRaidAllowed,
  createRng,
  lootOf,
  materialsCapOf,
  materialsLoot,
  nextInt,
  regenerateMaterials,
  regenerateTreasure,
  republishWaitMs,
  settleRaid,
  shieldUntilMs,
} from '@burgle-burg/sim'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const T0 = Date.UTC(2026, 0, 1)

describe('valeurs de départ (décisions de l’étape 3)', () => {
  test('trésor 1000, +100 or/h, butin 20 % plafonné, bouclier 10 min, quotas 3 et 15, republication toutes les 10 min', () => {
    expect(TREASURE_CAP).toBe(1000)
    expect(TREASURE_INCOME_PER_HOUR).toBe(100)
    expect(lootOf(1000)).toBe(200)
    expect(SHIELD_MINUTES).toBe(10)
    expect(MAX_RAIDS_PER_CASTLE_PER_WINDOW).toBe(3)
    expect(MAX_RAIDS_PER_WINDOW).toBe(15)
    expect(REPUBLISH_COOLDOWN_MINUTES).toBe(10)
  })
})

describe('lootOf', () => {
  test('20 % du trésor, arrondi à l’inférieur', () => {
    expect(lootOf(0)).toBe(0)
    expect(lootOf(4)).toBe(0)
    expect(lootOf(5)).toBe(1)
    expect(lootOf(999)).toBe(199)
    expect(lootOf(1000)).toBe(200)
  })

  test('plafonné à LOOT_MAX même si le trésor dépassait un jour son plafond actuel', () => {
    expect(lootOf(5000)).toBe(LOOT_MAX)
  })

  test('jamais négatif, jamais plus que le trésor, jamais plus que le plafond (1000 trésors tirés au hasard)', () => {
    const rng = createRng(7)
    for (let i = 0; i < 1000; i++) {
      const treasure = nextInt(rng, 3000 + 1)
      const loot = lootOf(treasure)
      expect(loot).toBeGreaterThanOrEqual(0)
      expect(loot).toBeLessThanOrEqual(treasure)
      expect(loot).toBeLessThanOrEqual(LOOT_MAX)
    }
  })

  test('refuse un montant invalide', () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => lootOf(bad), String(bad)).toThrow(RangeError)
  })
})

describe('regenerateTreasure', () => {
  test('+100 or par heure', () => {
    expect(regenerateTreasure(500, T0, T0 + HOUR).amount).toBe(600)
    expect(regenerateTreasure(500, T0, T0 + 3 * HOUR).amount).toBe(800)
  })

  test('une unité d’or toutes les 36 secondes', () => {
    expect(regenerateTreasure(0, T0, T0 + 35_999).amount).toBe(0)
    expect(regenerateTreasure(0, T0, T0 + 36_000).amount).toBe(1)
  })

  test('jamais au-delà du plafond, et le compteur repart de l’instant présent une fois plein', () => {
    expect(regenerateTreasure(950, T0, T0 + 10 * HOUR)).toEqual({ amount: TREASURE_CAP, atMs: T0 + 10 * HOUR })
    expect(regenerateTreasure(TREASURE_CAP, T0, T0 + 5 * HOUR)).toEqual({ amount: TREASURE_CAP, atMs: T0 + 5 * HOUR })
  })

  test('un château plein pillé ne reçoit pas de revenu « en retard » : seul le temps depuis le pillage compte', () => {
    const afterRaid = regenerateTreasure(TREASURE_CAP, T0, T0 + 10 * HOUR)
    // pillage à T0 + 10 h : le trésor tombe à 800 et le compteur repart de là
    const next = regenerateTreasure(800, afterRaid.atMs, afterRaid.atMs + HOUR)
    expect(next.amount).toBe(900)
  })

  test('l’horloge qui recule ne change rien', () => {
    expect(regenerateTreasure(300, T0, T0 - HOUR)).toEqual({ amount: 300, atMs: T0 })
    expect(regenerateTreasure(300, T0, T0)).toEqual({ amount: 300, atMs: T0 })
  })

  test('la fraction d’or en cours n’est pas perdue : lire souvent ou rarement donne le même résultat', () => {
    const rng = createRng(11)
    for (let run = 0; run < 100; run++) {
      const start = nextInt(rng, 600 + 1)
      let state = { amount: start, atMs: T0 }
      let now = T0
      for (let i = 0; i < 40; i++) {
        now += 1 + nextInt(rng, 20 * MINUTE)
        state = regenerateTreasure(state.amount, state.atMs, now)
      }
      expect(state.amount, `départ ${start}`).toBe(regenerateTreasure(start, T0, now).amount)
    }
  })

  test('monotone et borné (1000 cas au hasard)', () => {
    const rng = createRng(3)
    for (let i = 0; i < 1000; i++) {
      const amount = nextInt(rng, TREASURE_CAP + 1)
      const elapsed = nextInt(rng, 30 * HOUR + 1)
      const out = regenerateTreasure(amount, T0, T0 + elapsed)
      expect(out.amount).toBeGreaterThanOrEqual(amount)
      expect(out.amount).toBeLessThanOrEqual(TREASURE_CAP)
      expect(out.atMs).toBeGreaterThanOrEqual(T0)
      expect(out.atMs).toBeLessThanOrEqual(T0 + elapsed)
    }
  })

  test('refuse des entrées invalides', () => {
    expect(() => regenerateTreasure(-1, T0, T0)).toThrow(RangeError)
    expect(() => regenerateTreasure(1, 1.5, T0)).toThrow(RangeError)
    expect(() => regenerateTreasure(1, T0, Number.NaN)).toThrow(RangeError)
  })
})

describe('settleRaid', () => {
  const base = { treasure: 1000, attackerTrophies: 100, defenderTrophies: 100 }

  test('victoire : butin, trophées de l’attaquant +25 et du défenseur −15, bouclier', () => {
    expect(settleRaid({ ...base, won: true })).toEqual({
      loot: 200,
      treasure: 800,
      attackerTrophies: 125,
      defenderTrophies: 85,
      attackerDelta: 25,
      defenderDelta: -15,
      shield: true,
    })
  })

  test('échec : rien de volé, attaquant −10, défenseur +10, pas de bouclier', () => {
    expect(settleRaid({ ...base, won: false })).toEqual({
      loot: 0,
      treasure: 1000,
      attackerTrophies: 90,
      defenderTrophies: 110,
      attackerDelta: -10,
      defenderDelta: 10,
      shield: false,
    })
  })

  test('les trophées ne passent jamais sous 0 et la variation annoncée est celle qui est appliquée', () => {
    const lost = settleRaid({ treasure: 500, attackerTrophies: 4, defenderTrophies: 0, won: false })
    expect(lost.attackerTrophies).toBe(0)
    expect(lost.attackerDelta).toBe(-4)
    const pillaged = settleRaid({ treasure: 500, attackerTrophies: 0, defenderTrophies: 10, won: true })
    expect(pillaged.defenderTrophies).toBe(0)
    expect(pillaged.defenderDelta).toBe(-10)
  })

  test('conservation : l’or gagné par l’attaquant est exactement celui perdu par le défenseur (2000 raids au hasard)', () => {
    const rng = createRng(5)
    for (let i = 0; i < 2000; i++) {
      const input = {
        won: nextInt(rng, 2) === 1,
        treasure: nextInt(rng, TREASURE_CAP + 1),
        attackerTrophies: nextInt(rng, 500 + 1),
        defenderTrophies: nextInt(rng, 500 + 1),
      }
      const out = settleRaid(input)
      expect(out.treasure + out.loot).toBe(input.treasure)
      expect(out.treasure).toBeGreaterThanOrEqual(0)
      expect(out.loot).toBeGreaterThanOrEqual(0)
      expect(out.loot).toBeLessThanOrEqual(LOOT_MAX)
      expect(out.attackerTrophies).toBeGreaterThanOrEqual(0)
      expect(out.defenderTrophies).toBeGreaterThanOrEqual(0)
      expect(out.attackerTrophies - input.attackerTrophies).toBe(out.attackerDelta)
      expect(out.defenderTrophies - input.defenderTrophies).toBe(out.defenderDelta)
      expect(out.shield).toBe(input.won)
      if (!input.won) expect(out.loot).toBe(0)
    }
  })

  test('piller encore et encore un même château le vide de moins en moins vite, sans jamais le rendre négatif', () => {
    let treasure = TREASURE_CAP
    for (let i = 0; i < 200; i++) {
      const out = settleRaid({ won: true, treasure, attackerTrophies: 0, defenderTrophies: 0 })
      expect(out.treasure).toBeGreaterThanOrEqual(0)
      expect(out.loot).toBeLessThanOrEqual(treasure)
      treasure = out.treasure
    }
    expect(treasure).toBeLessThan(5)
  })
})

describe('shieldUntilMs', () => {
  test('10 minutes après le pillage', () => {
    expect(shieldUntilMs(T0)).toBe(T0 + 10 * MINUTE)
  })
})

describe('checkRaidAllowed', () => {
  const open = { nowMs: T0, shieldUntilMs: null, raidsOnCastle: 0, raidsTotal: 0 }

  test('autorisé par défaut', () => {
    expect(checkRaidAllowed(open)).toEqual({ ok: true })
  })

  test('château sous bouclier : refusé avec le temps restant, autorisé à la seconde où il se lève', () => {
    expect(checkRaidAllowed({ ...open, shieldUntilMs: T0 + 5 * MINUTE })).toEqual({ ok: false, reason: 'shielded', retryAfterMs: 5 * MINUTE })
    expect(checkRaidAllowed({ ...open, shieldUntilMs: T0 })).toEqual({ ok: true })
    expect(checkRaidAllowed({ ...open, shieldUntilMs: T0 - 1 })).toEqual({ ok: true })
  })

  test('3 raids par château : le 4e est refusé', () => {
    expect(checkRaidAllowed({ ...open, raidsOnCastle: 2 })).toEqual({ ok: true })
    expect(checkRaidAllowed({ ...open, raidsOnCastle: 3 })).toEqual({ ok: false, reason: 'castle-quota' })
  })

  test('15 raids au total : le 16e est refusé', () => {
    expect(checkRaidAllowed({ ...open, raidsTotal: 14 })).toEqual({ ok: true })
    expect(checkRaidAllowed({ ...open, raidsTotal: 15 })).toEqual({ ok: false, reason: 'daily-quota' })
  })

  test('le bouclier est annoncé avant les quotas', () => {
    const all = { nowMs: T0, shieldUntilMs: T0 + MINUTE, raidsOnCastle: 9, raidsTotal: 99 }
    expect(checkRaidAllowed(all)).toMatchObject({ reason: 'shielded' })
    expect(checkRaidAllowed({ ...all, shieldUntilMs: null })).toEqual({ ok: false, reason: 'castle-quota' })
  })

  test('refuse des compteurs invalides', () => {
    expect(() => checkRaidAllowed({ ...open, raidsTotal: -1 })).toThrow(RangeError)
  })
})

describe('republishWaitMs', () => {
  test('10 minutes entre deux publications', () => {
    expect(republishWaitMs(T0, T0)).toBe(10 * MINUTE)
    expect(republishWaitMs(T0, T0 + 4 * MINUTE)).toBe(6 * MINUTE)
    expect(republishWaitMs(T0, T0 + 10 * MINUTE)).toBe(0)
    expect(republishWaitMs(T0, T0 + HOUR)).toBe(0)
  })
})

describe('plafond du trésor selon le niveau', () => {
  test('le revenu est 10 % du plafond par heure : 100, 300, 600, 1 000, 1 500', () => {
    for (const [cap, perHour] of [[1000, 100], [3000, 300], [6000, 600], [10000, 1000], [15000, 1500]] as const) {
      expect(regenerateTreasure(0, T0, T0 + HOUR, cap).amount, `plafond ${cap}`).toBe(perHour)
    }
  })

  test('sans plafond donné : celui du niveau 1, comme avant', () => {
    expect(regenerateTreasure(500, T0, T0 + HOUR)).toEqual(regenerateTreasure(500, T0, T0 + HOUR, TREASURE_CAP))
    expect(lootOf(1000)).toBe(lootOf(1000, TREASURE_CAP))
  })

  test('le trésor se remplit jusqu’à son plafond, pas au-delà', () => {
    expect(regenerateTreasure(2900, T0, T0 + 10 * HOUR, 3000)).toEqual({ amount: 3000, atMs: T0 + 10 * HOUR })
    expect(regenerateTreasure(3000, T0, T0 + 5 * HOUR, 3000)).toEqual({ amount: 3000, atMs: T0 + 5 * HOUR })
    expect(regenerateTreasure(1000, T0, T0 + 2 * HOUR, 3000).amount).toBe(1600)
  })

  test('butin plafonné à 20 % du plafond du château pillé', () => {
    expect(lootOf(3000, 3000)).toBe(600)
    expect(lootOf(15000, 15000)).toBe(3000)
    expect(lootOf(1000, 15000)).toBe(200) // 20 % du trésor
    expect(lootOf(20000, 3000)).toBe(600)
    expect(lootOf(0, 3000)).toBe(0)
    expect(() => lootOf(10, -1)).toThrow(RangeError)
  })

  test('settleRaid utilise le plafond du château pillé', () => {
    const base = { treasure: 6000, attackerTrophies: 100, defenderTrophies: 100, won: true }
    expect(settleRaid(base).loot).toBe(200) // sans plafond : niveau 1
    expect(settleRaid({ ...base, treasureCap: 6000 }).loot).toBe(1200)
    expect(settleRaid({ ...base, treasureCap: 6000 }).treasure).toBe(4800)
    expect(settleRaid({ ...base, treasureCap: 6000, won: false }).loot).toBe(0)
  })
})

describe('matériaux', () => {
  test('revenu de 2 par heure et par niveau, plafond de 50 par niveau', () => {
    expect(regenerateMaterials(0, T0, T0 + HOUR, 1).amount).toBe(2)
    expect(regenerateMaterials(0, T0, T0 + HOUR, 5).amount).toBe(10)
    expect(regenerateMaterials(0, T0, T0 + 3 * HOUR, 3).amount).toBe(18)
    expect(materialsCapOf(1)).toBe(50)
    expect(materialsCapOf(10)).toBe(500)
  })

  test('jamais au-delà du plafond, et un stock au-dessus du plafond (butin) n’est pas rogné', () => {
    expect(regenerateMaterials(40, T0, T0 + 100 * HOUR, 1)).toEqual({ amount: 50, atMs: T0 + 100 * HOUR })
    expect(regenerateMaterials(80, T0, T0 + 100 * HOUR, 1)).toEqual({ amount: 80, atMs: T0 + 100 * HOUR })
  })

  test('la fraction d’heure reste en cours : lire souvent ou rarement donne le même total', () => {
    let state = { amount: 0, atMs: T0 }
    for (let now = T0 + 7 * MINUTE; now <= T0 + 5 * HOUR; now += 7 * MINUTE) state = regenerateMaterials(state.amount, state.atMs, now, 2)
    expect(state.amount).toBe(regenerateMaterials(0, T0, T0 + Math.floor((5 * HOUR) / (7 * MINUTE)) * 7 * MINUTE, 2).amount)
  })

  test('temps qui recule ou niveau sans revenu : rien ne change', () => {
    expect(regenerateMaterials(10, T0, T0 - HOUR, 3)).toEqual({ amount: 10, atMs: T0 })
    expect(regenerateMaterials(10, T0, T0 + HOUR, 0)).toEqual({ amount: 10, atMs: T0 + HOUR })
    expect(() => regenerateMaterials(-1, T0, T0, 1)).toThrow(RangeError)
  })

  test('butin d’un raid gagné : 5 plus le niveau du château pillé', () => {
    expect(materialsLoot(1)).toBe(6)
    expect(materialsLoot(10)).toBe(15)
    expect(() => materialsLoot(-1)).toThrow(RangeError)
  })
})
