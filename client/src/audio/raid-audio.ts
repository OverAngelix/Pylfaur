import { UNIT } from '@pylfaur/sim'
import type { RaidEvent, RaidEventKind } from '../game/raid-events.ts'
import type { SettingsStore } from '../settings.ts'
import type { SoundOutput } from './sound-player.ts'

// En cases : plein volume jusqu'à NEAR, puis de moins en moins jusqu'au silence à FAR (à peu près le bord de l'écran).
export const HEARING_NEAR = 1.5
export const HEARING_FAR = 7

// Vibrations du téléphone, de la plus marquante à la plus discrète : une seule par tick.
const VIBRATIONS: readonly (readonly [RaidEventKind, number | number[]])[] = [
  ['defeat', 250],
  ['explosion', [70, 40, 90]],
  ['victory', [40, 60, 40, 60, 120]],
  ['hurt', 45],
]

export function hearingGain(event: RaidEvent, hero: { x: number; y: number }): number {
  if (!event.at) return 1
  const distance = Math.hypot(event.at.x - hero.x, event.at.y - hero.y) / UNIT
  return Math.max(0, Math.min(1, (HEARING_FAR - distance) / (HEARING_FAR - HEARING_NEAR)))
}

export interface RaidAudioOptions {
  sounds: SoundOutput
  settings: SettingsStore
  // Absent : pas de vibration (replay, ou navigateur qui ne sait pas, comme sur iPhone).
  vibrate?: (pattern: number | number[]) => void
}

export function browserVibrate(): ((pattern: number | number[]) => void) | undefined {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return undefined
  return (pattern) => {
    navigator.vibrate(pattern)
  }
}

// Traduit les événements d'un tick en sons et en vibrations.
export class RaidAudio {
  constructor(private readonly options: RaidAudioOptions) {
    options.sounds.load()
  }

  handle(events: readonly RaidEvent[], hero: { x: number; y: number }): void {
    if (events.length === 0) return
    // Plusieurs fois le même son au même tick : on garde le plus proche.
    const gains = new Map<RaidEventKind, number>()
    for (const event of events) {
      const gain = hearingGain(event, hero)
      if (gain > (gains.get(event.kind) ?? 0)) gains.set(event.kind, gain)
    }
    for (const [kind, gain] of gains) this.options.sounds.play(kind, gain)

    const { vibrate, settings } = this.options
    if (!vibrate || !settings.get().vibration) return
    const match = VIBRATIONS.find(([kind]) => gains.has(kind))
    if (match) vibrate(match[1] as number | number[])
  }
}
