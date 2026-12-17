import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { DEFAULT_SETTINGS } from '../../client/src/settings.ts'
import type { Settings } from '../../client/src/settings.ts'
import SettingsScreen from '../../client/src/screens/SettingsScreen.vue'

const show = (settings: Settings = DEFAULT_SETTINGS) => mount(SettingsScreen, { props: { settings } })
const KEYS = ['vibration', 'showFps', 'achievementNotices', 'reduceMotion', 'backdrop3d'] as const

// Les vibrations ne sont proposées que sur un appareil tactile : les tests de base simulent un téléphone.
const stubPointer = (coarse: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: coarse && query === '(pointer: coarse)' }))
beforeEach(() => stubPointer(true))
afterEach(() => vi.unstubAllGlobals())

test('sur ordinateur, le réglage des vibrations n’est pas proposé', () => {
  stubPointer(false)
  const wrapper = show()
  expect(wrapper.findAll('[role="switch"]').map((s) => s.attributes('data-setting'))).toEqual(['showFps', 'achievementNotices', 'reduceMotion', 'backdrop3d'])
})

describe('SettingsScreen', () => {
  test('un interrupteur par réglage, avec libellé, explication et icône', () => {
    const wrapper = show()
    const switches = wrapper.findAll('[role="switch"]')
    expect(switches.map((s) => s.attributes('data-setting'))).toEqual(KEYS)
    for (const s of switches) {
      expect(s.get('.setting-label').text().length).toBeGreaterThan(3)
      expect(s.get('.setting-desc').text().length).toBeGreaterThan(10)
      expect(s.find('svg.icon').exists()).toBe(true)
    }
  })

  test('l’état affiché suit les réglages (accessible et visuel)', () => {
    const wrapper = show({ ...DEFAULT_SETTINGS, backdrop3d: false })
    const state = (key: string) => [wrapper.get(`[data-setting="${key}"]`).attributes('aria-checked'), wrapper.get(`[data-setting="${key}"] .switch`).attributes('data-on')]
    expect(state('showFps')).toEqual(['false', 'false'])
    expect(state('reduceMotion')).toEqual(['false', 'false'])
    expect(state('backdrop3d')).toEqual(['false', 'false'])
  })

  test.each(KEYS)('cliquer « %s » demande l’inverse de sa valeur, sans toucher aux autres', async (key) => {
    const wrapper = show()
    await wrapper.get(`[data-setting="${key}"]`).trigger('click')
    expect(wrapper.emitted('change')).toEqual([[{ [key]: !DEFAULT_SETTINGS[key] }]])
  })

  test('un réglage allumé s’éteint au clic suivant', async () => {
    const wrapper = show({ ...DEFAULT_SETTINGS, showFps: true })
    await wrapper.get('[data-setting="showFps"]').trigger('click')
    expect(wrapper.emitted('change')).toEqual([[{ showFps: false }]])
  })

  test('le bouton Menu revient en arrière', async () => {
    const wrapper = show()
    await wrapper.get('[data-action="back"]').trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })

  test('titre et mention de stockage local', () => {
    const wrapper = show()
    expect(wrapper.get('.panel-title').text()).toBe('Réglages')
    expect(wrapper.get('.list-note').text()).toContain('cet appareil')
  })
})

describe('SettingsScreen : volumes', () => {
  test('deux pistes, musique et effets, qui suivent les réglages', () => {
    const wrapper = show({ ...DEFAULT_SETTINGS, musicVolume: 0 })
    expect(wrapper.findAll('.volume').map((v) => v.attributes('data-volume'))).toEqual(['musicVolume', 'sfxVolume'])
    expect(wrapper.get('[data-volume="musicVolume"] .volume-value').text()).toBe('0 %')
    expect(wrapper.get('[data-volume="musicVolume"] svg').attributes('data-icon')).toBe('mute')
    expect((wrapper.get('[data-volume="sfxVolume"] input').element as HTMLInputElement).value).toBe('80')
  })

  test('bouger un curseur demande le nouveau volume de cette piste seule', async () => {
    const wrapper = show()
    await wrapper.get('[data-volume="sfxVolume"] input').setValue('35')
    expect(wrapper.emitted('change')![0]).toEqual([{ sfxVolume: 35 }])
  })
})

describe('SettingsScreen : groupes', () => {
  test('les groupes de réglages', () => {
    expect(show().findAll('.settings-group-title').map((t) => t.text())).toEqual(['Son', 'Jeu', 'Affichage', 'Commandes clavier'])
  })

  test('chaque interrupteur est dans le bon groupe', () => {
    const groups = show().findAll('.settings-group')
    const keys = (i: number) => groups[i]!.findAll('[role="switch"]').map((s) => s.attributes('data-setting'))
    expect(keys(0)).toEqual([])
    expect(keys(1)).toEqual(['vibration', 'showFps'])
    expect(keys(2)).toEqual(['achievementNotices', 'reduceMotion', 'backdrop3d'])
    expect(groups[0]!.find('.settings-volumes').exists()).toBe(true)
  })
})

test('réassigner une action refuse les combinaisons et les conflits avant de sauvegarder', async () => {
  const wrapper = show()
  const button = wrapper.get('[data-binding="attack"]')
  await button.trigger('click')
  await button.trigger('keydown', { code: 'KeyF', key: 'f', ctrlKey: true })
  expect(wrapper.get('[role="status"]').text()).toContain('sans combinaison')
  await button.trigger('keydown', { code: 'KeyW', key: 'z' })
  expect(wrapper.get('[role="status"]').text()).toContain('déplacement')
  await button.trigger('keydown', { code: 'Numpad2', key: '2' })
  expect(wrapper.get('[role="status"]').text()).toContain('Compétence 2')
  expect(wrapper.emitted('change')).toBeUndefined()
  await button.trigger('keydown', { code: 'KeyF', key: 'f' })
  expect(wrapper.emitted('change')).toEqual([[{ bindings: { attack: { code: 'KeyF', label: 'F' } } }]])
  await wrapper.get('.settings-group:last-of-type .panel-back').trigger('click')
  expect(wrapper.emitted('change')?.at(-1)).toEqual([{ bindings: {} }])
})
