import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { HERO_IDS, HEROES } from '@pylfaur/sim'
import HeroScreen from '../../client/src/screens/HeroScreen.vue'
import { HERO_INFO } from '../../client/src/hero-info.ts'

const show = (props: { hero: 'sword' | 'archer' | 'mage'; busy?: boolean; error?: string }) => mount(HeroScreen, { props })

describe('HeroScreen', () => {
  test('une carte par classe avec nom, rôle, points de vie, vitesse et compétences', () => {
    const wrapper = show({ hero: 'sword' })
    const cards = wrapper.findAll('.hero-card')
    expect(cards).toHaveLength(3)
    for (const id of HERO_IDS) {
      const card = wrapper.get(`[data-hero="${id}"].hero-card`)
      expect(card.text()).toContain(HERO_INFO[id].name)
      expect(card.text()).toContain(HERO_INFO[id].role)
      expect(card.text()).toContain(`${HEROES[id].maxHp} PV`)
      for (const skill of HERO_INFO[id].skills) expect(card.text()).toContain(skill.name)
    }
  })

  test('chaque compétence est précédée de son icône, la même que dans le raid', () => {
    const wrapper = show({ hero: 'sword' })
    for (const id of HERO_IDS) {
      const lines = wrapper.get(`[data-hero="${id}"].hero-card`).findAll('.hero-skill')
      expect(lines).toHaveLength(3)
      lines.forEach((line, i) => {
        expect(line.find('.hero-skill-icon svg').attributes('data-icon')).toBe(HERO_INFO[id].skills[i]!.icon)
        expect(line.text()).toContain(HERO_INFO[id].skills[i]!.name)
      })
    }
  })

  test('les temps de recharge sont affichés en secondes', () => {
    const text = show({ hero: 'archer' }).get('[data-hero="archer"].hero-card').text()
    expect(text).toContain('Roulade')
    expect(text).toContain('(6 s)')
    expect(text).toContain('(14 s)')
  })

  test('le héros choisi est marqué, pas les autres', () => {
    const wrapper = show({ hero: 'mage' })
    expect(wrapper.get('[data-hero="mage"].hero-card').attributes('data-chosen')).toBe('true')
    expect(wrapper.get('[data-hero="mage"].hero-card').text()).toContain('choisi')
    expect(wrapper.get('[data-hero="sword"].hero-card').attributes('data-chosen')).toBe('false')
    expect(wrapper.findAll('.hero-chosen-mark')).toHaveLength(1)
  })

  test('cliquer sur une carte envoie le héros', async () => {
    const wrapper = show({ hero: 'sword' })
    await wrapper.get('[data-hero="archer"].hero-card').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['archer']])
  })

  test('occupé : les cartes sont grisées et n’envoient rien', async () => {
    const wrapper = show({ hero: 'sword', busy: true })
    expect(wrapper.get('.hero-card').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-hero="mage"].hero-card').trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  test('affiche l’erreur et le retour au menu', async () => {
    const wrapper = show({ hero: 'sword', error: 'Serveur injoignable' })
    expect(wrapper.get('.list-error').text()).toBe('Serveur injoignable')
    await wrapper.get('[data-action="back"]').trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })

  test('rappelle le triangle des classes', () => {
    const wrapper = show({ hero: 'sword' })
    expect(wrapper.get('[data-hero="archer"].hero-card').text()).toContain('Fort contre : Épéiste')
    expect(wrapper.get('[data-hero="sword"].hero-card').text()).toContain('Fort contre : Mage')
    expect(wrapper.get('[data-hero="mage"].hero-card').text()).toContain('Fort contre : Archer')
  })
})

describe('HeroScreen : portraits', () => {
  test('chaque carte montre le portrait de son héros, décoratif et chargé à la demande', () => {
    const wrapper = show({ hero: 'sword' })
    for (const id of HERO_IDS) {
      const img = wrapper.get(`[data-hero="${id}"].hero-card .hero-portrait`)
      expect(img.attributes('src')).toBe(`/portraits/${id}.webp`)
      expect(img.attributes('alt')).toBe('')
      expect(img.attributes('loading')).toBe('lazy')
      expect(wrapper.get(`[data-hero="${id}"].hero-card .hero-figure`).attributes('aria-hidden')).toBe('true')
    }
  })

  test('le nom reste lisible par un lecteur d’écran malgré l’image décorative', () => {
    const card = show({ hero: 'mage' }).get('[data-hero="mage"].hero-card')
    expect(card.get('.hero-name').text()).toBe('Mage')
    expect(card.get('.hero-role').text()).toBe('Polyvalent, dégâts de zone')
  })
})
