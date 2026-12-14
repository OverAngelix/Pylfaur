import { getSettings } from '../settings.ts'
import type { SettingsStore } from '../settings.ts'
import { MUSIC, SOUNDS } from './sound-manifest.ts'
import type { SoundAsset, SoundId } from './sound-manifest.ts'

// Écart minimal entre deux départs du même son, en secondes : sans lui, plusieurs ticks rapprochés s'empilent.
const MIN_GAP = 0.06
const MAX_VOICES = 16
// Volume (0 à 100) → gain. La courbe suit mieux l'oreille ; à 80, le niveau prévu, avec un peu de marge au-dessus.
export function volumeGain(volume: number): number {
  return (volume / 80) ** 2
}
// Fondus de la musique, en secondes.
const FADE_IN = 1.2
const FADE_OUT = 0.4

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
  // Les deux pistes : bruitages (à travers le compresseur) et musique.
  private output: GainNode | null = null
  private musicBus: GainNode | null = null
  private readonly buffers = new Map<SoundId, AudioBuffer>()
  private readonly lastStart = new Map<SoundId, number>()
  private loading: Promise<void> | null = null
  private voices = 0
  private musicWanted = false
  private music: { source: AudioBufferSourceNode; level: GainNode } | null = null
  private musicBuffer: Promise<AudioBuffer | null> | null = null

  constructor(private readonly options: SoundPlayerOptions) {
    options.settings.subscribe(() => {
      this.applyVolumes()
      this.syncMusic()
    })
  }

  // Les navigateurs n'autorisent le son qu'après un geste, et l'iPhone le suspend au retour d'arrière-plan :
  // on le (ré)active à chaque geste. Renvoie de quoi arrêter d'écouter.
  listenForGesture(target: Window = window): () => void {
    const unlock = () => this.unlock()
    const events = ['pointerdown', 'touchend', 'keydown'] as const
    for (const name of events) target.addEventListener(name, unlock, true)
    // Onglet caché : tout se tait, la musique comprise.
    const visibility = () => {
      if (target.document.hidden) this.context?.suspend().catch(() => {})
      else this.unlock()
    }
    target.document.addEventListener('visibilitychange', visibility)
    return () => {
      for (const name of events) target.removeEventListener(name, unlock, true)
      target.document.removeEventListener('visibilitychange', visibility)
    }
  }

  unlock(): void {
    const context = this.ensureContext()
    if (!context) return
    void this.load()
    if (context.state === 'running') this.syncMusic()
    else context.resume().then(() => this.syncMusic()).catch(() => {})
  }

  // La musique est demandée dans les menus et l'éditeur, coupée pendant un raid ou un replay.
  setMusic(wanted: boolean): void {
    this.musicWanted = wanted
    this.syncMusic()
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
    if (!context || !this.output || !buffer || context.state !== 'running' || this.options.settings.get().sfxVolume === 0) return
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

  private applyVolumes(): void {
    const { sfxVolume, musicVolume } = this.options.settings.get()
    if (this.output) this.output.gain.value = volumeGain(sfxVolume)
    if (this.musicBus) this.musicBus.gain.value = volumeGain(musicVolume)
  }

  private shouldPlayMusic(): boolean {
    return this.musicWanted && this.options.settings.get().musicVolume > 0 && this.context?.state === 'running'
  }

  private syncMusic(): void {
    if (!this.shouldPlayMusic()) {
      this.stopMusic()
      return
    }
    if (this.music) return
    const context = this.context as AudioContext
    this.musicBuffer ??= this.loadFile(context, MUSIC.file)
    void this.musicBuffer.then((buffer) => {
      // Entre-temps, on a pu entrer en raid ou couper la musique, ou un autre appel l'a déjà lancée.
      if (!buffer || this.music || !this.musicBus || !this.shouldPlayMusic()) return
      const source = context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const level = context.createGain()
      level.gain.setValueAtTime(0, context.currentTime)
      level.gain.linearRampToValueAtTime(MUSIC.volume, context.currentTime + FADE_IN)
      source.connect(level).connect(this.musicBus)
      source.start()
      this.music = { source, level }
    })
  }

  private stopMusic(): void {
    if (!this.music || !this.context) return
    const { source, level } = this.music
    this.music = null
    const end = this.context.currentTime + FADE_OUT
    level.gain.setValueAtTime(level.gain.value, this.context.currentTime)
    level.gain.linearRampToValueAtTime(0, end)
    source.stop(end)
  }

  private async loadFile(context: AudioContext, file: string): Promise<AudioBuffer | null> {
    const fetchFile = this.options.fetchFile ?? fetchSound
    try {
      return await context.decodeAudioData(await fetchFile(`${this.options.baseUrl ?? '/'}sounds/${file}`))
    } catch {
      // Un fichier manquant ou illisible rend ce son muet, sans gêner le jeu.
      return null
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.context || !this.options.createContext) return this.context
    try {
      this.context = this.options.createContext()
      // Évite la saturation quand plusieurs sons tombent ensemble ; la musique n'y passe pas, pour ne pas être écrasée par eux.
      const compressor = this.context.createDynamicsCompressor()
      compressor.connect(this.context.destination)
      this.output = this.context.createGain()
      this.output.connect(compressor)
      this.musicBus = this.context.createGain()
      this.musicBus.connect(this.context.destination)
      this.applyVolumes()
    } catch {
      this.context = null
    }
    return this.context
  }

  private async loadAll(context: AudioContext): Promise<void> {
    const assets = this.options.assets ?? SOUNDS
    await Promise.all(
      (Object.keys(assets) as SoundId[]).map(async (id) => {
        const buffer = await this.loadFile(context, assets[id].file)
        if (buffer) this.buffers.set(id, buffer)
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
