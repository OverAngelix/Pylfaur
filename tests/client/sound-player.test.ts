import { describe, expect, test, vi } from 'vitest'
import { SoundPlayer, getSoundPlayer } from '../../client/src/audio/sound-player.ts'
import { SOUNDS } from '../../client/src/audio/sound-manifest.ts'
import { SettingsStore } from '../../client/src/settings.ts'

// jsdom n'a pas Web Audio : un contexte minimal qui note ce qui est joué.
function fakeContext(initial: 'running' | 'suspended' = 'running') {
  const started: { volume: number }[] = []
  const ended: (() => void)[] = []
  const node = () => ({ connect: (next: unknown) => next, disconnect() {} })
  const context = {
    state: initial as string,
    currentTime: 0,
    destination: node(),
    resume: vi.fn(async () => {
      context.state = 'running'
    }),
    createDynamicsCompressor: () => node(),
    createGain: () => ({ ...node(), gain: { value: 1 } }),
    createBufferSource: () => {
      let level: { gain: { value: number } } | null = null
      const source = {
        buffer: null as unknown,
        onended: null as null | (() => void),
        connect: (next: { gain: { value: number }; connect: (n: unknown) => unknown }) => (level = next) && next,
        start: () => {
          started.push({ volume: level!.gain.value })
          ended.push(() => source.onended?.())
        },
      }
      return source
    },
    decodeAudioData: async (data: ArrayBuffer) => data as unknown as AudioBuffer,
  }
  return { context, started, ended }
}

async function setup(initial?: 'running' | 'suspended', fetchFile = vi.fn(async () => new ArrayBuffer(8))) {
  const fake = fakeContext(initial)
  const settings = new SettingsStore(null)
  const player = new SoundPlayer({ settings, createContext: () => fake.context as unknown as AudioContext, fetchFile })
  await player.load()
  return { ...fake, player, settings, fetchFile }
}

describe('SoundPlayer', () => {
  test('charge chaque fichier de la table une seule fois', async () => {
    const { player, fetchFile } = await setup()
    await player.load()
    expect(fetchFile.mock.calls.map((c) => (c as unknown as [string])[0]).sort()).toEqual(Object.values(SOUNDS).map((s) => `/sounds/${s.file}`).sort())
  })

  test('joue au volume de la table, réduit par la distance', async () => {
    const { player, started } = await setup()
    player.play('hurt', 0.5)
    expect(started).toEqual([{ volume: SOUNDS.hurt.volume * 0.5 }])
  })

  test('le réglage « Son » coupé rend tout muet, tout de suite', async () => {
    const { player, started, settings } = await setup()
    settings.set({ sound: false })
    player.play('hurt')
    expect(started).toHaveLength(0)
  })

  test('le même son ne s’empile pas en quelques millisecondes', async () => {
    const { player, started, context } = await setup()
    player.play('hurt')
    player.play('hurt')
    context.currentTime = 0.5
    player.play('hurt')
    expect(started).toHaveLength(2)
  })

  test('le nombre de sons simultanés est limité, puis se libère', async () => {
    const { player, started, ended, context } = await setup()
    for (let i = 0; i < 30; i++) {
      context.currentTime = i
      player.play('hurt')
    }
    expect(started).toHaveLength(16)
    ended[0]!()
    context.currentTime = 100
    player.play('hurt')
    expect(started).toHaveLength(17)
  })

  test('muet tant qu’aucun geste n’a réveillé le son, puis le geste le réveille', async () => {
    const { player, started, context } = await setup('suspended')
    player.play('hurt')
    expect(started).toHaveLength(0)
    const stop = player.listenForGesture()
    window.dispatchEvent(new Event('pointerdown'))
    expect(context.resume).toHaveBeenCalled()
    player.play('hurt')
    expect(started).toHaveLength(1)
    stop()
    context.state = 'suspended'
    window.dispatchEvent(new Event('pointerdown'))
    expect(context.resume).toHaveBeenCalledTimes(1)
  })

  test('un fichier manquant rend seulement ce son muet', async () => {
    const fetchFile = vi.fn(async (...args: unknown[]) => {
      if (String(args[0]).endsWith('/hurt.wav')) throw new Error('404')
      return new ArrayBuffer(8)
    })
    const { player, started } = await setup(undefined, fetchFile as never)
    player.play('hurt')
    player.play('swing')
    expect(started).toHaveLength(1)
  })

  test('sans Web Audio, tout est silencieux sans erreur', async () => {
    const player = new SoundPlayer({ settings: new SettingsStore(null) })
    await player.load()
    player.unlock()
    expect(() => player.play('hurt')).not.toThrow()
    expect(getSoundPlayer()).toBe(getSoundPlayer())
  })
})
