import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { DEFAULT_SETTINGS } from '../../client/src/settings.ts'
import type { Settings } from '../../client/src/settings.ts'
import SettingsScreen from '../../client/src/screens/SettingsScreen.vue'

const show = (settings: Settings = DEFAULT_SETTINGS) => mount(SettingsScreen, { props: { settings } })
const select = (wrapper: ReturnType<typeof show>, category: string) => wrapper.get('[data-category="' + category + '"]').trigger('click')
const KEYS = ['vibration', 'showFps', 'achievementNotices', 'reduceMotion', 'backdrop3d'] as const

// Les vibrations ne sont proposées que sur un appareil tactile : les tests de base simulent un téléphone.
const stubPointer = (coarse: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: coarse && query === '(pointer: coarse)' }))
beforeEach(() => stubPointer(true))
afterEach(() => vi.unstubAllGlobals())

test('sur ordinateur, le réglage des vibrations n’est pas proposé', async () => {
  stubPointer(false)
  const wrapper = show()
  await select(wrapper, 'game')
  expect(wrapper.findAll('[role="switch"]').map((s) => s.attributes('data-setting'))).toEqual(['showFps'])
})

describe('SettingsScreen', () => {
  test('un interrupteur par réglage, avec libellé, explication et icône', async () => {
    const wrapper = show()
    const keys = []
    for (const category of ['game', 'display']) {
      await select(wrapper, category)
      for (const control of wrapper.findAll('[role="switch"]')) {
        keys.push(control.attributes('data-setting'))
        expect(control.get('.setting-label').text().length).toBeGreaterThan(3)
        expect(control.get('.setting-desc').text().length).toBeGreaterThan(10)
        expect(control.find('svg.icon').exists()).toBe(true)
      }
    }
    expect(keys).toEqual(KEYS)
  })

  test('l’état affiché suit les réglages (accessible et visuel)', async () => {
    const wrapper = show({ ...DEFAULT_SETTINGS, backdrop3d: false })
    const state = (key: string) => [wrapper.get(`[data-setting="${key}"]`).attributes('aria-checked'), wrapper.get(`[data-setting="${key}"] .switch`).attributes('data-on')]
    await select(wrapper, 'game')
    expect(state('showFps')).toEqual(['false', 'false'])
    await select(wrapper, 'display')
    expect(state('reduceMotion')).toEqual(['false', 'false'])
    expect(state('backdrop3d')).toEqual(['false', 'false'])
  })

  test.each(KEYS)('cliquer « %s » demande l’inverse de sa valeur, sans toucher aux autres', async (key) => {
    const wrapper = show()
    await select(wrapper, key === 'vibration' || key === 'showFps' ? 'game' : 'display')
    await wrapper.get(`[data-setting="${key}"]`).trigger('click')
    expect(wrapper.emitted('change')).toEqual([[{ [key]: !DEFAULT_SETTINGS[key] }]])
  })

  test('un réglage allumé s’éteint au clic suivant', async () => {
    const wrapper = show({ ...DEFAULT_SETTINGS, showFps: true })
    await select(wrapper, 'game')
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

test('sélectionne une catégorie à la fois et garde les boutons accessibles sur téléphone', async () => {
  const wrapper = show()
  expect(wrapper.findAll('.settings-category').map(button => button.attributes('aria-label'))).toEqual(['Son', 'Jeu', 'Affichage'])
  expect(wrapper.get('[aria-pressed="true"]').attributes('data-category')).toBe('sound')
  expect(wrapper.find('.settings-volumes').exists()).toBe(true)
  await select(wrapper, 'display')
  expect(wrapper.findAll('.settings-group-title').map(title => title.text())).toEqual(['Affichage'])
  expect(wrapper.get('[aria-pressed="true"]').attributes('data-category')).toBe('display')
  expect(wrapper.find('.settings-volumes').exists()).toBe(false)
  expect(wrapper.find('[data-setting="vibration"]').exists()).toBe(false)
})

test('réassigner une action refuse les combinaisons et les conflits avant de sauvegarder', async () => {
  stubPointer(false)
  const wrapper = show()
  await select(wrapper, 'keyboard')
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
