import { afterEach, describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { DEFAULT_BUILD, pointsOfLevel, spentPoints } from '@pylfaur/sim'
import HeroScreen from '../../client/src/screens/HeroScreen.vue'
import TalentScreen from '../../client/src/screens/TalentScreen.vue'
import ConfirmDialog from '../../client/src/components/ConfirmDialog.vue'
import { HERO_PROGRESS } from './profile-fixture.ts'

const escape = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Échap ferme les fenêtres', () => {
  test('le choix de compétence de l’écran héros', async () => {
    const wrapper = mount(HeroScreen, { props: { hero: 'sword', progress: HERO_PROGRESS }, attachTo: document.body })
    await wrapper.get('.hero-thumbnail[data-hero="archer"]').trigger('click')
    await wrapper.get('[data-hero="archer"][data-slot="1"].hero-slot').trigger('click')
    expect(wrapper.find('[data-test="picker"]').exists()).toBe(true)
    escape()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="picker"]').exists()).toBe(false)
    wrapper.unmount()
  })

  test('la confirmation de remise à zéro de l’arbre', async () => {
    const build = { ...DEFAULT_BUILD, talents: ['roll.cd', 'roll.p1'] }
    const state = { ...HERO_PROGRESS.archer, level: 8, build, points: { total: pointsOfLevel(8), spent: spentPoints('archer', build) }, respecCost: 100 }
    const wrapper = mount(TalentScreen, { props: { hero: 'archer', state, gold: 500 }, attachTo: document.body })
    await wrapper.get('[data-action="reset"]').trigger('click')
    expect(wrapper.find('[data-test="confirm"]').exists()).toBe(true)
    escape()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="confirm"]').exists()).toBe(false)
    wrapper.unmount()
  })

  test('la fenêtre de confirmation : Échap annule, le choix sûr a le focus', async () => {
    const wrapper = mount(ConfirmDialog, { props: { title: 'Quitter ?', confirmLabel: 'Quitter', cancelLabel: 'Reprendre' }, attachTo: document.body })
    expect(document.activeElement).toBe(wrapper.get('[data-action="cancel"]').element)
    escape()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    await wrapper.get('[data-action="confirm"]').trigger('click')
    expect(wrapper.emitted('confirm')).toHaveLength(1)
    wrapper.unmount()
  })

  test('un clic à côté de la fenêtre l’annule', async () => {
    const wrapper = mount(ConfirmDialog, { props: { title: 'Quitter ?', confirmLabel: 'Quitter', cancelLabel: 'Reprendre' } })
    await wrapper.get('[data-test="confirm"]').trigger('click')
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })
})
