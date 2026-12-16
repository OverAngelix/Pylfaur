import { describe, expect, test } from 'vitest'
import { ARCHETYPES, DEFAULT_BUILD, HARD_SCENARIOS, SCENARIOS, benchmark, planBuild, validateBuild, winRate } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'

// Bornes d'équilibrage de l'épéiste et du mage. Les robots sont déterministes : un scénario bascule d'un bloc, d'où des bornes larges.
// Constat à garder en tête (voir 10-epeiste.md et 11-mage.md) : face à des gardiens immobiles, l'épéiste et le mage franchissent le palier des
// châteaux durs vers le niveau 25 de héros, l'archer vers le 50. Ce n'est pas réglé ici : l'équilibrage à la main est l'étape 7.
const SEEDS = [1, 2, 3, 4]
const rate = (hero: HeroId, scenarios: typeof SCENARIOS, build = DEFAULT_BUILD, style: 'fight' | 'rush' = 'fight') =>
  winRate(benchmark(scenarios, SEEDS, style, [hero], { [hero]: build }), hero)

describe.each(['sword', 'mage'] as const)('%s : builds types', (hero) => {
  const archetypes = ARCHETYPES.filter((a) => a.hero === hero)

  test('chaque build type est valide à son niveau et équipe les compétences qu’il vise', () => {
    expect(archetypes.length).toBe(3)
    for (const a of archetypes) {
      for (const level of [10, 25, 50]) expect(validateBuild(hero, planBuild(hero, level, a.goals), level).ok, `${a.id} niveau ${level}`).toBe(true)
    }
  })

  test('les châteaux durs sont hors de portée du héros de base', () => {
    expect(rate(hero, HARD_SCENARIOS)).toBe(0)
  })

  test('au niveau 10, un build ne bat pas plus d’un château dur sur trois', () => {
    for (const a of archetypes) expect(rate(hero, HARD_SCENARIOS, planBuild(hero, 10, a.goals)), a.id).toBeLessThanOrEqual(0.4)
  })

  test('foncer vers le trésor ne bat pas un château gardé, même avec un build de niveau 50', () => {
    for (const a of archetypes) expect(rate(hero, SCENARIOS, planBuild(hero, 50, a.goals), 'rush'), a.id).toBeLessThanOrEqual(0.35)
  })

  test('un build monté bat au moins autant de châteaux ordinaires que le héros de base', () => {
    const base = rate(hero, SCENARIOS)
    for (const a of archetypes) expect(rate(hero, SCENARIOS, planBuild(hero, 50, a.goals)), a.id).toBeGreaterThanOrEqual(base)
  })
})
