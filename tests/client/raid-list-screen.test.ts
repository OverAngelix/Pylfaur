import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import RaidListScreen from '../../client/src/screens/RaidListScreen.vue'

const now = new Date('2026-12-08T12:00:00.000Z')
const castles = [
  { id: 'AbCdEfGh', cost: 40, updatedAt: '2026-12-08T11:55:00.000Z' },
  { id: 'ZyXwVuTs', cost: 0, updatedAt: '2026-12-06T12:00:00.000Z' },
]
const show = (props: { castles: typeof castles | null; error?: string; busy?: boolean }) => mount(RaidListScreen, { props: { now, ...props } })

describe('RaidListScreen', () => {
  test('chargement : message et bouton Actualiser grisé', () => {
    const wrapper = show({ castles: null })
    expect(wrapper.get('.list-note').text()).toBe('Chargement…')
    expect(wrapper.get('[data-action="refresh"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('.list-items').exists()).toBe(false)
  })

  test('liste : un bouton par château avec sa défense et son âge', () => {
    const wrapper = show({ castles })
    const items = wrapper.findAll('.list-item')
    expect(items).toHaveLength(2)
    expect(items[0]?.text()).toContain('Château AbCdEfGh')
    expect(items[0]?.text()).toContain('Défense : 40 pts')
    expect(items[0]?.text()).toContain('il y a 5 min')
    expect(items[1]?.text()).toContain('il y a 2 j')
    expect(wrapper.get('[data-action="refresh"]').attributes('disabled')).toBeUndefined()
  })

  test('choisir un château envoie son identifiant', async () => {
    const wrapper = show({ castles })
    await wrapper.get('[data-castle="ZyXwVuTs"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['ZyXwVuTs']])
  })

  test('liste vide : explique quoi faire', () => {
    const wrapper = show({ castles: [] })
    expect(wrapper.find('.list-items').exists()).toBe(false)
    expect(wrapper.get('.list-note').text()).toContain('Aucun château d’un autre joueur')
    expect(wrapper.get('.list-note').text()).toContain('Publie le tien')
  })

  test('erreur affichée sans masquer la liste', () => {
    const wrapper = show({ castles, error: 'Serveur injoignable' })
    expect(wrapper.get('.list-error').text()).toBe('Serveur injoignable')
    expect(wrapper.findAll('.list-item')).toHaveLength(2)
  })

  test('erreur de chargement : pas de « Chargement… » qui tourne', () => {
    const wrapper = show({ castles: null, error: 'Serveur injoignable' })
    expect(wrapper.find('.list-note').exists()).toBe(false)
    expect(wrapper.find('.list-error').exists()).toBe(true)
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
