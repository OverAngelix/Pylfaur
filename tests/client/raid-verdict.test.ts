import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { demoRoom } from '@pylfaur/sim'

// Pas de WebGL en jsdom : on remplace seulement le moteur de rendu.
vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>()
  class FakeRenderer {
    domElement = document.createElement('canvas')
    autoClear = true
    setPixelRatio() {}
    setSize() {}
    render() {}
    clear() {}
    dispose() {}
    forceContextLoss() {}
  }
  return { ...actual, WebGLRenderer: FakeRenderer }
})

const { RaidGame } = await import('../../client/src/game/raid-game.ts')
const { SettingsStore } = await import('../../client/src/settings.ts')

type Game = InstanceType<typeof RaidGame>
type Internals = { session: { state: { status: string } }; frame: (now: number) => void; last: number; lastHurt: unknown }
const inner = (g: Game) => g as unknown as Internals

let container: HTMLElement
let game: Game | undefined

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  container = document.createElement('div')
  document.body.append(container)
})
afterEach(() => {
  game?.dispose()
  game = undefined
  container.remove()
  vi.unstubAllGlobals()
})

const text = (selector: string) => container.querySelector(selector)?.textContent
const visible = (selector: string) => container.querySelector<HTMLElement>(selector)?.hidden === false
const settled = { loot: 0, wood: 0, stone: 0, attackerDelta: -10, attackerTrophies: 90, xp: { hero: 'sword' as const, gained: 0, total: 0, levelBefore: 1, level: 1 } }

function start(options: { verify?: () => Promise<unknown>; onWatch?: () => void; onRetry?: () => void } = {}) {
  game = new RaidGame(container, {
    room: demoRoom(),
    settings: new SettingsStore(null),
    sounds: { load: () => {}, play: () => {} },
    seed: () => 5,
    exitLabel: 'Retour',
    onExit: () => {},
    verify: options.verify as never,
    onWatch: options.onWatch,
    onRetry: options.onRetry,
  })
  return game
}

// Termine le raid par une défaite, avec la cause donnée, et laisse tourner une image.
function lose(g: Game, cause: unknown, status: 'dead' | 'timeout' | 'won' = 'dead') {
  inner(g).lastHurt = cause
  inner(g).session.state.status = status
  inner(g).frame(inner(g).last + 16)
}

describe('RaidGame : écran de fin', () => {
  test('une défaite dit ce qui a arrêté le héros', () => {
    const g = start()
    lose(g, { kind: 'guardian', guardian: 'soldier' })
    expect(visible('.verdict-cause')).toBe(true)
    expect(text('.verdict-cause-text')).toBe('Vaincu par un gardien : Soldat.')
  })

  test('une victoire ne montre pas de cause', () => {
    const g = start()
    lose(g, null, 'won')
    expect(visible('.verdict-cause')).toBe(false)
  })

  test('le temps écoulé a sa phrase', () => {
    const g = start()
    lose(g, null, 'timeout')
    expect(text('.verdict-cause-text')).toContain('temps')
  })

  test('sans suites demandées, ni « Revoir » ni « Retenter » (test de son château)', async () => {
    const g = start({ verify: async () => ({ match: true, settlement: settled }) })
    lose(g, null)
    await Promise.resolve()
    await Promise.resolve()
    expect(visible('.watch-button')).toBe(false)
    expect(visible('.retry-button')).toBe(false)
  })

  test('une fois le serveur passé, « Revoir » et « Retenter ce château » apparaissent après un échec', async () => {
    const onWatch = vi.fn()
    const onRetry = vi.fn()
    const g = start({ verify: async () => ({ match: true, settlement: settled, canRetry: true }), onWatch, onRetry })
    lose(g, { kind: 'trap', trap: 'spikes' })
    expect(visible('.watch-button')).toBe(false)
    await vi.waitFor(() => expect(visible('.watch-button')).toBe(true))
    expect(visible('.retry-button')).toBe(true)
    container.querySelector<HTMLButtonElement>('.watch-button')!.click()
    container.querySelector<HTMLButtonElement>('.retry-button')!.click()
    expect(onWatch).toHaveBeenCalledTimes(1)
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  test('quand le château est indisponible après un échec, seul le replay est proposé', async () => {
    const g = start({ verify: async () => ({ match: true, settlement: settled, canRetry: false }), onWatch: () => {}, onRetry: () => {} })
    lose(g, null)
    await vi.waitFor(() => expect(visible('.watch-button')).toBe(true))
    expect(visible('.retry-button')).toBe(false)
  })

  test('après une victoire, on peut revoir mais pas retenter', async () => {
    const g = start({ verify: async () => ({ match: true, settlement: settled }), onWatch: () => {}, onRetry: () => {} })
    lose(g, null, 'won')
    await vi.waitFor(() => expect(visible('.watch-button')).toBe(true))
    expect(visible('.retry-button')).toBe(false)
  })

  test('sans règlement du serveur, aucune suite n’est proposée', async () => {
    const g = start({ verify: async () => ({ match: true }), onWatch: () => {}, onRetry: () => {} })
    lose(g, null)
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(visible('.watch-button')).toBe(false)
  })
})
