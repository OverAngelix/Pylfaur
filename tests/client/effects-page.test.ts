// La page des effets : un bouton par démonstration, la scène prévient du choix.
import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { EFFECT_DEMOS } from '../../client/src/models/effect-demos.ts'
import EffectsApp from '../../client/src/models/EffectsApp.vue'

const stage = { played: [] as string[], disposed: 0 }
vi.mock('../../client/src/models/effects-stage.ts', () => ({
  EffectsStage: class {
    play(demo: { id: string }) {
      stage.played.push(demo.id)
      return Promise.resolve()
    }
    dispose() {
      stage.disposed++
    }
  },
}))

describe('page des effets', () => {
  test('tous les effets ont leur bouton ; le choisir le rejoue ; quitter libère la scène', async () => {
    const wrapper = mount(EffectsApp)
    expect(wrapper.findAll('[data-effect]')).toHaveLength(EFFECT_DEMOS.length)
    expect(stage.played).toEqual([EFFECT_DEMOS[0]!.id])
    await wrapper.get('[data-effect="blink"]').trigger('click')
    await wrapper.get('[data-effect="blink"]').trigger('click')
    expect(stage.played.slice(1)).toEqual(['blink', 'blink'])
    expect(wrapper.get('h1').text()).toContain('Éclair')
    expect(wrapper.get('[data-effect="blink"]').attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
    expect(stage.disposed).toBe(1)
  })
})
