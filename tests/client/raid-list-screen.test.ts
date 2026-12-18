import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import type { CastleSummary } from '../../client/src/castles-api.ts'
import RaidListScreen from '../../client/src/screens/RaidListScreen.vue'

const now = new Date('2026-12-08T12:00:00.000Z')
const castles: CastleSummary[] = [
  { id: 'AbCdEfGh', cost: 40, updatedAt: '2026-12-08T11:55:00.000Z', owner: { username: 'Alice', trophies: 110, level: 4 }, loot: 200, available: true },
  { id: 'ZyXwVuTs', cost: 0, updatedAt: '2026-12-06T12:00:00.000Z', owner: { username: 'Carol', trophies: 95, level: 1 }, loot: 150, available: true },
]
const locked = (extra: Partial<CastleSummary>): CastleSummary => ({
  id: 'LoCkEd01', cost: 20, updatedAt: '2026-12-08T11:00:00.000Z', owner: { username: 'Dave', trophies: 100, level: 7 }, loot: 180, available: false, ...extra,
})
const show = (props: { castles: CastleSummary[] | null; error?: string; busy?: boolean }) => mount(RaidListScreen, { props: { now, ...props } })

describe('RaidListScreen', () => {
  test('chargement : message et bouton Actualiser grisé', () => {
    const wrapper = show({ castles: null })
    expect(wrapper.get('.list-note').text()).toBe('Chargement…')
    expect(wrapper.find('.list-note .spinner').exists()).toBe(true)
    expect(wrapper.findAll('.skeleton-card')).toHaveLength(3)
    expect(wrapper.get('.skeleton-list').attributes('aria-hidden')).toBe('true')
    expect(wrapper.get('[data-action="refresh"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('.list-items').exists()).toBe(false)
  })

  test('liste : un bouton par château avec pseudo, trophées, butin et âge ; la défense est en infobulle', () => {
    const wrapper = show({ castles })
    const items = wrapper.findAll('.list-item')
    expect(items).toHaveLength(2)
    expect(items[0]?.text()).toContain('Alice')
    expect(items[0]?.text()).toContain('110')
    expect(items[0]?.text()).toContain('Butin : ~200 or')
    expect(items[0]?.text()).not.toContain('Défense')
    expect(items[0]?.attributes('title')).toBe('Défense : 40 pts')
    expect(items[0]?.text()).toContain('il y a 5 min')
    expect(items[1]?.text()).toContain('il y a 2 j')
    expect(wrapper.get('[data-action="refresh"]').attributes('disabled')).toBeUndefined()
  })

  test('choisir un château envoie son identifiant', async () => {
    const wrapper = show({ castles })
    await wrapper.get('[data-castle="ZyXwVuTs"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['ZyXwVuTs']])
  })

  test('un château disponible est rouge avec une épée et cliquable', async () => {
    const wrapper = show({ castles })
    const item = wrapper.get('[data-castle="AbCdEfGh"]')
    expect(item.classes()).toContain('list-item-open')
    expect(item.attributes('data-state')).toBe('open')
    expect(item.find('[data-icon="swords"]').exists()).toBe(true)
    expect(item.attributes('disabled')).toBeUndefined()
  })

  test('un château sous bouclier est grisé, avec un bouclier et le temps restant, et ne se choisit pas', async () => {
    const wrapper = show({ castles: [...castles, locked({ reason: 'shielded', retryAfterMs: 6 * 60_000 })] })
    const item = wrapper.get('[data-castle="LoCkEd01"]')
    expect(item.classes()).toContain('list-item-locked')
    expect(item.attributes('data-state')).toBe('locked')
    expect(item.attributes('disabled')).toBeDefined()
    expect(item.find('[data-icon="shield"]').exists()).toBe(true)
    expect(item.text()).toContain('Protégé encore 6 min')
    expect(item.text()).not.toContain('Butin')
    await item.trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  test.each([
    ['castle-quota', 'Déjà pillé 3 fois ces dernières 24 h'],
    ['daily-quota', 'Limite de raids atteinte'],
  ] as const)('indisponible pour quota (%s) : motif affiché', (reason, text) => {
    const wrapper = show({ castles: [locked({ reason })] })
    expect(wrapper.get('.list-item').text()).toContain(text)
  })

  test('les châteaux fermés sont regroupés sous les ouverts, même si le serveur les a mélangés', () => {
    const wrapper = show({ castles: [locked({ id: 'Lock0001', reason: 'shielded', retryAfterMs: 60_000 }), ...castles] })
    const ids = wrapper.findAll('.list-item').map((item) => item.attributes('data-castle'))
    expect(ids).toEqual(['AbCdEfGh', 'ZyXwVuTs', 'Lock0001'])
    expect(wrapper.findAll('[data-group="open"] .list-item')).toHaveLength(2)
    expect(wrapper.findAll('[data-group="locked"] .list-item')).toHaveLength(1)
    expect(wrapper.get('.list-group-title').text()).toBe('Indisponibles pour l’instant')
  })

  test('sans château fermé : pas de groupe ni de titre « Indisponibles »', () => {
    const wrapper = show({ castles })
    expect(wrapper.find('[data-group="locked"]').exists()).toBe(false)
    expect(wrapper.find('.list-group-title').exists()).toBe(false)
  })

  test('que des châteaux fermés : la liste est là, sans titre de groupe', () => {
    const wrapper = show({ castles: [locked({ reason: 'castle-quota' })] })
    expect(wrapper.find('[data-group="open"]').exists()).toBe(false)
    expect(wrapper.find('.list-group-title').exists()).toBe(false)
  })

  test('la liste est une grille de cartes sur un écran qui prend toute la largeur', () => {
    const wrapper = show({ castles })
    expect(wrapper.classes()).toContain('castle-list-screen')
    expect(wrapper.get('[data-group="open"]').classes()).toContain('castle-grid')
  })

  test('aucun château attaquable : la liste reste visible avec une explication', () => {
    const wrapper = show({ castles: [locked({ reason: 'shielded', retryAfterMs: 60_000 })] })
    expect(wrapper.findAll('.list-item')).toHaveLength(1)
    expect(wrapper.get('.list-note').text()).toContain('Aucun château n’est attaquable')
  })

  test('au moins un disponible : pas de message d’indisponibilité', () => {
    expect(show({ castles }).find('.list-note').exists()).toBe(false)
  })

  test('liste vide : explique quoi faire', () => {
    const wrapper = show({ castles: [] })
    expect(wrapper.find('.list-items').exists()).toBe(false)
    expect(wrapper.get('.list-note').text()).toContain('Aucun château d’un autre joueur')
    expect(wrapper.get('.list-note').text()).toContain('Publie le tien')
  })

  test('une fois la liste chargée, plus de squelettes', () => {
    const wrapper = show({ castles })
    expect(wrapper.find('.skeleton-list').exists()).toBe(false)
    expect(wrapper.find('.spinner').exists()).toBe(false)
  })

  test('erreur affichée sans masquer la liste', () => {
    const wrapper = show({ castles, error: 'Serveur injoignable' })
    expect(wrapper.get('.list-error').text()).toBe('Serveur injoignable')
    expect(wrapper.findAll('.list-item')).toHaveLength(2)
  })

  test('erreur de chargement : pas de « Chargement… » qui tourne', () => {
    const wrapper = show({ castles: null, error: 'Serveur injoignable' })
    expect(wrapper.find('.list-note').exists()).toBe(false)
    expect(wrapper.find('.skeleton-list').exists()).toBe(false)
    expect(wrapper.find('.list-error').exists()).toBe(true)
    expect(wrapper.get('.list-error').attributes('role')).toBe('alert')
    expect(wrapper.find('.list-error svg[data-icon="alert"]').exists()).toBe(true)
  })

  test('occupé (château en cours de lecture) : les choix sont grisés', async () => {
    const wrapper = show({ castles, busy: true })
    expect(wrapper.get('.list-item').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-action="refresh"]').attributes('disabled')).toBeDefined()
    await wrapper.get('.list-item').trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  test('Actualiser et Menu envoient leur événement', async () => {
    const wrapper = show({ castles })
    await wrapper.get('[data-action="refresh"]').trigger('click')
    await wrapper.get('[data-action="back"]').trigger('click')
    expect(wrapper.emitted('refresh')).toHaveLength(1)
    expect(wrapper.emitted('back')).toHaveLength(1)
  })
})

describe('RaidListScreen : écrans étroits', () => {
  const show = () =>
    mount(RaidListScreen, {
      props: { castles: [{ id: 'a', cost: 10, updatedAt: '2026-12-08T11:00:00.000Z', owner: { username: 'Un_Pseudo_De_Vingt_C', trophies: 9999, level: 10 }, loot: 200, available: true }] },
    })

  test('le pseudo et les pastilles sont deux blocs : les pastilles peuvent passer à la ligne', () => {
    const card = show().get('.list-item')
    expect(card.get('.list-item-username').text()).toBe('Un_Pseudo_De_Vingt_C')
    expect(card.findAll('.list-item-stats .chip')).toHaveLength(2)
  })

  test('« Actualiser » garde son nom quand seul son icône est affiché', () => {
    expect(show().get('[data-action="refresh"]').attributes('aria-label')).toBe('Actualiser')
  })
})

describe('RaidListScreen : chiffres en colonnes', () => {
  test('butin et âge ont chacun leur icône', () => {
    const item = show({ castles }).get('.list-item')
    expect(item.get('.list-item-loot').text()).toBe('Butin : ~200 or')
    expect(item.get('.list-item-age').text()).toBe('il y a 5 min')
    for (const part of ['loot', 'age']) expect(item.find(`.list-item-${part} svg.icon`).exists()).toBe(true)
  })

  test('château protégé : la raison remplace les chiffres, avec l’icône de bouclier', () => {
    const item = show({ castles: [locked({ reason: 'shielded', retryAfterMs: 360_000 })] }).get('.list-item')
    expect(item.find('.list-item-figures').exists()).toBe(false)
    expect(item.find('.list-item-reason svg[data-icon="shield"]').exists()).toBe(true)
  })

  test('liste vide : une plaque avec son icône', () => {
    const wrapper = show({ castles: [] })
    expect(wrapper.find('.list-empty svg[data-icon="castle"]').exists()).toBe(true)
  })
})
