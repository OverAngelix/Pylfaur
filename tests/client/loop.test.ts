import { describe, expect, test } from 'vitest'
import { TICK_RATE } from '@castle-raid/sim'
import { FixedStepClock } from '../../client/src/game/loop.ts'

const STEP = 1000 / TICK_RATE

describe('FixedStepClock', () => {
  test('pas assez de temps écoulé : aucun pas, interpolation partielle', () => {
    const clock = new FixedStepClock(STEP)
    const { steps, alpha } = clock.advance(STEP / 2)
    expect(steps).toBe(0)
    expect(alpha).toBeCloseTo(0.5)
  })

  test('un pas exact par intervalle', () => {
    const clock = new FixedStepClock(STEP)
    expect(clock.advance(STEP).steps).toBe(1)
    expect(clock.advance(STEP).steps).toBe(1)
  })

  test('le reste s’accumule d’une image à l’autre', () => {
    const clock = new FixedStepClock(STEP)
    let total = 0
    for (let i = 0; i < 31; i++) total += clock.advance(10).steps
    expect(total).toBe(9) // 310 ms à 33,33 ms par pas
  })

  test('un écran à 144 Hz et un à 30 Hz jouent le même nombre de pas sur une seconde', () => {
    const count = (frameMs: number) => {
      const clock = new FixedStepClock(STEP)
      let steps = 0
      for (let t = 0; t < 1000; t += frameMs) steps += clock.advance(frameMs).steps
      return steps
    }
    expect(Math.abs(count(1000 / 144) - TICK_RATE)).toBeLessThanOrEqual(1)
    expect(Math.abs(count(1000 / 30) - TICK_RATE)).toBeLessThanOrEqual(1)
  })

  test('après une longue pause, le retard est abandonné au lieu de provoquer une rafale', () => {
    const clock = new FixedStepClock(STEP, 5)
    expect(clock.advance(10_000).steps).toBe(5)
    expect(clock.advance(STEP).steps).toBe(1)
  })

  test('un temps négatif est ignoré, et reset vide le retard', () => {
    const clock = new FixedStepClock(STEP)
    expect(clock.advance(-50).steps).toBe(0)
    clock.advance(STEP * 0.9)
    clock.reset()
    expect(clock.advance(STEP * 0.2).steps).toBe(0)
  })

  test('compte les fois où le retard est abandonné, et reset remet le compte à zéro', () => {
    const clock = new FixedStepClock(STEP, 5)
    expect(clock.slowFrames).toBe(0)
    clock.advance(STEP)
    expect(clock.slowFrames).toBe(0)
    clock.advance(10_000)
    clock.advance(10_000)
    expect(clock.slowFrames).toBe(2)
    clock.reset()
    expect(clock.slowFrames).toBe(0)
  })
})
