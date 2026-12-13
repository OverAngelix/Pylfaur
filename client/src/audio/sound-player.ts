import { getSettings } from '../settings.ts'
import type { SettingsStore } from '../settings.ts'
import { SOUNDS } from './sound-manifest.ts'
import type { SoundAsset, SoundId } from './sound-manifest.ts'

// Écart minimal entre deux départs du même son, en secondes : sans lui, plusieurs ticks rapprochés s'empilent.
const MIN_GAP = 0.06
const MAX_VOICES = 16

export interface SoundOutput {
  // Charge les fichiers à l'avance (sans effet s'ils le sont déjà).
  load(): void
  play(id: SoundId, gain?: number): void
}

export interface SoundPlayerOptions {
  settings: SettingsStore
  // Absent si le navigateur n'a pas Web Audio : tout devient alors silencieux.
  createContext?: () => AudioContext
  fetchFile?: (url: string) => Promise<ArrayBuffer>
  assets?: Record<SoundId, SoundAsset>
  baseUrl?: string
}

async function fetchSound(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`son introuvable : ${url}`)
  return response.arrayBuffer()
}

// Joue les fichiers de la table des sons avec Web Audio.
export class SoundPlayer implements SoundOutput {
  private context: AudioContext | null = null
  private output: AudioNode | null = null
  private readonly buffers = new Map<SoundId, AudioBuffer>()
  private readonly lastStart = new Map<SoundId, number>()
  private loading: Promise<void> | null = null
  private voices = 0

  constructor(private readonly options: SoundPlayerOptions) {}

  // Les navigateurs n'autorisent le son qu'après un geste, et l'iPhone le suspend au retour d'arrière-plan :
  // on le (ré)active à chaque geste. Renvoie de quoi arrêter d'écouter.
  listenForGesture(target: Window = window): () => void {
    const unlock = () => this.unlock()
    const events = ['pointerdown', 'touchend', 'keydown'] as const
    for (const name of events) target.addEventListener(name, unlock, true)
    return () => {
      for (const name of events) target.removeEventListener(name, unlock, true)
    }
  }

  unlock(): void {
    const context = this.ensureContext()
    if (context && context.state !== 'running') context.resume().catch(() => {})
  }

  load(): Promise<void> {
    const context = this.ensureContext()
    if (!context) return Promise.resolve()
    this.loading ??= this.loadAll(context)
    return this.loading
  }

  play(id: SoundId, gain = 1): void {
    const context = this.context
    const buffer = this.buffers.get(id)
    if (!context || !this.output || !buffer || context.state !== 'running' || !this.options.settings.get().sound) return
    const volume = (this.options.assets ?? SOUNDS)[id].volume * gain
    if (volume <= 0 || this.voices >= MAX_VOICES) return
    const now = context.currentTime
    if (now - (this.lastStart.get(id) ?? -1) < MIN_GAP) return
    this.lastStart.set(id, now)

    const source = context.createBufferSource()
    source.buffer = buffer
    const level = context.createGain()
    level.gain.value = volume
    source.connect(level).connect(this.output)
    this.voices++
    source.onended = () => {
      this.voices--
      level.disconnect()
    }
    source.start()
  }

  private ensureContext(): AudioContext | null {
    if (this.context || !this.options.createContext) return this.context
    try {
      this.context = this.options.createContext()
      // Évite la saturation quand plusieurs sons tombent ensemble.
      const compressor = this.context.createDynamicsCompressor()
      compressor.connect(this.context.destination)
      this.output = compressor
    } catch {
      this.context = null
    }
    return this.context
  }

  private async loadAll(context: AudioContext): Promise<void> {
    const assets = this.options.assets ?? SOUNDS
    const fetchFile = this.options.fetchFile ?? fetchSound
    const base = this.options.baseUrl ?? '/'
    await Promise.all(
      (Object.keys(assets) as SoundId[]).map(async (id) => {
        try {
          this.buffers.set(id, await context.decodeAudioData(await fetchFile(`${base}sounds/${assets[id].file}`)))
        } catch {
          // Un fichier manquant ou illisible rend ce son muet, sans gêner le jeu.
        }
      }),
    )
  }
}

let shared: SoundPlayer | null = null

export function getSoundPlayer(): SoundPlayer {
  shared ??= new SoundPlayer({
    settings: getSettings(),
    createContext: typeof AudioContext === 'undefined' ? undefined : () => new AudioContext(),
  })
  return shared
}
