import { describe, expect, test } from 'vitest'
import { ARCHETYPES, BUILD_LEVELS, DEFAULT_BUILD, HARD_SCENARIOS, SCENARIOS, benchmark, planBuild, validateBuild, winRate } from '@pylfaur/sim'
import { playStyled } from '../../packages/sim/src/bots.ts'

// Bornes d'équilibrage de l'archer (étape 4f). Les robots sont déterministes : un scénario bascule d'un bloc, d'où des bornes larges.
const SEEDS = [1, 2, 3, 4]
const archetypes = ARCHETYPES.filter((a) => a.hero === 'archer')
const rate = (scenarios: typeof SCENARIOS, build = DEFAULT_BUILD, style: 'fight' | 'rush' = 'fight') =>
  winRate(benchmark(scenarios, SEEDS, style, ['archer'], { archer: build }), 'archer')

describe('archer : les builds types sont valides', () => {
  for (const a of archetypes) {
    for (const level of BUILD_LEVELS) {
      test(`${a.id} au niveau ${level}`, () => {
        const build = planBuild('archer', level, a.goals)
        expect(validateBuild('archer', build, level).ok).toBe(true)
      })
    }
  }

  test('Chasseur et Piégeur équipent leurs compétences à débloquer, Mobile garde celles de base', () => {
    const slots = (id: string) => planBuild('archer', 50, archetypes.find((a) => a.id === id)!.goals).slots
    expect(slots('archer-hunter').filter((s) => s > 0).length).toBe(3)
    expect(slots('archer-trapper').filter((s) => s > 0).length).toBe(3)
    expect(slots('archer-mobile')).toEqual([0, 0, 0])
  })
})

describe('archer : progression par niveau', () => {
  test('le robot rejoue un build à l’identique', () => {
    const build = planBuild('archer', 25, archetypes[0]!.goals)
    const a = playStyled(SCENARIOS[0]!.room, 7, 'archer', 'fight', build)
    const b = playStyled(SCENARIOS[0]!.room, 7, 'archer', 'fight', build)
    expect(a.result).toEqual(b.result)
    expect(a.replay.build).toEqual(build)
  })

  test('les châteaux durs sont hors de portée du héros de base et des petits niveaux', () => {
    expect(rate(HARD_SCENARIOS)).toBe(0)
    for (const a of archetypes) expect(rate(HARD_SCENARIOS, planBuild('archer', 10, a.goals)), `${a.id} niveau 10`).toBe(0)
  })

  test('au niveau 50, chaque build bat une part des châteaux durs, et pas moins qu’au niveau 25', () => {
    for (const a of archetypes) {
      const mid = rate(HARD_SCENARIOS, planBuild('archer', 25, a.goals))
      const top = rate(HARD_SCENARIOS, planBuild('archer', 50, a.goals))
      expect(top, a.id).toBeGreaterThanOrEqual(0.15)
      expect(top, a.id).toBeGreaterThanOrEqual(mid)
    }
  })

  test('un build monté bat plus de châteaux ordinaires que le héros de base', () => {
    const base = rate(SCENARIOS)
    for (const a of archetypes) expect(rate(SCENARIOS, planBuild('archer', 50, a.goals)), a.id).toBeGreaterThan(base)
  })
})

describe('archer : foncer ne bat pas un château gardé', () => {
  test('même avec un build de niveau 50, le robot qui ignore les gardiens reste bas', () => {
    for (const a of archetypes) expect(rate(SCENARIOS, planBuild('archer', 50, a.goals), 'rush'), a.id).toBeLessThanOrEqual(0.35)
  })
})
