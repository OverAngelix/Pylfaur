import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { effectScope } from 'vue'
import { BOOT_DONE_LABEL, BOOT_LABELS, BOOT_STEPS, useBoot } from '../../client/src/boot.ts'
import type { BootOptions } from '../../client/src/boot.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function boot(options?: BootOptions) {
  const scope = effectScope()
  const result = scope.run(() => useBoot(options))!
  return { ...result, stop: () => scope.stop() }
}

describe('useBoot', () => {
  test('au départ : rien de prêt, première étape annoncée', () => {
    const b = boot()
    expect(b.progress.value).toBe(0)
    expect(b.label.value).toBe(BOOT_LABELS.session)
    expect(b.finished.value).toBe(false)
    b.stop()
  })

  test('la progression et le libellé suivent les étapes terminées', () => {
    const b = boot()
    b.complete('session')
    expect(b.progress.value).toBeCloseTo(1 / 4)
    expect(b.label.value).toBe(BOOT_LABELS.profile)
    b.complete('profile')
    expect(b.label.value).toBe(BOOT_LABELS.scene)
    b.complete('scene')
    expect(b.label.value).toBe(BOOT_LABELS.models)
    b.complete('models')
    expect(b.progress.value).toBe(1)
    expect(b.label.value).toBe(BOOT_DONE_LABEL)
    b.stop()
  })

  test('déclarer deux fois la même étape ne la compte qu’une fois, quel que soit l’ordre', () => {
    const b = boot()
    b.complete('scene')
    b.complete('scene')
    expect(b.progress.value).toBeCloseTo(1 / 4)
    expect(b.label.value).toBe(BOOT_LABELS.session)
    b.stop()
  })

  test('tout est prêt mais la durée minimale n’est pas écoulée : le splash reste', () => {
    const b = boot({ minMs: 700 })
    for (const step of BOOT_STEPS) b.complete(step)
    expect(b.finished.value).toBe(false)
    vi.advanceTimersByTime(699)
    expect(b.finished.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(b.finished.value).toBe(true)
    b.stop()
  })

  test('la durée minimale écoulée ne suffit pas : il faut toutes les étapes', () => {
    const b = boot({ minMs: 100 })
    b.complete('session')
    b.complete('profile')
    vi.advanceTimersByTime(500)
    expect(b.finished.value).toBe(false)
    b.complete('scene')
    b.complete('models')
    expect(b.finished.value).toBe(true)
    b.stop()
  })

  test('une étape qui traîne ne bloque pas le jeu : le splash se lève après la durée maximale', () => {
    const b = boot({ minMs: 100, maxMs: 5000 })
    b.complete('session')
    vi.advanceTimersByTime(4999)
    expect(b.finished.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(b.finished.value).toBe(true)
    b.stop()
  })

  test('arrêter la portée annule les minuteries', () => {
    const b = boot({ minMs: 100, maxMs: 200 })
    b.stop()
    vi.advanceTimersByTime(1000)
    expect(b.finished.value).toBe(false)
  })

  test('valeurs par défaut : 0,7 s minimum, 8 s maximum', () => {
    const b = boot()
    vi.advanceTimersByTime(7999)
    expect(b.finished.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(b.finished.value).toBe(true)
    b.stop()
  })
})
