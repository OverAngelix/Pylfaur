import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import RaidHeroScreen from '../../client/src/screens/RaidHeroScreen.vue'
import { HERO_PROGRESS } from './profile-fixture.ts'

describe('Choix du héros avant le raid', () => {
  test('présélectionne le favori et envoie uniquement le choix confirmé', async () => {
    const props = { defaultHero: 'archer' as const, progress: HERO_PROGRESS, owner: 'Aline' }
    const wrapper = mount(RaidHeroScreen, { props })
    expect(wrapper.text()).toContain('Château de Aline')
    expect(wrapper.findAll('.hero-portrait')).toHaveLength(3)
    expect(wrapper.get('[data-hero="archer"] button').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-action="launch"]').text()).toContain('Archer')

    await wrapper.get('[data-hero="mage"] button').trigger('click')
    expect(wrapper.emitted('launch')).toBeUndefined()
    expect(wrapper.get('[data-hero="archer"]').text()).toContain('Par défaut')
    await wrapper.get('[data-action="launch"]').trigger('click')
    expect(wrapper.emitted('launch')).toEqual([['mage']])

    const next = mount(RaidHeroScreen, { props })
    expect(next.get('[data-hero="archer"] button').attributes('aria-pressed')).toBe('true')
  })
})
