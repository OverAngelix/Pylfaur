import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ACHIEVEMENTS } from '@pylfaur/sim'
import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import AchievementScreen from '../../client/src/screens/AchievementScreen.vue'

test('chaque succès affiche son icône WebP de la série Acier', () => {
  const wrapper = mount(AchievementScreen, { props: { busy: false } })
  const images = wrapper.findAll('.achievement-emblem img')
  expect(images).toHaveLength(ACHIEVEMENTS.length)
  ACHIEVEMENTS.forEach(({ icon }, index) => {
    const url = `/achievements/${icon}.webp`
    expect(images[index]!.attributes('src')).toBe(url)
    const bytes = readFileSync(join(__dirname, '../../client/public', url))
    expect(bytes.toString('ascii', 8, 12)).toBe('WEBP')
  })
})

test('les angles dorés signalent uniquement les récompenses à récupérer', async () => {
  const book = { 'castle-2': { value: 2, claimed: false }, 'castle-4': { value: 3, claimed: false } }
  const wrapper = mount(AchievementScreen, { props: { busy: false, book } })
  expect(wrapper.findAll('.achievement-emblem.lit')).toHaveLength(1)
  expect(wrapper.get('.lit img').attributes('src')).toBe('/achievements/barricade.webp')
  await wrapper.setProps({ book: { ...book, 'castle-2': { value: 2, claimed: true } } })
  expect(wrapper.find('.achievement-emblem.lit').exists()).toBe(false)
})
