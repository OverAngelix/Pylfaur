import { parseBindings, type Bindings } from './input/bindings.ts'

// Réglages du joueur, conservés dans le navigateur ; l'écran Réglages les modifie avec `set`.
export interface Settings {
  achievementNotices: boolean
  bindings: Bindings
  // Compteur d'images par seconde dans le raid (coupé par défaut : c'est un outil de diagnostic).
  showFps: boolean
  // Coupe les animations de l'interface et fige le décor, en plus du réglage du système.
  reduceMotion: boolean
  // Décor 3D animé derrière les menus ; coupé, il ne reste que le ciel en dégradé (économise la batterie).
  backdrop3d: boolean
  // Volumes de 0 (coupé) à 100 : la musique des menus, et les bruitages (raids, replays, menus).
  musicVolume: number
  sfxVolume: number
  // Vibrations du téléphone pendant un raid.
  vibration: boolean
}

export const DEFAULT_SETTINGS: Readonly<Settings> = { achievementNotices: true, bindings: {}, showFps: false, reduceMotion: false, backdrop3d: true, musicVolume: 80, sfxVolume: 80, vibration: true }

const STORAGE_KEY = 'pylfaur:settings'

type Store = Pick<Storage, 'getItem' | 'setItem'>

// Lit les réglages d'une donnée quelconque : champs inconnus ignorés, valeurs invalides remplacées par le défaut.
export function parseSettings(raw: unknown): Settings {
  const settings: Settings = { ...DEFAULT_SETTINGS }
  if (typeof raw !== 'object' || raw === null) return settings
  const record = raw as Record<string, unknown>
  const target = settings as unknown as Record<string, boolean | number>
  for (const [key, fallback] of Object.entries(DEFAULT_SETTINGS)) {
    const value = record[key]
    if (typeof fallback === 'boolean') {
      if (typeof value === 'boolean') target[key] = value
    } else if (typeof fallback === 'number' && typeof value === 'number' && Number.isFinite(value)) target[key] = Math.round(Math.min(100, Math.max(0, value)))
  }
  settings.bindings = parseBindings(record.bindings)
  // Ancien interrupteur « Sons » coupé : le volume des effets reste à zéro.
  if (record.sound === false && record.sfxVolume === undefined) settings.sfxVolume = 0
  return settings
}

// L'accès au stockage peut échouer (navigation privée, stockage plein) : on joue alors avec les réglages en mémoire.
function browserStorage(): Store | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export class SettingsStore {
  private current: Settings
  private readonly listeners = new Set<(settings: Readonly<Settings>) => void>()

  constructor(private readonly storage: Store | null = browserStorage()) {
    this.current = parseSettings(this.read())
  }

  get(): Readonly<Settings> {
    return this.current
  }

  set(patch: Partial<Settings>): void {
    this.current = parseSettings({ ...this.current, ...patch })
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.current))
    } catch {
      // pas grave : le réglage reste valable jusqu'au rechargement
    }
    for (const listener of this.listeners) listener(this.current)
  }

  subscribe(listener: (settings: Readonly<Settings>) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private read(): unknown {
    try {
      const text = this.storage?.getItem(STORAGE_KEY)
      return text ? JSON.parse(text) : null
    } catch {
      return null
    }
  }
}

let shared: SettingsStore | null = null

// Réglages communs à tous les écrans : une seule instance, créée au premier besoin.
export function getSettings(): SettingsStore {
  shared ??= new SettingsStore()
  return shared
}
