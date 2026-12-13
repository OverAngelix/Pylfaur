import { describe, expect, test } from 'vitest'
import {
  DEFAULT_HERO, InvalidReplayError, RAID_MAX_TICKS, REPLAY_VERSION, createInputRecorder, createRaid, demoRoom,
  createReplayPlayer, hashState, runRaid, step, HERO_IDS,
} from '@pylfaur/sim'
import type { InputChange, RaidInput, Replay } from '@pylfaur/sim'
import { scriptedTrapRoute, scriptedWin } from './scripts.ts'

const room = demoRoom()

function replay(inputs: InputChange[], seed = 1): Replay {
  return { version: REPLAY_VERSION, hero: DEFAULT_HERO, seed, inputs }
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

describe('createReplayPlayer', () => {
  test('avancer tick par tick jusqu’au bout donne le résultat de runRaid, pour chaque héros', () => {
    for (const hero of HERO_IDS) {
      for (const script of [scriptedWin(3, hero), scriptedTrapRoute(3, hero)]) {
        const player = createReplayPlayer(room, script)
        while (player.state.status === 'running') player.step()
        const expected = runRaid(room, script)
        expect({ status: player.state.status, ticks: player.state.tick, hp: player.state.hero.hp, hash: hashState(player.state) }).toEqual(expected)
      }
    }
  })

  test('une fois le raid terminé, avancer ne change plus rien', () => {
    const player = createReplayPlayer(room, scriptedWin(1))
    while (player.state.status === 'running') player.step()
    const hash = hashState(player.state)
    player.step()
    expect(hashState(player.state)).toBe(hash)
  })

  test('deux lecteurs arrêtés au même tick sont dans le même état (retour en arrière)', () => {
    const script = scriptedWin(2)
    const first = createReplayPlayer(room, script)
    for (let i = 0; i < 40; i++) first.step()
    const at40 = hashState(first.state)
    for (let i = 0; i < 20; i++) first.step()
    const again = createReplayPlayer(room, script)
    for (let i = 0; i < 40; i++) again.step()
    expect(hashState(again.state)).toBe(at40)
  })

  test('refuse un replay invalide', () => {
    expect(() => createReplayPlayer(room, { ...replay([]), seed: -1 })).toThrow(InvalidReplayError)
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
    const result = runRaid(room, { version: REPLAY_VERSION, hero: DEFAULT_HERO, seed: script.seed, inputs: rec.changes() })
    expect(result.hash).toBe(hashState(state))
  })
})

describe('replay version 2 : héros et compétence', () => {
  const inputs = scriptedWin(1).inputs

  test('un replay v1 (sans héros) donne exactement le résultat du même replay v2 avec le héros par défaut', () => {
    const v1 = runRaid(room, { version: 1, seed: 1, inputs })
    const v2 = runRaid(room, { version: REPLAY_VERSION, hero: DEFAULT_HERO, seed: 1, inputs })
    expect(v1).toEqual(v2)
    expect(v2).toEqual({ status: 'won', ticks: 120, hp: 120, hash: 1191629283 })
  })

  test('la version 2 exige un héros connu', () => {
    for (const hero of [undefined, null, 'dragon', 3, '']) {
      expect(() => runRaid(room, { version: REPLAY_VERSION, hero, seed: 1, inputs } as unknown as Replay), String(hero)).toThrow(InvalidReplayError)
    }
  })

  test('la version courante est 2', () => {
    expect(REPLAY_VERSION).toBe(2)
  })

  test.each([[0], [1], [2], [3]])('compétence %i acceptée', (skill) => {
    expect(() => runRaid(room, { version: REPLAY_VERSION, hero: DEFAULT_HERO, seed: 1, inputs: [{ tick: 0, mx: 0, my: 0, attack: false, skill }] })).not.toThrow()
  })

  test.each([[4], [-1], [1.5], ['1'], [null]])('compétence %j refusée', (skill) => {
    const replay = { version: REPLAY_VERSION, hero: DEFAULT_HERO, seed: 1, inputs: [{ tick: 0, mx: 0, my: 0, attack: false, skill }] }
    expect(() => runRaid(room, replay as unknown as Replay)).toThrow(InvalidReplayError)
  })

  test('l’enregistreur n’écrit la compétence que si elle est utilisée, et la considère comme un changement', () => {
    const rec = createInputRecorder()
    rec.record(0, { mx: 0, my: 0, attack: false })
    rec.record(1, { mx: 127, my: 0, attack: false })
    rec.record(2, { mx: 127, my: 0, attack: false, skill: 2 })
    rec.record(3, { mx: 127, my: 0, attack: false, skill: 2 })
    rec.record(4, { mx: 127, my: 0, attack: false })
    expect(rec.changes()).toEqual([
      { tick: 1, mx: 127, my: 0, attack: false },
      { tick: 2, mx: 127, my: 0, attack: false, skill: 2 },
      { tick: 4, mx: 127, my: 0, attack: false },
    ])
  })

  test('une compétence hors bornes est ramenée à « aucune » par la simulation', () => {
    const rec = createInputRecorder()
    rec.record(0, { mx: 0, my: 1, attack: false, skill: 9 })
    expect(rec.changes()).toEqual([{ tick: 0, mx: 0, my: 1, attack: false }])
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
