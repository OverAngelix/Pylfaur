import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { expect, test, vi } from 'vitest'
import AchievementNotice from '../../client/src/components/AchievementNotice.vue'

test('annonce les succès l’un après l’autre et mémorise les annonces coupées', async () => {
  vi.useFakeTimers()
  const key = 'pylfaur:annonces-succes:alice'
  const book = { 'castle-2': { value: 2, claimed: false }, 'castle-4': { value: 4, claimed: false } }
  const wrapper = mount(AchievementNotice, { props: { book, username: 'alice', enabled: true, ready: true } })
  try {
    expect(wrapper.text()).toBe('Fortin')
    expect(wrapper.get('.achievement-emblem.lit img').attributes('src')).toBe('/achievements/barricade.webp')
    vi.advanceTimersByTime(2600)
    await nextTick()
    expect(wrapper.text()).toBe('Bastion')
    expect(wrapper.get('.achievement-emblem.lit img').attributes('src')).toBe('/achievements/wall.webp')
    await wrapper.setProps({ enabled: false, book: { ...book, 'castle-7': { value: 7, claimed: false } } })
    expect(wrapper.text()).toBe('')
    expect(JSON.parse(localStorage.getItem(key)!)).toContain('castle-7')
  } finally { wrapper.unmount(); localStorage.removeItem(key); vi.useRealTimers() }
})
