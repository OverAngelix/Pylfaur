import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS, getSettings, parseSettings, SettingsStore } from '../../client/src/settings.ts'

function memoryStorage(initial?: string) {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set('pylfaur:settings', initial)
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}

describe('parseSettings', () => {
  test('par défaut : FPS affichés, animations et décor 3D actifs', () => {
    expect(DEFAULT_SETTINGS).toEqual({ achievementNotices: true, bindings: {}, showFps: false, reduceMotion: false, backdrop3d: true, musicVolume: 80, sfxVolume: 80, vibration: true })
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS)
  })

  test('garde les valeurs valides, ignore le reste', () => {
    expect(parseSettings({ showFps: false })).toEqual({ ...DEFAULT_SETTINGS, showFps: false })
    expect(parseSettings({ reduceMotion: true, backdrop3d: false })).toEqual({ ...DEFAULT_SETTINGS, reduceMotion: true, backdrop3d: false })
    expect(parseSettings({ showFps: 'non', reduceMotion: 1, backdrop3d: null, inconnu: 1 })).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('texte')).toEqual(DEFAULT_SETTINGS)
  })

  test('les volumes sont bornés de 0 à 100 ; un ancien « Sons » coupé reste muet', () => {
    expect(parseSettings({ musicVolume: 250, sfxVolume: -3 })).toMatchObject({ musicVolume: 100, sfxVolume: 0 })
    expect(parseSettings({ musicVolume: 'fort', sfxVolume: Number.NaN })).toMatchObject({ musicVolume: 80, sfxVolume: 80 })
    expect(parseSettings({ sound: false }).sfxVolume).toBe(0)
    expect(parseSettings({ sound: false, sfxVolume: 40 }).sfxVolume).toBe(40)
  })

  test('un réglage invalide ne fait pas perdre les autres', () => {
    expect(parseSettings({ showFps: 'non', backdrop3d: false })).toEqual({ ...DEFAULT_SETTINGS, backdrop3d: false })
  })

  test('les anciens réglages enregistrés (FPS seuls) restent lus', () => {
    expect(parseSettings({ showFps: false })).toMatchObject({ showFps: false, backdrop3d: true })
  })
})

describe('SettingsStore', () => {
  test('démarre sur les valeurs par défaut', () => {
    expect(new SettingsStore(memoryStorage()).get()).toEqual(DEFAULT_SETTINGS)
  })

  test('relit ce qui a été enregistré', () => {
    expect(new SettingsStore(memoryStorage('{"showFps":false}')).get().showFps).toBe(false)
  })

  test('set enregistre et un nouveau store retrouve la valeur', () => {
    const storage = memoryStorage()
    new SettingsStore(storage).set({ showFps: false })
    expect(JSON.parse(storage.data.get('pylfaur:settings') ?? '{}')).toEqual({ ...DEFAULT_SETTINGS, showFps: false })
    expect(new SettingsStore(storage).get().showFps).toBe(false)
  })

  test('un contenu corrompu retombe sur les valeurs par défaut', () => {
    expect(new SettingsStore(memoryStorage('{pas du json')).get()).toEqual(DEFAULT_SETTINGS)
  })

  test('prévient les abonnés, jusqu’à la désinscription', () => {
    const store = new SettingsStore(memoryStorage())
    const seen: boolean[] = []
    const unsubscribe = store.subscribe((s) => seen.push(s.showFps))
    store.set({ showFps: true })
    store.set({ showFps: false })
    unsubscribe()
    store.set({ showFps: true })
    expect(seen).toEqual([true, false])
  })

  test('set d’un seul réglage garde les autres', () => {
    const store = new SettingsStore(memoryStorage())
    store.set({ backdrop3d: false })
    store.set({ reduceMotion: true })
    expect(store.get()).toEqual({ ...DEFAULT_SETTINGS, reduceMotion: true, backdrop3d: false })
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
      expect(store.get().showFps).toBe(false)
      store.set({ showFps: true })
      expect(store.get().showFps).toBe(true)
    }
  })
})

describe('getSettings', () => {
  test('renvoie toujours la même instance, partagée par tous les écrans', () => {
    expect(getSettings()).toBe(getSettings())
  })
})

test('conserve les touches de combat après rechargement et permet de les réinitialiser', () => {
  const storage = memoryStorage()
  const bindings = { attack: { code: 'KeyF', label: 'F' }, skill1: { code: 'Space', label: 'Espace' } }
  new SettingsStore(storage).set({ bindings })
  const reloaded = new SettingsStore(storage)
  expect(reloaded.get().bindings).toEqual(bindings)
  reloaded.set({ bindings: {} })
  expect(new SettingsStore(storage).get().bindings).toEqual({})
})
