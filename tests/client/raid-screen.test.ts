import { beforeEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { demoRoom } from '@pylfaur/sim'

// Le rendu WebGL n'existe pas en jsdom : on remplace RaidGame pour lire les options que l'écran lui donne.
const created: { options: Record<string, unknown>; disposed: boolean }[] = []
vi.mock('../../client/src/game/raid-game.ts', () => ({
  RaidGame: class {
    readonly record = { options: {} as Record<string, unknown>, disposed: false }
    constructor(_container: HTMLElement, options: Record<string, unknown>) {
      this.record.options = options
      created.push(this.record)
    }
    dispose() {
      this.record.disposed = true
    }
  },
}))

const { default: RaidScreen } = await import('../../client/src/screens/RaidScreen.vue')

const props = { room: demoRoom(), seed: () => 7, exitLabel: 'Retour' }

beforeEach(() => {
  created.length = 0
})

describe('RaidScreen', () => {
  test('un raid se rejoue par défaut (démo, test de son château)', () => {
    mount(RaidScreen, { props })
    expect(created[0]?.options.replayable).toBe(true)
  })

  test('un raid dont la graine vient du serveur ne se rejoue pas', () => {
    mount(RaidScreen, { props: { ...props, replayable: false } })
    expect(created[0]?.options.replayable).toBe(false)
  })

  test('transmet la graine, le libellé de sortie et libère le jeu au démontage', () => {
    const wrapper = mount(RaidScreen, { props })
    const options = created[0]?.options
    expect((options?.seed as () => number)()).toBe(7)
    expect(options?.exitLabel).toBe('Retour')
    wrapper.unmount()
    expect(created[0]?.disposed).toBe(true)
  })

  test('le bouton de sortie envoie l’événement', async () => {
    const wrapper = mount(RaidScreen, { props })
    await wrapper.find('.quit-button').trigger('click')
    expect(wrapper.emitted('exit')).toHaveLength(1)
  })
})

describe('RaidScreen : thème citadelle', () => {
  test('la racine porte le thème, sans le défilement ni le geste vertical de `.themed` (gérés en CSS)', () => {
    const root = mount(RaidScreen, { props }).get('.screen')
    expect(root.classes()).toEqual(expect.arrayContaining(['screen', 'raid-screen', 'themed']))
  })

  test('le bouton de sortie et le volume sont dans l’écran thémé', () => {
    const wrapper = mount(RaidScreen, { props })
    const root = wrapper.get('.themed')
    expect(root.find('.quit-button.btn').exists()).toBe(true)
    expect(root.find('.volume-on-game').exists()).toBe(true)
  })
})

