import { beforeEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { demoRoom } from '@pylfaur/sim'
import type { RaidReplay } from '../../client/src/replay-api.ts'

// Le rendu WebGL n'existe pas en jsdom : on remplace le lecteur pour lire ce que l'écran lui donne.
const created: { stage: HTMLElement; bar: HTMLElement; options: Record<string, unknown>; disposed: boolean }[] = []
let failing = false
vi.mock('../../client/src/game/replay-viewer.ts', () => ({
  ReplayViewer: class {
    readonly record: { stage: HTMLElement; bar: HTMLElement; options: Record<string, unknown>; disposed: boolean }
    constructor(stage: HTMLElement, bar: HTMLElement, options: Record<string, unknown>) {
      if (failing) throw new Error('Error creating WebGL context.')
      this.record = { stage, bar, options, disposed: false }
      created.push(this.record)
    }
    dispose() {
      this.record.disposed = true
    }
  },
}))

const { default: ReplayScreen } = await import('../../client/src/screens/ReplayScreen.vue')

const raid = { id: 'r1' } as unknown as RaidReplay
const props = { room: demoRoom(), raid }

beforeEach(() => {
  created.length = 0
  failing = false
})

describe('ReplayScreen', () => {
  test('donne au lecteur la scène, la barre de lecture, la salle et le raid', () => {
    mount(ReplayScreen, { props })
    expect(created).toHaveLength(1)
    expect(created[0]?.stage.classList.contains('replay-stage')).toBe(true)
    expect(created[0]?.bar.classList.contains('replay-bar')).toBe(true)
    expect(created[0]?.options.room).toBe(props.room)
    expect(created[0]?.options.raid).toBe(raid)
  })

  test('la racine porte le thème citadelle et le volume est dans l’écran thémé', () => {
    const wrapper = mount(ReplayScreen, { props })
    expect(wrapper.get('.screen').classes()).toEqual(expect.arrayContaining(['screen', 'replay-screen', 'themed']))
    expect(wrapper.get('.themed').find('.volume-on-game').exists()).toBe(true)
  })

  test('le bouton de sortie renvoie au journal', async () => {
    const wrapper = mount(ReplayScreen, { props })
    const quit = wrapper.get('.quit-button')
    expect(quit.text()).toBe('Retour au journal')
    await quit.trigger('click')
    expect(wrapper.emitted('exit')).toHaveLength(1)
  })

  test('venu de l’écran de fin d’un raid, le bouton dit « Retour à la liste »', () => {
    const wrapper = mount(ReplayScreen, { props: { ...props, exitLabel: 'Retour à la liste' } })
    expect(wrapper.get('.quit-button').text()).toBe('Retour à la liste')
  })

  test('« Retenter » n’existe que si on revoit son propre raid, et remonte à l’écran parent', async () => {
    expect(mount(ReplayScreen, { props }).find('[data-action="retry"]').exists()).toBe(false)
    const wrapper = mount(ReplayScreen, { props: { ...props, canRetry: true } })
    await wrapper.get('[data-action="retry"]').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
    // « Retenter » est juste avant « Retour » dans le même bloc (au-dessus, en colonne), et l'écran le signale pour décaler le volume.
    const actions = wrapper.get('.replay-actions').findAll('button').map((b) => b.classes())
    expect(actions[0]).toContain('replay-retry')
    expect(actions[1]).toContain('quit-button')
    expect(wrapper.get('.screen').classes()).toContain('has-retry')
  })

  test('libère le lecteur au démontage', () => {
    const wrapper = mount(ReplayScreen, { props })
    wrapper.unmount()
    expect(created[0]?.disposed).toBe(true)
  })

  test('sans WebGL, un message d’erreur remplace la scène sans planter', async () => {
    failing = true
    const wrapper = mount(ReplayScreen, { props })
    await nextTick()
    expect(created).toHaveLength(0)
    expect(wrapper.get('.screen-error').text()).toContain('WebGL est indisponible')
  })
})
