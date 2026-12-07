import { describe, expect, test } from 'vitest'
import {
  InvalidReplayError, RAID_MAX_TICKS, REPLAY_VERSION, createInputRecorder, createRaid, demoRoom,
  hashState, runRaid, step,
} from '@castle-raid/sim'
import type { InputChange, RaidInput, Replay } from '@castle-raid/sim'
import { scriptedWin } from './scripts.ts'

const room = demoRoom()

function replay(inputs: InputChange[], seed = 1): Replay {
  return { version: REPLAY_VERSION, seed, inputs }
}

describe('runRaid', () => {
  test('un raid sans entrée se termine par le temps écoulé', () => {
    const r = runRaid(room, replay([]))
    expect(r.status).toBe('timeout')
    expect(r.ticks).toBe(RAID_MAX_TICKS)
  })

  test('deux exécutions du même replay donnent exactement le même résultat', () => {
    expect(runRaid(room, scriptedWin(1))).toEqual(runRaid(room, scriptedWin(1)))
  })

  test('une autre graine change le rythme des pièges, donc l’empreinte', () => {
    const hashes = new Set<number>()
    for (let seed = 0; seed < 8; seed++) hashes.add(runRaid(room, scriptedWin(seed)).hash)
    expect(hashes.size).toBeGreaterThan(1)
  })

  test('jouer pas à pas en direct donne le même résultat que rejouer d’un coup', () => {
    const script = scriptedWin(5)
    const state = createRaid(room, script.seed)
    let current: RaidInput = { mx: 0, my: 0, attack: false }
    while (state.status === 'running') {
      const change = script.inputs.find((c) => c.tick === state.tick)
      if (change) current = change
      step(room, state, current)
    }
    const replayed = runRaid(room, script)
    expect(hashState(state)).toBe(replayed.hash)
    expect(state.tick).toBe(replayed.ticks)
    expect(state.hero.hp).toBe(replayed.hp)
  })
})

describe('createInputRecorder', () => {
  test('ne garde que les changements et ignore le repos initial', () => {
    const rec = createInputRecorder()
    rec.record(0, { mx: 0, my: 0, attack: false })
    rec.record(1, { mx: 127, my: 0, attack: false })
    rec.record(2, { mx: 127, my: 0, attack: false })
    rec.record(3, { mx: 127, my: 0, attack: true })
    expect(rec.changes()).toEqual([
      { tick: 1, mx: 127, my: 0, attack: false },
      { tick: 3, mx: 127, my: 0, attack: true },
    ])
  })

  test('enregistre les valeurs normalisées, comme la simulation les voit', () => {
    const rec = createInputRecorder()
    rec.record(4, { mx: 500, my: -3.9, attack: false })
    expect(rec.changes()).toEqual([{ tick: 4, mx: 127, my: -3, attack: false }])
  })

  test('une partie enregistrée puis rejouée donne le même résultat', () => {
    const script = scriptedWin(9)
    const rec = createInputRecorder()
    const state = createRaid(room, script.seed)
    let current: RaidInput = { mx: 0, my: 0, attack: false }
    while (state.status === 'running') {
      const change = script.inputs.find((c) => c.tick === state.tick)
      if (change) current = change
      rec.record(state.tick, current)
      step(room, state, current)
    }
    const result = runRaid(room, { version: REPLAY_VERSION, seed: script.seed, inputs: rec.changes() })
    expect(result.hash).toBe(hashState(state))
  })
})

describe('validation du replay (le serveur ne fait pas confiance au client)', () => {
  const ok: InputChange = { tick: 1, mx: 0, my: 0, attack: false }

  test.each([
    ['version inconnue', { version: 99, seed: 1, inputs: [] }],
    ['graine non entière', { version: 1, seed: 1.5, inputs: [] }],
    ['graine négative', { version: 1, seed: -1, inputs: [] }],
    ['graine trop grande', { version: 1, seed: 2 ** 32, inputs: [] }],
    ['entrées absentes', { version: 1, seed: 1 }],
    ['ticks non croissants', { version: 1, seed: 1, inputs: [ok, ok] }],
    ['tick négatif', { version: 1, seed: 1, inputs: [{ ...ok, tick: -1 }] }],
    ['tick après la fin du raid', { version: 1, seed: 1, inputs: [{ ...ok, tick: RAID_MAX_TICKS }] }],
    ['axe hors bornes', { version: 1, seed: 1, inputs: [{ ...ok, mx: 128 }] }],
    ['axe non entier', { version: 1, seed: 1, inputs: [{ ...ok, my: 0.5 }] }],
    ['attaque non booléenne', { version: 1, seed: 1, inputs: [{ ...ok, attack: 1 }] }],
    ['replay nul', null],
    ['replay texte', 'raid'],
    ['replay tableau', []],
    ['graine texte', { version: 1, seed: '1', inputs: [] }],
    ['entrées en objet', { version: 1, seed: 1, inputs: {} }],
    ['entrée nulle', { version: 1, seed: 1, inputs: [null] }],
    ['entrée numérique', { version: 1, seed: 1, inputs: [3] }],
    ['tick texte', { version: 1, seed: 1, inputs: [{ ...ok, tick: '1' }] }],
    ['axe texte', { version: 1, seed: 1, inputs: [{ ...ok, mx: '5' }] }],
    ['axe absent', { version: 1, seed: 1, inputs: [{ tick: 1, my: 0, attack: false }] }],
    ['trop d’entrées', { version: 1, seed: 1, inputs: Array.from({ length: RAID_MAX_TICKS + 1 }, () => ok) }],
  ])('refuse : %s', (_name, bad) => {
    expect(() => runRaid(room, bad as unknown as Replay)).toThrow(InvalidReplayError)
  })
})
