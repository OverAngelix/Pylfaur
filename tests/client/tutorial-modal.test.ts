import { afterEach, describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import TutorialModal from '../../client/src/components/TutorialModal.vue'

let wrapper: VueWrapper
const open = () => (wrapper = mount(TutorialModal))
afterEach(() => wrapper.unmount())

const title = () => wrapper.get('.tutorial-title').text()
const next = () => wrapper.get('[data-action="next"]').trigger('click')
const swipe = async (from: [number, number], to: [number, number]) => {
  const page = wrapper.get('.tutorial-page')
  await page.trigger('pointerdown', { clientX: from[0], clientY: from[1] })
  await page.trigger('pointerup', { clientX: to[0], clientY: to[1] })
}

describe('TutorialModal', () => {
  test('cinq pages dans l’ordre, puis « C’est parti ! » qui ferme', async () => {
    open()
    const titles = [title()]
    for (let i = 0; i < 4; i++) {
      await next()
      titles.push(title())
    }
    expect(titles).toEqual(['Bienvenue à Pylfaur', 'Les trois héros', 'Forces et faiblesses', 'Construis ton château', 'Publie et améliore'])
    expect(wrapper.find('[data-action="next"]').exists()).toBe(false)
    expect(wrapper.find('[data-action="skip"]').exists()).toBe(false)
    await wrapper.get('[data-action="done"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  test('« Passer » et Échap ferment ; « Précédent » est inactif au début', async () => {
    open()
    expect(wrapper.get('[data-action="previous"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-action="skip"]').trigger('click')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  test('flèches, points et glissement du doigt changent de page', async () => {
    open()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    await wrapper.vm.$nextTick()
    expect(title()).toBe('Les trois héros')
    await swipe([300, 200], [100, 210])
    expect(title()).toBe('Forces et faiblesses')
    await swipe([100, 200], [300, 190])
    expect(title()).toBe('Les trois héros')
    // Un geste vertical fait défiler le texte, sans changer de page.
    await swipe([200, 400], [130, 100])
    expect(title()).toBe('Les trois héros')
    await wrapper.findAll('.tutorial-dot')[4]!.trigger('click')
    expect(title()).toBe('Publie et améliore')
  })

  test('les héros sont présentés, sans rien à choisir', async () => {
    open()
    await next()
    expect(wrapper.findAll('.tutorial-heroes li')).toHaveLength(3)
    expect(wrapper.find('.tutorial-page button').exists()).toBe(false)
    expect(wrapper.get('.tutorial-page').text()).toContain('Tourbillon')
  })

  test('forces et faiblesses lues dans les règles : le Chef n’y figure pas', async () => {
    open()
    await next()
    await next()
    const row = (hero: string) => wrapper.get(`.tutorial-matchups [data-hero="${hero}"]`).text()
    expect(row('sword')).toContain('Fort contre : Mage blanc, Mage noir')
    expect(row('sword')).toContain('Faible contre : Archer')
    expect(row('archer')).toContain('Fort contre : Soldat, Bouclier')
    expect(row('mage')).toContain('Faible contre : Soldat, Bouclier')
    const text = wrapper.get('.tutorial-page').text()
    expect(text).not.toContain('Chef')
    expect(text).toContain('+25\u00a0%')
    expect(text).toContain('−20\u00a0%')
  })

  test('le château : chiffres du premier et du dernier niveau', async () => {
    open()
    await wrapper.findAll('.tutorial-dot')[3]!.trigger('click')
    const text = wrapper.get('.tutorial-page').text()
    expect(text).toContain('6 au début, jusqu’à 16')
    expect(text).toContain('250 au début')
  })
})

describe('TutorialModal : thème et portraits', () => {
  test('la fenêtre prend le thème citadelle (sinon ses couleurs restent celles du parchemin)', () => {
    open()
    expect(wrapper.get('.tutorial').classes()).toContain('themed')
  })

  test('la page des héros montre leurs portraits', async () => {
    open()
    await next()
    const images = wrapper.findAll('.tutorial-heroes li img')
    expect(images.map((i) => i.attributes('src'))).toEqual(['/portraits/sword.webp', '/portraits/archer.webp', '/portraits/mage.webp'])
    for (const image of images) expect(image.attributes('alt')).toBe('')
  })
})
