import { describe, expect, test } from 'vitest'
import { TICK_RATE, demoRoom, runRaid } from '@pylfaur/sim'
import { ReplayPlayback } from '../../client/src/game/replay-playback.ts'
import { scriptedWin } from '../sim/scripts.ts'

const room = demoRoom()
const script = scriptedWin(3)
const expected = runRaid(room, script)
const TICK_MS = 1000 / TICK_RATE
const make = () => new ReplayPlayback(room, script, expected.ticks)
// Images de 16 ms (60 par seconde) pendant `ms` millisecondes.
const run = (playback: ReplayPlayback, ms: number) => {
  for (let t = 0; t < ms; t += 16) playback.advance(16)
}

describe('ReplayPlayback', () => {
  test('lit jusqu’au bout et retrouve le résultat du serveur, puis s’arrête', () => {
    const playback = make()
    run(playback, expected.ticks * TICK_MS + 500)
    expect(playback.finished).toBe(true)
    expect(playback.playing).toBe(false)
    expect(playback.state.tick).toBe(expected.ticks)
    expect(playback.hash).toBe(expected.hash)
  })

  test('la vitesse multiplie l’avancée', () => {
    const slow = make()
    const fast = make()
    fast.speed = 4
    run(slow, 480)
    run(fast, 480)
    expect(slow.state.tick).toBeGreaterThan(0)
    expect(Math.abs(fast.state.tick - slow.state.tick * 4)).toBeLessThanOrEqual(3)
  })

  test('en pause, rien n’avance ; on repart de là', () => {
    const playback = make()
    run(playback, 300)
    playback.toggle()
    const tick = playback.state.tick
    run(playback, 1000)
    expect(playback.state.tick).toBe(tick)
    playback.toggle()
    run(playback, 300)
    expect(playback.state.tick).toBeGreaterThan(tick)
  })

  test('aller en arrière puis en avant donne le même état qu’une lecture directe', () => {
    const playback = make()
    playback.seek(60)
    const at60 = playback.hash
    playback.seek(expected.ticks)
    expect(playback.hash).toBe(expected.hash)
    playback.seek(60)
    expect(playback.state.tick).toBe(60)
    expect(playback.hash).toBe(at60)
  })

  test('la position demandée est bornée à la durée du raid', () => {
    const playback = make()
    playback.seek(-5)
    expect(playback.state.tick).toBe(0)
    playback.seek(expected.ticks + 500)
    expect(playback.state.tick).toBe(expected.ticks)
  })

  test('après la fin, « lecture » reprend au début', () => {
    const playback = make()
    playback.seek(expected.ticks)
    playback.toggle()
    expect(playback.state.tick).toBe(0)
    expect(playback.playing).toBe(true)
  })
})

describe('ReplayPlayback : événements', () => {
  test('la lecture les annonce sans changer le raid ; un saut dans le temps reste muet', () => {
    const playback = make()
    let events = 0
    for (let t = 0; t < 60_000 && !playback.finished; t += 16) playback.advance(16, (list) => (events += list.length))
    expect(events).toBeGreaterThan(0)
    expect(playback.hash).toBe(expected.hash)

    events = 0
    playback.seek(0)
    playback.seek(playback.duration)
    expect(events).toBe(0)
  })
})
