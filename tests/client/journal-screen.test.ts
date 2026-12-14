import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import JournalScreen from '../../client/src/screens/JournalScreen.vue'
import type { ReceivedRaid, SentRaid } from '../../client/src/journal-api.ts'

const now = new Date('2026-12-08T12:10:00.000Z')
const received: ReceivedRaid[] = [
  { id: 'r1', attacker: 'Bob', outcome: 'won', loot: 200, trophies: -15, at: '2026-12-08T12:05:00.000Z', unread: true, replayable: true },
  { id: 'r2', attacker: 'Carol', outcome: 'timeout', loot: 0, trophies: 10, at: '2026-12-08T09:10:00.000Z', unread: false, replayable: false },
]
const sent: SentRaid[] = [
  { id: 's1', target: 'Alice', status: 'finished', outcome: 'won', loot: 200, trophies: 25, at: '2026-12-08T12:00:00.000Z', replayable: true },
  { id: 's2', target: 'Dave', status: 'expired', outcome: null, loot: 0, trophies: -10, at: '2026-12-07T12:00:00.000Z', replayable: false },
]
const show = (props: { received: ReceivedRaid[] | null; sent: SentRaid[] | null; error?: string }) => mount(JournalScreen, { props: { now, ...props } })

describe('JournalScreen', () => {
  test('ouvre sur les raids subis, avec leur âge', () => {
    const lines = show({ received, sent }).findAll('.journal-line')
    expect(lines).toHaveLength(2)
    expect(lines[0]?.get('.journal-text').text()).toBe('Bob a pillé 200 or de ton château')
    expect(lines[0]?.get('.journal-trophies').text()).toBe('−15')
    expect(lines[0]?.find('.journal-trophies svg[data-icon="trophy"]').exists()).toBe(true)
    expect(lines[0]?.text()).toContain('il y a 5 min')
    expect(lines[0]?.attributes('data-tone')).toBe('bad')
    expect(lines[1]?.get('.journal-text').text()).toBe('Ton château a repoussé Carol')
    expect(lines[1]?.get('.journal-trophies').text()).toBe('+10')
    expect(lines[1]?.text()).toContain('il y a 3 h')
    expect(lines[1]?.attributes('data-tone')).toBe('good')
  })

  test('l’onglet « Lancés » montre mes raids, y compris l’abandonné', async () => {
    const wrapper = show({ received, sent })
    await wrapper.get('[data-tab="sent"]').trigger('click')
    const lines = wrapper.findAll('.journal-line')
    expect(lines[0]?.get('.journal-text').text()).toBe('Tu as pillé Alice : +200 or')
    expect(lines[0]?.get('.journal-trophies').text()).toBe('+25')
    expect(lines[1]?.get('.journal-text').text()).toBe('Raid abandonné contre Dave')
    expect(lines[1]?.get('.journal-trophies').text()).toBe('−10')
    expect(lines[1]?.text()).toContain('il y a 1 j')
  })

  test('chargement : message et bouton Actualiser grisé', () => {
    const wrapper = show({ received: null, sent: null })
    expect(wrapper.get('.list-note').text()).toBe('Chargement…')
    expect(wrapper.get('[data-action="refresh"]').attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('.skeleton-card')).toHaveLength(3)
  })

  test('chargement : squelettes aussi sur l’onglet des raids lancés, plus rien une fois chargé', async () => {
    const loading = show({ received: [], sent: null })
    await loading.get('[data-tab="sent"]').trigger('click')
    expect(loading.findAll('.skeleton-card')).toHaveLength(3)
    expect(show({ received, sent }).find('.skeleton-list').exists()).toBe(false)
  })

  test('journal vide : un message par onglet', async () => {
    const wrapper = show({ received: [], sent: [] })
    expect(wrapper.get('.list-note').text()).toContain('Personne n’a encore attaqué ton château')
    await wrapper.get('[data-tab="sent"]').trigger('click')
    expect(wrapper.get('.list-note').text()).toContain('pas encore lancé de raid')
  })

  test('erreur affichée, sans « Chargement… » qui tourne', () => {
    const wrapper = show({ received: null, sent: null, error: 'Serveur injoignable' })
    expect(wrapper.get('.list-error').text()).toBe('Serveur injoignable')
    expect(wrapper.get('.list-error').attributes('data-kind')).toBe('error')
    expect(wrapper.find('.list-note').exists()).toBe(false)
    expect(wrapper.find('.skeleton-list').exists()).toBe(false)
  })

  test('Actualiser et Menu envoient leur événement', async () => {
    const wrapper = show({ received, sent })
    await wrapper.get('[data-action="refresh"]').trigger('click')
    await wrapper.get('[data-action="back"]').trigger('click')
    expect(wrapper.emitted('refresh')).toHaveLength(1)
    expect(wrapper.emitted('back')).toHaveLength(1)
  })
})

describe('JournalScreen : replays et nouveaux raids', () => {
  test('« Revoir » seulement quand le replay existe, avec l’identifiant du raid', async () => {
    const wrapper = show({ received, sent })
    const lines = wrapper.findAll('.journal-line')
    expect(lines[1]?.find('[data-action="replay"]').exists()).toBe(false)
    await lines[0]?.get('[data-action="replay"]').trigger('click')
    expect(wrapper.emitted('replay')).toEqual([['r1']])

    await wrapper.get('[data-tab="sent"]').trigger('click')
    expect(wrapper.findAll('[data-action="replay"]')).toHaveLength(1)
    await wrapper.get('[data-action="replay"]').trigger('click')
    expect(wrapper.emitted('replay')?.[1]).toEqual(['s1'])
  })

  test('un raid pas encore vu est signalé', () => {
    const lines = show({ received, sent }).findAll('.journal-line')
    expect(lines[0]?.find('.journal-new').text()).toBe('Nouveau')
    expect(lines[0]?.attributes('data-unread')).toBe('true')
    expect(lines[1]?.find('.journal-new').exists()).toBe(false)
  })

  test('pendant le chargement d’un replay, les boutons sont grisés', () => {
    const wrapper = mount(JournalScreen, { props: { now, received, sent, busy: true } })
    expect(wrapper.get('[data-action="replay"]').attributes('disabled')).toBeDefined()
  })

  test('s’ouvre sur l’onglet demandé et annonce le changement d’onglet', async () => {
    const wrapper = mount(JournalScreen, { props: { now, received, sent, initialTab: 'sent' as const } })
    expect(wrapper.get('.journal-line').text()).toContain('Tu as pillé Alice')
    await wrapper.get('[data-tab="received"]').trigger('click')
    expect(wrapper.emitted('tab')).toEqual([['received']])
  })

  test('les raids sont rangés par jour, le plus récent d’abord', async () => {
    const wrapper = show({ received, sent })
    expect(wrapper.findAll('.journal-day-title').map((t) => t.text())).toEqual(['Aujourd’hui'])
    await wrapper.get('[data-tab="sent"]').trigger('click')
    expect(wrapper.findAll('.journal-day-title').map((t) => t.text())).toEqual(['Aujourd’hui', 'Hier'])
    expect(wrapper.findAll('.journal-day')[1]?.findAll('.journal-line')).toHaveLength(1)
  })

  test('aucun raid : une plaque vide avec son icône, sans intitulé de jour', () => {
    const wrapper = show({ received: [], sent: [] })
    expect(wrapper.find('.journal-day').exists()).toBe(false)
    expect(wrapper.find('.list-empty svg[data-icon="scroll"]').exists()).toBe(true)
  })

  test('une ligne sans variation de trophées n’affiche pas de pastille', () => {
    const wrapper = show({ received: [{ ...received[0]!, trophies: 0 }], sent })
    expect(wrapper.get('.journal-trophies').text()).toBe('0')
  })
})
