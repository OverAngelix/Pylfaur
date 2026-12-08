import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS, getSettings, parseSettings, SettingsStore } from '../../client/src/settings.ts'

function memoryStorage(initial?: string) {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set('castle-raid:settings', initial)
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}

describe('parseSettings', () => {
  test('l’affichage des FPS est activé par défaut', () => {
    expect(DEFAULT_SETTINGS.showFps).toBe(true)
    expect(parseSettings(undefined)).toEqual({ showFps: true })
  })

  test('garde les valeurs valides, ignore le reste', () => {
    expect(parseSettings({ showFps: false })).toEqual({ showFps: false })
    expect(parseSettings({ showFps: 'non', inconnu: 1 })).toEqual({ showFps: true })
    expect(parseSettings(null)).toEqual({ showFps: true })
    expect(parseSettings('texte')).toEqual({ showFps: true })
  })
})

describe('SettingsStore', () => {
  test('démarre sur les valeurs par défaut', () => {
    expect(new SettingsStore(memoryStorage()).get()).toEqual({ showFps: true })
  })

  test('relit ce qui a été enregistré', () => {
    expect(new SettingsStore(memoryStorage('{"showFps":false}')).get().showFps).toBe(false)
  })

  test('set enregistre et un nouveau store retrouve la valeur', () => {
    const storage = memoryStorage()
    new SettingsStore(storage).set({ showFps: false })
    expect(JSON.parse(storage.data.get('castle-raid:settings') ?? '{}')).toEqual({ showFps: false })
    expect(new SettingsStore(storage).get().showFps).toBe(false)
  })

  test('un contenu corrompu retombe sur les valeurs par défaut', () => {
    expect(new SettingsStore(memoryStorage('{pas du json')).get()).toEqual({ showFps: true })
  })

  test('prévient les abonnés, jusqu’à la désinscription', () => {
    const store = new SettingsStore(memoryStorage())
    const seen: boolean[] = []
    const unsubscribe = store.subscribe((s) => seen.push(s.showFps))
    store.set({ showFps: false })
    store.set({ showFps: true })
    unsubscribe()
    store.set({ showFps: false })
    expect(seen).toEqual([false, true])
  })

  test('sans stockage ou avec un stockage qui échoue, les réglages restent utilisables', () => {
    const broken = {
      getItem: () => {
        throw new Error('refusé')
      },
      setItem: () => {
        throw new Error('plein')
      },
    }
    for (const storage of [null, broken]) {
      const store = new SettingsStore(storage)
      expect(store.get().showFps).toBe(true)
      store.set({ showFps: false })
      expect(store.get().showFps).toBe(false)
    }
  })
})

describe('getSettings', () => {
  test('renvoie toujours la même instance, partagée par tous les écrans', () => {
    expect(getSettings()).toBe(getSettings())
  })
})
