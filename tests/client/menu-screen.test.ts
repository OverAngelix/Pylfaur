import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Profile } from '../../client/src/profile-api.ts'
import MenuScreen from '../../client/src/screens/MenuScreen.vue'

const buttons = (props: { canEdit: boolean; canRaidOthers: boolean; username?: string; profile?: Profile | null; now?: Date }) => mount(MenuScreen, { props })

describe('MenuScreen', () => {
  test('propose les quatre entrées', () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true })
    expect(wrapper.findAll('.menu-button').map((b) => b.text())).toEqual(['Jouer la démo', 'Éditer mon château', 'Piller un château', 'Journal des raids'])
  })

  test('chaque bouton envoie son événement', async () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true })
    const [demo, edit, raid] = wrapper.findAll('.menu-button')
    await demo?.trigger('click')
    await edit?.trigger('click')
    await raid?.trigger('click')
    expect(wrapper.emitted('playDemo')).toHaveLength(1)
    expect(wrapper.emitted('edit')).toHaveLength(1)
    expect(wrapper.emitted('raidOthers')).toHaveLength(1)
  })

  test('le journal est toujours accessible et envoie son événement', async () => {
    const wrapper = buttons({ canEdit: false, canRaidOthers: false })
    const journal = wrapper.get('[data-action="journal"]')
    expect(journal.attributes('disabled')).toBeUndefined()
    await journal.trigger('click')
    expect(wrapper.emitted('journal')).toHaveLength(1)
  })

  test('une entrée indisponible est grisée et n’envoie rien', async () => {
    const wrapper = buttons({ canEdit: false, canRaidOthers: false })
    const [demo, edit, raid] = wrapper.findAll('.menu-button')
    expect(demo?.attributes('disabled')).toBeUndefined()
    expect(edit?.attributes('disabled')).toBeDefined()
    expect(raid?.attributes('disabled')).toBeDefined()
    await edit?.trigger('click')
    expect(wrapper.emitted('edit')).toBeUndefined()
    await raid?.trigger('click')
    expect(wrapper.emitted('raidOthers')).toBeUndefined()
  })

  test('affiche le compte connecté et envoie la déconnexion', async () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true, username: 'Alice' })
    expect(wrapper.find('.menu-username').text()).toBe('Alice')
    await wrapper.find('.menu-logout').trigger('click')
    expect(wrapper.emitted('logout')).toHaveLength(1)
  })

  test('sans compte connecté, pas de ligne de compte', () => {
    expect(buttons({ canEdit: true, canRaidOthers: true }).find('.menu-account').exists()).toBe(false)
  })

  describe('profil', () => {
    const now = new Date('2026-12-08T12:00:00.000Z')
    const base = { username: 'Alice', gold: 340, trophies: 125 }
    const show = (profile: Profile | null) => buttons({ canEdit: true, canRaidOthers: true, username: 'Alice', profile, now })

    test('trophées et or affichés', () => {
      const wrapper = show({ ...base, castle: null })
      expect(wrapper.find('.menu-trophies').text()).toBe('🏆 125')
      expect(wrapper.find('.menu-gold').text()).toBe('💰 340 or')
    })

    test('pas encore de château publié', () => {
      const wrapper = show({ ...base, castle: null })
      expect(wrapper.find('.menu-castle').attributes('data-kind')).toBe('none')
      expect(wrapper.find('.menu-castle').text()).toContain('pas encore publié')
    })

    test('château protégé : bouclier et temps restant', () => {
      const wrapper = show({ ...base, castle: { id: 'a', treasure: 800, shieldUntil: '2026-12-08T12:06:00.000Z' } })
      expect(wrapper.find('.menu-castle').attributes('data-kind')).toBe('shielded')
      expect(wrapper.find('.menu-castle').text()).toContain('🛡️ Ton château est protégé encore 6 min')
      expect(wrapper.find('.menu-castle').text()).toContain('trésor du château : 800 or')
    })

    test('bouclier terminé ou jamais posé : château exposé', () => {
      for (const shieldUntil of [null, '2026-12-08T11:59:00.000Z', '2026-12-08T12:00:00.000Z']) {
        const wrapper = show({ ...base, castle: { id: 'a', treasure: 1000, shieldUntil } })
        expect(wrapper.find('.menu-castle').attributes('data-kind'), String(shieldUntil)).toBe('exposed')
        expect(wrapper.find('.menu-castle').text()).toContain('exposé')
      }
    })

    test('profil pas encore chargé : rien d’affiché, le menu reste utilisable', () => {
      const wrapper = show(null)
      expect(wrapper.find('.menu-profile').exists()).toBe(false)
      expect(wrapper.findAll('.menu-button')).toHaveLength(4)
    })
  })
})
