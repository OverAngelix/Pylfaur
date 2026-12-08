import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import MenuScreen from '../../client/src/screens/MenuScreen.vue'

const buttons = (props: { canEdit: boolean; canRaidOthers: boolean; username?: string }) => mount(MenuScreen, { props })

describe('MenuScreen', () => {
  test('propose les trois entrées', () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true })
    expect(wrapper.findAll('.menu-button').map((b) => b.text())).toEqual(['Jouer la démo', 'Éditer mon château', 'Piller un château'])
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
})
