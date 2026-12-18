import { beforeEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { demoRoom } from '@pylfaur/sim'

// Le rendu WebGL n'existe pas en jsdom : on remplace RaidGame pour lire les options que l'écran lui donne.
const created: { options: Record<string, unknown>; disposed: boolean; finished: boolean; paused: boolean }[] = []
vi.mock('../../client/src/game/raid-game.ts', () => ({
  RaidGame: class {
    readonly record = { options: {} as Record<string, unknown>, disposed: false, finished: false, paused: false }
    get finished() {
      return this.record.finished
    }
    setPaused(paused: boolean) {
      this.record.paused = paused
    }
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

})

describe('RaidScreen : suites du verdict', () => {
  test('sans followUps, aucune suite n’est transmise au jeu', () => {
    mount(RaidScreen, { props })
    expect(created[0]?.options.onWatch).toBeUndefined()
    expect(created[0]?.options.onRetry).toBeUndefined()
  })

  test('avec followUps, « Revoir » et « Retenter » remontent à l’écran parent', () => {
    const wrapper = mount(RaidScreen, { props: { ...props, followUps: true } })
    ;(created[0]!.options.onWatch as () => void)()
    ;(created[0]!.options.onRetry as () => void)()
    expect(wrapper.emitted('watch')).toHaveLength(1)
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })
})

describe('RaidScreen : quitter un raid en cours', () => {
  const dialog = (w: ReturnType<typeof mount>) => w.find('[data-test="confirm"]')

  test('le bouton de sortie demande confirmation et met la partie en pause', async () => {
    const wrapper = mount(RaidScreen, { props })
    await wrapper.get('.quit-button').trigger('click')
    expect(dialog(wrapper).exists()).toBe(true)
    expect(created[0]?.paused).toBe(true)
    expect(wrapper.emitted('exit')).toBeUndefined()
  })

  test('« Reprendre » referme la fenêtre et relance la partie', async () => {
    const wrapper = mount(RaidScreen, { props })
    await wrapper.get('.quit-button').trigger('click')
    await wrapper.get('[data-action="cancel"]').trigger('click')
    expect(dialog(wrapper).exists()).toBe(false)
    expect(created[0]?.paused).toBe(false)
    expect(wrapper.emitted('exit')).toBeUndefined()
  })

  test('« Quitter » envoie l’événement de sortie', async () => {
    const wrapper = mount(RaidScreen, { props })
    await wrapper.get('.quit-button').trigger('click')
    await wrapper.get('[data-action="confirm"]').trigger('click')
    expect(wrapper.emitted('exit')).toHaveLength(1)
  })

  test('sur le château d’un autre, la fenêtre dit ce que coûte l’abandon', async () => {
    const wrapper = mount(RaidScreen, { props: { ...props, abandonNote: 'Abandonner compte comme une défaite (−10 trophées).' } })
    await wrapper.get('.quit-button').trigger('click')
    expect(wrapper.get('#confirm-title').text()).toBe('Abandonner ce raid ?')
    expect(wrapper.get('[data-test="confirm-note"]').text()).toContain('−10 trophées')
  })

  test('sans enjeu (test de son château), la fenêtre ne parle pas de pénalité', async () => {
    const wrapper = mount(RaidScreen, { props })
    await wrapper.get('.quit-button').trigger('click')
    expect(wrapper.get('#confirm-title').text()).toBe('Quitter ce raid ?')
    expect(wrapper.find('[data-test="confirm-note"]').exists()).toBe(false)
  })

  test('raid terminé : on sort tout de suite, sans rien demander', async () => {
    const wrapper = mount(RaidScreen, { props })
    created[0]!.finished = true
    await wrapper.get('.quit-button').trigger('click')
    expect(dialog(wrapper).exists()).toBe(false)
    expect(wrapper.emitted('exit')).toHaveLength(1)
  })

  test('Échap ouvre la même fenêtre, puis la referme', async () => {
    const wrapper = mount(RaidScreen, { props, attachTo: document.body })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(dialog(wrapper).exists()).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(dialog(wrapper).exists()).toBe(false)
    expect(created[0]?.paused).toBe(false)
    wrapper.unmount()
  })

  test('une fois l’écran retiré, Échap ne fait plus rien', async () => {
    const wrapper = mount(RaidScreen, { props })
    wrapper.unmount()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('exit')).toBeUndefined()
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

