import { describe, expect, test } from 'vitest'
import { HERO_IDS, HEROES, RAID_MAX_TICKS, SCENARIOS, benchmark, playBot, playStyled, runRaid, winRate } from '@castle-raid/sim'

const scenario = (id: string) => SCENARIOS.find((s) => s.id === id)!.room

describe('scénarios de référence', () => {
  test('des identifiants distincts, chacun avec un départ, un trésor et un coût réaliste (au plus 125 points, le budget du niveau 6)', () => {
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length)
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(10)
    for (const s of SCENARIOS) {
      expect(s.label.length, s.id).toBeGreaterThan(5)
      expect(s.cost, s.id).toBeGreaterThan(0)
      expect(s.cost, s.id).toBeLessThanOrEqual(125)
      expect(s.room.start, s.id).not.toEqual(s.room.treasure)
    }
  })

  test('ils couvrent chaque type de gardien et chaque type de piège', () => {
    const guardians = new Set(SCENARIOS.flatMap((s) => s.room.guardians.map((g) => g.kind)))
    const traps = new Set(SCENARIOS.flatMap((s) => s.room.traps.map((t) => t.kind)))
    expect([...guardians].sort()).toEqual(['bowman', 'chief', 'darkmage', 'priest', 'shield', 'soldier'])
    expect([...traps].sort()).toEqual(['blade-h', 'blade-v', 'fire', 'gate', 'glue', 'mine', 'spikes'])
    expect(SCENARIOS.some((s) => s.room.barricades.length > 0)).toBe(true)
  })
})

describe('robots par classe', () => {
  test.each(HERO_IDS)('%s : déterministe, et son replay rejoué par le serveur redonne exactement son résultat', (hero) => {
    for (const id of ['soldiers', 'bowmen', 'cycle-traps', 'barricades']) {
      for (const style of ['fight', 'rush'] as const) {
        const a = playStyled(scenario(id), 3, hero, style)
        expect(playStyled(scenario(id), 3, hero, style), `${id} ${style}`).toEqual(a)
        expect(runRaid(scenario(id), a.replay), `${id} ${style}`).toEqual(a.result)
        expect(a.replay).toMatchObject({ version: 2, hero, seed: 3 })
        expect(a.result.ticks).toBeLessThanOrEqual(RAID_MAX_TICKS)
      }
    }
  })

  test.each(HERO_IDS)('%s : gagne sans gardien (pièges, mines et toiles) avec les deux styles', (hero) => {
    for (const id of ['cycle-traps', 'mines-glue']) {
      for (const style of ['fight', 'rush'] as const) expect(playStyled(scenario(id), 1, hero, style).result.status, `${id} ${style}`).toBe('won')
    }
  })

  test('le robot « combat » utilise les compétences de sa classe, le robot « rush » aucune', () => {
    const used = (hero: (typeof HERO_IDS)[number], style: 'fight' | 'rush') =>
      new Set(['support', 'darkmages', 'fortress'].flatMap((id) => playStyled(scenario(id), 1, hero, style).replay.inputs.map((i) => i.skill ?? 0).filter((s) => s > 0)))
    for (const hero of HERO_IDS) {
      expect(used(hero, 'fight').size, hero).toBeGreaterThan(0)
      expect(used(hero, 'rush').size, hero).toBe(0)
    }
  })

  test('le robot « rush » ne frappe que les barricades : aucun gardien n’est touché sur un château sans barricade', () => {
    const { replay } = playStyled(scenario('soldiers'), 1, 'sword', 'rush')
    expect(replay.inputs.some((i) => i.attack)).toBe(false)
  })

  test('le robot « combat » recule pour tirer (archer et mage), l’épéiste jamais', () => {
    const retreats = (hero: (typeof HERO_IDS)[number]) => playStyled(scenario('soldiers'), 1, hero, 'fight').replay.inputs.some((i) => i.mx < 0)
    expect(retreats('archer')).toBe(true)
    expect(retreats('mage')).toBe(true)
    expect(retreats('sword')).toBe(false)
  })

  test('playBot, qui fabrique les preuves des châteaux, reste déterministe et gagne ces scénarios', () => {
    const room = scenario('mines-glue')
    expect(playBot(room, 5)).toEqual(playBot(room, 5))
    expect(playBot(room, 5).result.status).toBe('won')
  })
})

describe('banc d’essai', () => {
  const seeds = [1, 2, 3]
  const report = benchmark(SCENARIOS, seeds, 'fight')

  test('un compte pour chaque héros et chaque scénario, rien d’oublié', () => {
    for (const hero of HERO_IDS) {
      expect(Object.keys(report[hero]).sort()).toEqual(SCENARIOS.map((s) => s.id).sort())
      for (const tally of Object.values(report[hero])) {
        expect(tally.runs).toBe(seeds.length)
        expect(tally.wins).toBeGreaterThanOrEqual(0)
        expect(tally.wins).toBeLessThanOrEqual(tally.runs)
        if (tally.wins > 0) expect(tally.hp).toBeGreaterThan(0)
      }
    }
  })

  test('taux de victoire : entre 0 et 1, sur tout ou sur une sélection', () => {
    for (const hero of HERO_IDS) {
      const all = winRate(report, hero)
      expect(all).toBeGreaterThanOrEqual(0)
      expect(all).toBeLessThanOrEqual(1)
      expect(winRate(report, hero, ['barricades'])).toBe(1)
      expect(winRate(report, hero, [])).toBe(0)
    }
  })

  test('le banc d’essai est déterministe', () => {
    expect(benchmark(SCENARIOS.slice(0, 3), seeds, 'rush')).toEqual(benchmark(SCENARIOS.slice(0, 3), seeds, 'rush'))
  })

  test('les héros ont bien des valeurs distinctes (garde-fou : pas d’héros copié)', () => {
    expect(new Set(HERO_IDS.map((h) => HEROES[h].maxHp)).size).toBe(3)
  })
})
