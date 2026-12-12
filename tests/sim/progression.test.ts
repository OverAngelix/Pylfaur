import { describe, expect, test } from 'vitest'
import { CASTLE_LEVELS, MAX_LEVEL, MAX_RAIDS_PER_WINDOW, RAID_MAX_SECONDS, RAID_MAX_TICKS, TICK_RATE, simulateProgression } from '@castle-raid/sim'

const run = (raidsPerDay: number, winRate = 0.7, treasureFill = 0.6) => simulateProgression({ raidsPerDay, winRate, treasureFill, maxDays: 730 })
const days = (reached: ReturnType<typeof run>, level: number): number => (reached.find((r) => r.level === level)?.hours ?? Infinity) / 24

describe('durée du raid', () => {
  test('150 secondes, soit 4 500 ticks : tout le reste (chrono, fin du raid, replays) en découle', () => {
    expect(RAID_MAX_SECONDS).toBe(150)
    expect(RAID_MAX_TICKS).toBe(150 * TICK_RATE)
    expect(RAID_MAX_TICKS).toBe(4500)
  })
})

describe('simulation de progression', () => {
  test('un résultat par niveau, croissant dans le temps, le niveau 1 à l’heure 0', () => {
    const reached = run(8)
    expect(reached.map((r) => r.level)).toEqual(Array.from({ length: MAX_LEVEL }, (_, i) => i + 1))
    expect(reached[0]).toEqual({ level: 1, hours: 0 })
    const hours = reached.map((r) => r.hours as number)
    for (let i = 1; i < hours.length; i++) expect(hours[i]!).toBeGreaterThanOrEqual(hours[i - 1]!)
  })

  test('déterministe', () => {
    expect(run(8)).toEqual(run(8))
  })

  test('plus on joue, plus on monte vite ; sans raid on ne monte jamais', () => {
    for (let level = 2; level <= MAX_LEVEL; level++) {
      expect(days(run(15), level)).toBeLessThanOrEqual(days(run(8), level))
      expect(days(run(8), level)).toBeLessThanOrEqual(days(run(3), level))
    }
    expect(run(0).slice(1).every((r) => r.hours === null)).toBe(true)
  })

  test('de meilleurs raids (victoires, trésors pleins) font monter plus vite', () => {
    expect(days(run(8, 0.9), 5)).toBeLessThan(days(run(8, 0.5), 5))
    expect(days(run(8, 0.7, 1), 5)).toBeLessThan(days(run(8, 0.7, 0.3), 5))
  })

  test('le délai maximal est respecté : un niveau hors de portée vaut null', () => {
    const short = simulateProgression({ raidsPerDay: 3, winRate: 0.7, treasureFill: 0.6, maxDays: 5 })
    expect(short.find((r) => r.level === 10)?.hours).toBeNull()
    expect(short.find((r) => r.level === 2)?.hours).not.toBeNull()
  })

  test('une amélioration coûte bien son prix : en y mettant juste ce qu’il faut, un niveau tombe à l’heure près', () => {
    // 15 raids par jour gagnés à 100 % sur trésors pleins : le niveau 2 (600 or, 20 matériaux) vient en moins d’une demi-journée.
    expect(days(run(MAX_RAIDS_PER_WINDOW, 1, 1), 2)).toBeLessThan(0.5)
  })
})

describe('rythme visé (rythme assidu, 15 raids par jour, 70 % de victoires)', () => {
  const assidu = run(MAX_RAIDS_PER_WINDOW)

  test('niveau 3 en 1 jour environ, niveau 5 en 3 jours environ', () => {
    expect(days(assidu, 3)).toBeLessThanOrEqual(1.5)
    expect(days(assidu, 5)).toBeGreaterThanOrEqual(2)
    expect(days(assidu, 5)).toBeLessThanOrEqual(4)
  })

  test('niveau 8 en deux semaines environ, niveau 10 en un mois environ', () => {
    expect(days(assidu, 8)).toBeGreaterThanOrEqual(10)
    expect(days(assidu, 8)).toBeLessThanOrEqual(18)
    expect(days(assidu, 10)).toBeGreaterThanOrEqual(25)
    expect(days(assidu, 10)).toBeLessThanOrEqual(35)
  })

  test('les prix croissent plus vite que le plafond de matériaux : un joueur ne reste pas bloqué par les matériaux', () => {
    // Le revenu passif plafonne à 50 par niveau : un prix en matériaux au-delà reste atteignable par le butin des raids, mais doit rester raisonnable.
    for (let level = 2; level <= MAX_LEVEL; level++) {
      const price = CASTLE_LEVELS[level - 1]!.upgrade!.materials
      expect(price, `niveau ${level}`).toBeLessThanOrEqual(50 * (level - 1) * 1.2 + 20)
    }
  })
})
