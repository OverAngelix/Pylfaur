import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { HERO_IDS, HEROES } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import type { HeroState } from '../../client/src/profile-api.ts'
import HeroScreen from '../../client/src/screens/HeroScreen.vue'
import { HERO_PROGRESS } from './profile-fixture.ts'
import { HERO_INFO } from '../../client/src/hero-info.ts'

const show = (props: { hero: 'sword' | 'archer' | 'mage'; busy?: boolean; error?: string; progress?: typeof HERO_PROGRESS }) =>
  mount(HeroScreen, { props: { progress: HERO_PROGRESS, ...props } })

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

describe('HeroScreen : expérience', () => {
  const progress: Record<HeroId, HeroState> = {
    sword: { ...HERO_PROGRESS.sword, xp: 80, level: 2, cap: 5, xpInLevel: 28, xpForNext: 64, blocked: false },
    archer: { ...HERO_PROGRESS.archer, xp: 500, level: 5, cap: 5, xpInLevel: 100, xpForNext: 100, blocked: true },
    mage: { ...HERO_PROGRESS.mage, xp: 20000, level: 50, cap: 50, xpInLevel: 0, xpForNext: 0, blocked: false },
  }
  const card = (id: 'sword' | 'archer' | 'mage') => show({ hero: 'sword', progress }).get(`[data-hero="${id}"].hero-card`)

  test('chaque héros a sa barre : niveau, avancée dans le niveau, expérience restante', () => {
    expect(card('sword').get('[data-test="level"]').text()).toBe('Niveau 2')
    expect(card('sword').get('[data-test="xp-text"]').text()).toBe('28 / 64 XP')
    const bar = card('sword').get('[role="progressbar"]')
    expect([bar.attributes('aria-valuenow'), bar.attributes('aria-valuemax')]).toEqual(['28', '64'])
    expect(card('sword').get('.hero-xp-bar i').attributes('style')).toContain('width: 44%')
  })

  test('un compte neuf : niveau 1, barre vide', () => {
    const wrapper = show({ hero: 'sword' })
    for (const id of HERO_IDS) {
      const c = wrapper.get(`[data-hero="${id}"].hero-card`)
      expect(c.get('[data-test="level"]').text()).toBe('Niveau 1')
      expect(c.get('.hero-xp-bar i').attributes('style')).toContain('width: 0%')
    }
  })

  test('retenu par le château : barre pleine, et le dit avec le niveau du plafond', () => {
    expect(card('archer').get('.hero-xp-bar i').attributes('style')).toContain('width: 100%')
    expect(card('archer').get('[data-test="held"]').text()).toContain('Niveau maximal du château (5)')
    expect(card('archer').get('[data-test="xp"]').attributes('data-blocked')).toBe('true')
    expect(card('sword').find('[data-test="held"]').exists()).toBe(false)
  })

  test('niveau 50 : « Niveau maximum », pas de message de plafond', () => {
    expect(card('mage').get('[data-test="xp-text"]').text()).toBe('Niveau maximum')
    expect(card('mage').find('[data-test="held"]').exists()).toBe(false)
  })

  test('au plafond sans expérience en trop : le message est là aussi', () => {
    const atCap = { ...progress, sword: { ...progress.sword, xp: 290, level: 5, cap: 5, xpInLevel: 10, xpForNext: 100, blocked: false } }
    const wrapper = show({ hero: 'sword', progress: atCap })
    expect(wrapper.find('[data-hero="sword"].hero-card [data-test="held"]').exists()).toBe(true)
  })
})

describe('HeroScreen : arbre de talents', () => {
  test('chaque carte a son bouton, qui ouvre l’arbre de ce héros', async () => {
    const wrapper = show({ hero: 'sword' })
    expect(wrapper.findAll('[data-action="talents"]')).toHaveLength(3)
    await wrapper.get('[data-action="talents"][data-hero="mage"]').trigger('click')
    expect(wrapper.emitted('talents')).toEqual([['mage']])
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  test('une pastille compte les points à dépenser, au pluriel seulement s’il y en a plusieurs', () => {
    const progress: Record<HeroId, HeroState> = {
      sword: { ...HERO_PROGRESS.sword, points: { total: 4, spent: 0 } },
      archer: { ...HERO_PROGRESS.archer, points: { total: 5, spent: 4 } },
      mage: { ...HERO_PROGRESS.mage, points: { total: 6, spent: 6 } },
    }
    const wrapper = show({ hero: 'sword', progress })
    const badge = (id: HeroId) => wrapper.find(`[data-action="talents"][data-hero="${id}"] [data-test="free-points"]`)
    expect(badge('sword').text()).toBe('4 points à dépenser')
    expect(badge('archer').text()).toBe('1 point à dépenser')
    expect(badge('mage').exists()).toBe(false)
  })
})
