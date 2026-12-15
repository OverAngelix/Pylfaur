// Page des effets : chaque démonstration est un raid scripté qui provoque bien ce qu'elle annonce.
import { describe, expect, test } from 'vitest'
import { TICK_RATE } from '@pylfaur/sim'
import { DemoRun, EFFECT_DEMOS, findDemo } from '../../client/src/models/effect-demos.ts'

describe('démonstrations des effets', () => {
  test('un identifiant par effet, rangés par famille', () => {
    expect(new Set(EFFECT_DEMOS.map((d) => d.id)).size).toBe(EFFECT_DEMOS.length)
    expect(new Set(EFFECT_DEMOS.map((d) => d.group)).size).toBe(6)
    expect(findDemo('blink')!.hero).toBe('mage')
  })

  test.each(EFFECT_DEMOS.map((demo) => [demo.id, demo] as const))('%s provoque son événement avant la fin', (_, demo) => {
    const run = new DemoRun(demo)
    const seen = new Set<string>()
    while (!run.done) for (const event of run.tick()) seen.add(event.kind)
    expect([...seen]).toContain(demo.shows)
    expect(demo.seconds * TICK_RATE).toBeLessThanOrEqual(5 * TICK_RATE)
  })
})
