import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import VolumeButton from '../../client/src/components/VolumeButton.vue'
import { getSettings } from '../../client/src/settings.ts'

describe('VolumeButton', () => {
  test('ouvre et referme les deux curseurs', async () => {
    const wrapper = mount(VolumeButton)
    expect(wrapper.find('.volume-panel').exists()).toBe(false)
    await wrapper.get('[data-action="volume"]').trigger('click')
    expect(wrapper.findAll('.volume')).toHaveLength(2)
    await wrapper.get('[data-action="volume"]').trigger('click')
    expect(wrapper.find('.volume-panel').exists()).toBe(false)
  })

  test('les curseurs règlent le jeu, et l’icône dit quand tout est coupé', async () => {
    const wrapper = mount(VolumeButton)
    await wrapper.get('[data-action="volume"]').trigger('click')
    await wrapper.get('[data-volume="musicVolume"] input').setValue('0')
    await wrapper.get('[data-volume="sfxVolume"] input').setValue('0')
    expect(getSettings().get()).toMatchObject({ musicVolume: 0, sfxVolume: 0 })
    expect(wrapper.get('[data-action="volume"] svg').attributes('data-icon')).toBe('mute')
    getSettings().set({ musicVolume: 80, sfxVolume: 80 })
  })
})
