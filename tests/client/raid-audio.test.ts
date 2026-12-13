import { describe, expect, test, vi } from 'vitest'
import { UNIT } from '@pylfaur/sim'
import { HEARING_FAR, HEARING_NEAR, RaidAudio, hearingGain } from '../../client/src/audio/raid-audio.ts'
import type { SoundId } from '../../client/src/audio/sound-manifest.ts'
import { SettingsStore } from '../../client/src/settings.ts'

const hero = { x: 0, y: 0 }
const tiles = (n: number) => ({ x: n * UNIT, y: 0 })

function setup(vibrate?: (p: number | number[]) => void) {
  const played: [SoundId, number | undefined][] = []
  const load = vi.fn()
  const settings = new SettingsStore(null)
  const audio = new RaidAudio({ sounds: { load, play: (id, gain) => void played.push([id, gain]) }, settings, vibrate })
  return { audio, played, load, settings }
}

describe('hearingGain', () => {
  test('plein volume près du héros, plus faible au loin, muet hors de portée', () => {
    expect(hearingGain({ kind: 'hurt' }, hero)).toBe(1)
    expect(hearingGain({ kind: 'fire', at: tiles(HEARING_NEAR) }, hero)).toBe(1)
    const middle = hearingGain({ kind: 'fire', at: tiles((HEARING_NEAR + HEARING_FAR) / 2) }, hero)
    expect(middle).toBeCloseTo(0.5)
    expect(hearingGain({ kind: 'fire', at: tiles(HEARING_FAR + 3) }, hero)).toBe(0)
  })
})

describe('RaidAudio', () => {
  test('charge les sons dès le début du raid', () => {
    expect(setup().load).toHaveBeenCalled()
  })

  test('le même son au même tick ne part qu’une fois, au volume du plus proche', () => {
    const { audio, played } = setup()
    audio.handle([{ kind: 'fire', at: tiles(5) }, { kind: 'fire', at: tiles(1) }, { kind: 'blade', at: tiles(30) }], hero)
    expect(played).toEqual([['fire', 1]])
  })

  test('une seule vibration par tick, la plus marquante', () => {
    const vibrate = vi.fn()
    const { audio } = setup(vibrate)
    audio.handle([{ kind: 'hurt' }, { kind: 'explosion', at: tiles(0) }], hero)
    expect(vibrate.mock.calls).toEqual([[[70, 40, 90]]])
  })

  test('les sons discrets ne font pas vibrer', () => {
    const vibrate = vi.fn()
    setup(vibrate).audio.handle([{ kind: 'swing' }], hero)
    expect(vibrate).not.toHaveBeenCalled()
  })

  test('le réglage « Vibrations » coupé les arrête, pas les sons', () => {
    const vibrate = vi.fn()
    const { audio, played, settings } = setup(vibrate)
    settings.set({ vibration: false })
    audio.handle([{ kind: 'hurt' }], hero)
    expect(vibrate).not.toHaveBeenCalled()
    expect(played).toHaveLength(1)
  })

  test('sans vibreur (iPhone, replay), rien ne casse', () => {
    expect(() => setup().audio.handle([{ kind: 'hurt' }], hero)).not.toThrow()
  })
})
