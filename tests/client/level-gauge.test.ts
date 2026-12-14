import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import LevelGauge from '../../client/src/components/LevelGauge.vue'

const states = (level: number, max = 10) => mount(LevelGauge, { props: { level, max } }).findAll('.level-cell').map((c) => c.attributes('data-state'))

describe('LevelGauge', () => {
  test('un cran par niveau', () => {
    expect(states(1)).toHaveLength(10)
    expect(states(1, 4)).toHaveLength(4)
  })

  test('niveaux atteints, prochain, puis verrouillés', () => {
    expect(states(1)).toEqual(['done', 'next', ...Array<string>(8).fill('locked')])
    expect(states(10)).toEqual(Array<string>(10).fill('done'))
  })

  test('une seule case marque le niveau actuel', () => {
    const wrapper = mount(LevelGauge, { props: { level: 6, max: 10 } })
    const current = wrapper.findAll('.level-cell').flatMap((c, i) => (c.attributes('data-current') === 'true' ? [i + 1] : []))
    expect(current).toEqual([6])
  })

  test('annoncée comme une image avec son niveau pour les lecteurs d’écran', () => {
    const gauge = mount(LevelGauge, { props: { level: 7, max: 10 } }).get('.level-gauge')
    expect(gauge.attributes('role')).toBe('img')
    expect(gauge.attributes('aria-label')).toBe('Niveau 7 sur 10')
  })
})
