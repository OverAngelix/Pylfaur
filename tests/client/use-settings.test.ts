import { afterEach, describe, expect, test } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { DEFAULT_SETTINGS, SettingsStore } from '../../client/src/settings.ts'
import { applyMotionSetting, useSettings } from '../../client/src/use-settings.ts'

const memoryStore = () => new SettingsStore({ getItem: () => null, setItem: () => undefined })

afterEach(() => document.body.classList.remove('reduce-motion'))

describe('useSettings', () => {
  test('reprend les réglages du magasin et suit leurs changements', () => {
    const store = memoryStore()
    const scope = effectScope()
    const { settings, update } = scope.run(() => useSettings(store))!
    expect(settings.value).toEqual(DEFAULT_SETTINGS)
    update({ backdrop3d: false })
    expect(settings.value.backdrop3d).toBe(false)
    store.set({ showFps: false })
    expect(settings.value).toEqual({ ...DEFAULT_SETTINGS, backdrop3d: false, showFps: false })
    scope.stop()
  })

  test('se désabonne quand la portée s’arrête', () => {
    const store = memoryStore()
    const scope = effectScope()
    const { settings } = scope.run(() => useSettings(store))!
    scope.stop()
    store.set({ showFps: false })
    expect(settings.value.showFps).toBe(true)
  })

  test('les réglages exposés sont en lecture seule', () => {
    const scope = effectScope()
    const { settings } = scope.run(() => useSettings(memoryStore()))!
    ;(settings.value as { showFps: boolean }).showFps = false
    expect(settings.value.showFps).toBe(true)
    scope.stop()
  })
})

describe('applyMotionSetting', () => {
  test('pose et retire la classe reduce-motion sur <body>', async () => {
    const store = memoryStore()
    const scope = effectScope()
    scope.run(() => applyMotionSetting(useSettings(store).settings))
    expect(document.body.classList.contains('reduce-motion')).toBe(false)
    store.set({ reduceMotion: true })
    await nextTick()
    expect(document.body.classList.contains('reduce-motion')).toBe(true)
    store.set({ reduceMotion: false })
    await nextTick()
    expect(document.body.classList.contains('reduce-motion')).toBe(false)
    scope.stop()
  })

  test('applique tout de suite un réglage déjà enregistré', () => {
    const store = memoryStore()
    store.set({ reduceMotion: true })
    const scope = effectScope()
    scope.run(() => applyMotionSetting(useSettings(store).settings))
    expect(document.body.classList.contains('reduce-motion')).toBe(true)
    scope.stop()
  })
})
