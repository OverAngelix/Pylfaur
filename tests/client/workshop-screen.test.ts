import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { CASTLE_LEVELS } from '@pylfaur/sim'
import type { Profile } from '../../client/src/profile-api.ts'
import WorkshopScreen from '../../client/src/screens/WorkshopScreen.vue'

const profile = (extra: Partial<Profile> = {}): Profile => ({
  username: 'Alice', hero: 'sword', gold: 20000, materials: 500, materialsCap: 250, trophies: 100, level: 5, newRaids: 0, tutorialSeen: true, castle: null, ...extra,
})
const show = (p: Profile, props: { busy?: boolean; error?: string; done?: string } = {}) => mount(WorkshopScreen, { props: { profile: p, ...props } })
const text = (wrapper: ReturnType<typeof show>, selector: string) => wrapper.get(selector).text().replace(/\s+/g, ' ')

describe('WorkshopScreen : niveau actuel', () => {
  test('niveau, salles, défense, plafond du trésor et revenu de matériaux du niveau', () => {
    const wrapper = show(profile())
    expect(text(wrapper, '[data-test="current"] h3')).toContain('niveau 5 / 10')
    expect(text(wrapper, '[data-test="current"] [data-fact="rooms"]')).toBe('10 salles au maximum')
    expect(text(wrapper, '[data-test="current"] [data-fact="budget"]')).toBe('450 points de défense')
    expect(text(wrapper, '[data-test="current"] [data-fact="cap"]')).toBe('6000 or de trésor au plus (600 or par heure)')
    expect(text(wrapper, '[data-test="current"] [data-fact="income"]')).toBe('10 matériaux par heure (jusqu’à 250)')
  })

  test('or et matériaux possédés', () => {
    const wrapper = show(profile({ gold: 123, materials: 45 }))
    expect(text(wrapper, '[data-test="gold"]')).toBe('123 or')
    expect(text(wrapper, '[data-test="materials"]')).toBe('45 matériaux')
  })
})

describe('WorkshopScreen : niveau suivant', () => {
  test('prix, apports (avant → après) et contenu débloqué', () => {
    const wrapper = show(profile({ level: 3, gold: 9999, materials: 999 }))
    expect(text(wrapper, '[data-test="next"] h3')).toBe('Niveau 4')
    expect(text(wrapper, '[data-test="price-gold"]')).toBe('3500 or')
    expect(text(wrapper, '[data-test="price-materials"]')).toBe('70 matériaux')
    expect(text(wrapper, '[data-test="next"] [data-fact="rooms"]')).toBe('8 salles')
    expect(text(wrapper, '[data-test="next"] [data-fact="budget"]')).toBe('340 → 390 points de défense')
    const unlocks = wrapper.findAll('[data-test="next"] [data-fact="unlock"]').map((li) => li.text())
    expect(unlocks).toEqual(['Débloque : Lame horizontale', 'Débloque : Mage noir'])
  })

  test('les salles et le plafond changent par paliers', () => {
    const wrapper = show(profile({ level: 4, gold: 99999, materials: 999 }))
    expect(text(wrapper, '[data-test="next"] [data-fact="rooms"]')).toBe('8 → 10 salles')
    expect(text(wrapper, '[data-test="next"] [data-fact="cap"]')).toBe('3000 → 6000 or de trésor au plus')
  })

  test('assez d’or et de matériaux : le bouton est actif et envoie l’amélioration', async () => {
    const wrapper = show(profile({ gold: 20000 }))
    const button = wrapper.get('[data-action="upgrade"]')
    expect(button.text()).toBe('Passer au niveau 6')
    expect(button.attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-test="blocker"]').exists()).toBe(false)
    await button.trigger('click')
    expect(wrapper.emitted('upgrade')).toHaveLength(1)
  })

  test('pas assez d’or : bouton grisé, manque dit, prix en rouge', async () => {
    const wrapper = show(profile({ level: 3, gold: 3000, materials: 500 }))
    expect(wrapper.get('[data-action="upgrade"]').attributes('disabled')).toBeDefined()
    expect(text(wrapper, '[data-test="blocker"]')).toBe('Il te manque 500 or.')
    expect(wrapper.get('[data-test="price-gold"]').classes()).toContain('chip-short')
    expect(wrapper.get('[data-test="price-materials"]').classes()).not.toContain('chip-short')
    await wrapper.get('[data-action="upgrade"]').trigger('click')
    expect(wrapper.emitted('upgrade')).toBeUndefined()
  })

  test('manque d’or et de matériaux : les deux sont dits', () => {
    const wrapper = show(profile({ level: 3, gold: 3400, materials: 10 }))
    expect(text(wrapper, '[data-test="blocker"]')).toBe('Il te manque 100 or et 60 matériaux.')
  })

  test('amélioration en cours : bouton grisé avec son texte', () => {
    const wrapper = show(profile(), { busy: true })
    expect(wrapper.get('[data-action="upgrade"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-action="upgrade"]').text()).toBe('Amélioration…')
  })
})

describe('WorkshopScreen : niveau maximum, messages, retour', () => {
  test('au niveau 10 : plus de bouton, un message', () => {
    const wrapper = show(profile({ level: 10 }))
    expect(wrapper.find('[data-action="upgrade"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="next"]').exists()).toBe(false)
    expect(text(wrapper, '[data-test="max"]')).toContain('Niveau maximum')
  })

  test('une erreur ou une réussite s’affiche', () => {
    expect(show(profile(), { error: 'Pas assez d’or : il en faut 5500.' }).text()).toContain('Pas assez d’or')
    expect(text(show(profile(), { done: 'Ton château passe au niveau 6 !' }), '[data-test="done"]')).toContain('niveau 6')
  })

  test('chaque niveau de 1 à 9 se présente sans erreur, avec le bon prix', () => {
    for (let level = 1; level < 10; level++) {
      const wrapper = show(profile({ level, gold: 99999, materials: 9999 }))
      const price = CASTLE_LEVELS[level]!.upgrade!
      expect(text(wrapper, '[data-test="price-gold"]'), `niveau ${level}`).toBe(`${price.gold} or`)
      expect(text(wrapper, '[data-test="price-materials"]')).toBe(`${price.materials} matériaux`)
    }
  })

  test('le bouton Menu envoie le retour', async () => {
    const wrapper = show(profile())
    await wrapper.get('[data-action="back"]').trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })
})

describe('WorkshopScreen : jauge de niveau', () => {
  const cells = (wrapper: ReturnType<typeof show>) => wrapper.findAll('[data-test="current"] .level-cell').map((c) => c.attributes('data-state'))

  test('dix crans : atteints, puis le prochain, puis les autres', () => {
    const wrapper = show(profile({ level: 3 }))
    expect(cells(wrapper)).toEqual(['done', 'done', 'done', 'next', ...Array<string>(6).fill('locked')])
    expect(wrapper.get('[data-test="current"] .level-gauge').attributes('aria-label')).toBe('Niveau 3 sur 10')
  })

  test('le cran du niveau actuel est repéré', () => {
    const current = show(profile({ level: 4 })).findAll('[data-test="current"] .level-cell[data-current="true"]')
    expect(current).toHaveLength(1)
  })

  test('niveau 1 : le prochain est le deuxième cran', () => {
    expect(cells(show(profile({ level: 1 })))[0]).toBe('done')
    expect(cells(show(profile({ level: 1 })))[1]).toBe('next')
  })

  test('niveau maximum : tous les crans allumés, « Citadelle achevée »', () => {
    const wrapper = show(profile({ level: CASTLE_LEVELS.length }))
    expect(wrapper.findAll('[data-test="max"] .level-cell').map((c) => c.attributes('data-state'))).toEqual(Array<string>(10).fill('done'))
    expect(wrapper.get('[data-test="max"]').text()).toContain('Citadelle achevée')
  })

  test('chaque ligne de chiffres a son icône', () => {
    const wrapper = show(profile())
    for (const fact of wrapper.findAll('[data-test="current"] .workshop-facts li')) expect(fact.find('svg.icon').exists()).toBe(true)
  })
})
