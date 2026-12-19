import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

const {
  BACKDROP_ART, EMBER_COUNT, MenuBackdrop, beaconLevel, beamAngle, coverFit, drawEffects, emberAt, gatePulse, pickVariant, toScreen,
} = await import('../../client/src/scene/menu-backdrop.ts')
const { default: BackdropLayer } = await import('../../client/src/components/BackdropLayer.vue')

// jsdom n'a pas de contexte 2D : un faux contexte qui compte les appels de dessin suffit.
function fakeContext() {
  const calls: string[] = []
  const gradient = { addColorStop: vi.fn() }
  const handler: ProxyHandler<Record<string, unknown>> = {
    get(target, prop: string) {
      if (prop in target) return target[prop]
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient
      return (...args: unknown[]) => { calls.push(`${prop}:${args.join(',')}`) }
    },
    set(target, prop: string, value) { target[prop] = value; return true },
  }
  return { ctx: new Proxy({}, handler) as unknown as CanvasRenderingContext2D, calls }
}

let hasContext = true
let context = fakeContext()

beforeEach(() => {
  hasContext = true
  context = fakeContext()
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => (hasContext ? context.ctx : null)) as never)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('images et repères', () => {
  test.each(['wide', 'tall'] as const)('%s : image, taille et repères dans l’image', (variant) => {
    const art = BACKDROP_ART[variant]
    expect(art.src).toBe(`/backdrop/citadel-${variant}.webp`)
    expect(art.width).toBeGreaterThan(0)
    expect(art.beacons.length).toBeGreaterThanOrEqual(5)
    expect(art.searchlights).toHaveLength(2)
    for (const [x, y] of [...art.searchlights, art.gate]) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(1)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(1)
    }
  })

  test('paysage et portrait ont leurs proportions', () => {
    expect(BACKDROP_ART.wide.width).toBeGreaterThan(BACKDROP_ART.wide.height)
    expect(BACKDROP_ART.tall.width).toBeLessThan(BACKDROP_ART.tall.height)
  })

  test('l’image se choisit d’après le sens de l’écran', () => {
    expect(pickVariant(1440, 900)).toBe('wide')
    expect(pickVariant(844, 390)).toBe('wide')
    expect(pickVariant(390, 844)).toBe('tall')
    expect(pickVariant(800, 800)).toBe('wide')
  })
})

describe('recadrage', () => {
  const image = { width: 2000, height: 1000, focus: [0.5, 0.5] as const }

  test('couvre tout l’écran, sans le déformer', () => {
    expect(coverFit(image, 1000, 1000).scale).toBe(1)
    expect(coverFit(image, 1000, 250).scale).toBe(0.5)
  })

  test('le point de focus décide de ce qui reste visible', () => {
    const left = coverFit({ ...image, focus: [0, 0] }, 1000, 1000)
    const right = coverFit({ ...image, focus: [1, 0] }, 1000, 1000)
    expect(left.x).toBeCloseTo(0)
    expect(right.x).toBe(-1000)
  })

  test('un repère retombe au bon endroit de l’écran', () => {
    const cover = coverFit(image, 1000, 1000)
    expect(toScreen([0.5, 0.5], image, cover)).toEqual({ x: 500, y: 500 })
    expect(toScreen([0, 0], image, cover)).toEqual({ x: cover.x, y: cover.y })
  })
})

describe('animation', () => {
  test('les braises montent, restent dans l’écran et s’éteignent aux extrémités', () => {
    for (let i = 0; i < EMBER_COUNT; i++) {
      const start = emberAt(i, 0, 1000, 800)
      expect(start.alpha).toBeGreaterThanOrEqual(0)
      expect(start.alpha).toBeLessThanOrEqual(1)
      const later = emberAt(i, 2, 1000, 800)
      expect(later.y).not.toBe(start.y)
    }
    const heights = Array.from({ length: 20 }, (_, i) => emberAt(3, i, 1000, 800).y)
    expect(Math.min(...heights)).toBeLessThan(800)
  })

  test('ne dépend que du temps : même instant, mêmes valeurs', () => {
    const snapshot = (t: number) => [emberAt(5, t, 900, 700), beaconLevel(2, t), beamAngle(1, t), gatePulse(t)]
    const first = snapshot(7.5)
    snapshot(3)
    expect(snapshot(7.5)).toEqual(first)
  })

  test('les balises clignotent, jamais complètement éteintes', () => {
    const levels = Array.from({ length: 480 }, (_, i) => beaconLevel(0, i / 100))
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(0.18)
    expect(Math.max(...levels)).toBeCloseTo(1, 1)
    expect(beaconLevel(0, 0.5)).not.toBe(beaconLevel(3, 0.5))
  })

  test('les projecteurs balaient sans jamais viser le sol', () => {
    for (let t = 0; t < 60; t += 0.5) for (const i of [0, 1]) expect(Math.abs(beamAngle(i, t))).toBeLessThan(Math.PI / 2)
    expect(beamAngle(0, 0)).not.toBe(beamAngle(0, 5))
  })

  test('la porte pulse entre 55 % et 100 %', () => {
    const values = Array.from({ length: 200 }, (_, i) => gatePulse(i / 20))
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0.55)
    expect(Math.max(...values)).toBeLessThanOrEqual(1)
  })

  test('une image dessine chaque effet puis remet le mode de fusion', () => {
    drawEffects(context.ctx, BACKDROP_ART.wide, 1440, 900, 1, 10)
    expect(context.calls.filter((c) => c.startsWith('fill:')).length).toBeGreaterThanOrEqual(BACKDROP_ART.wide.searchlights.length)
    expect(context.calls.some((c) => c.startsWith('arc:'))).toBe(true)
    expect(context.calls.filter((c) => c.startsWith('fillRect:')).length).toBe(BACKDROP_ART.wide.beacons.length + 1)
    expect((context.ctx as unknown as { globalCompositeOperation: string }).globalCompositeOperation).toBe('source-over')
  })
})

describe('MenuBackdrop', () => {
  const frames = () => (requestAnimationFrame as unknown as ReturnType<typeof vi.fn>).mock.calls.length
  const make = (options = {}) => new MenuBackdrop(document.createElement('canvas'), { now: () => 12, ...options })

  test('dessine une image tout de suite, puis lance la boucle', () => {
    const backdrop = make()
    expect(context.calls.length).toBeGreaterThan(0)
    expect(frames()).toBe(1)
    backdrop.dispose()
  })

  test('mouvement réduit : une image fixe, aucune boucle', () => {
    const backdrop = make({ reducedMotion: true })
    expect(context.calls.length).toBeGreaterThan(0)
    expect(frames()).toBe(0)
    backdrop.dispose()
  })

  test('mouvement réduit activé en route : la boucle s’arrête, puis repart', () => {
    const backdrop = make()
    backdrop.setReducedMotion(true)
    expect(cancelAnimationFrame).toHaveBeenCalled()
    const afterStop = frames()
    backdrop.setReducedMotion(true)
    expect(frames()).toBe(afterStop)
    backdrop.setReducedMotion(false)
    expect(frames()).toBe(afterStop + 1)
    backdrop.dispose()
  })

  test('écran flou : image fixe, la boucle s’arrête ; il repart ensuite', () => {
    const backdrop = make()
    const before = frames()
    backdrop.setPaused(true)
    expect(cancelAnimationFrame).toHaveBeenCalled()
    expect(frames()).toBe(before)
    backdrop.setPaused(false)
    expect(frames()).toBe(before + 1)
    backdrop.dispose()
  })

  test('le temps passé dans un sous-menu ne décale pas la prochaine image', () => {
    let now = 0
    const backdrop = make({ now: () => now })
    const advance = () => {
      now += 1 / 16
      vi.mocked(requestAnimationFrame).mock.calls.at(-1)![0](now * 1000)
    }
    advance()
    context.calls.length = 0
    backdrop.setPaused(true)
    now += 60
    backdrop.setPaused(false)
    expect(context.calls).toHaveLength(0)
    advance()

    const expected = fakeContext()
    drawEffects(expected.ctx, BACKDROP_ART[backdrop.variant], window.innerWidth, window.innerHeight, 1, 2 / 16)
    expect(context.calls).toEqual(expected.calls)
    backdrop.dispose()
  })

  test('dispose arrête tout et peut être appelé deux fois', () => {
    const backdrop = make()
    backdrop.dispose()
    backdrop.dispose()
    const drawn = context.calls.length
    backdrop.setReducedMotion(true)
    backdrop.setPaused(true)
    expect(context.calls.length).toBe(drawn)
    expect(cancelAnimationFrame).toHaveBeenCalled()
  })

  test('sans contexte 2D : rien n’est dessiné, aucune boucle, pas d’erreur', () => {
    hasContext = false
    const backdrop = make()
    expect(context.calls).toHaveLength(0)
    expect(frames()).toBe(0)
    expect(() => backdrop.resize()).not.toThrow()
    backdrop.dispose()
  })
})

describe('BackdropLayer', () => {
  test('affiche l’image, son état flou et le canevas des effets', async () => {
    const wrapper = mount(BackdropLayer, { props: { blurred: false } })
    expect(wrapper.get('.backdrop').attributes('data-blurred')).toBe('false')
    expect(wrapper.get('img.backdrop-art').attributes('src')).toMatch(/^\/backdrop\/citadel-(wide|tall)\.webp$/)
    expect(wrapper.findAll('canvas.backdrop-fx')).toHaveLength(1)
    await wrapper.setProps({ blurred: true })
    expect(wrapper.get('.backdrop').attributes('data-blurred')).toBe('true')
    wrapper.unmount()
  })

  test('décor animé désactivé : l’image reste, sans canevas ni boucle ; réactivé : l’animation revient', async () => {
    const wrapper = mount(BackdropLayer, { props: { enabled: false } })
    expect(wrapper.find('img.backdrop-art').exists()).toBe(true)
    expect(wrapper.findAll('canvas')).toHaveLength(0)
    expect(requestAnimationFrame).not.toHaveBeenCalled()
    await wrapper.setProps({ enabled: true })
    await nextTick()
    expect(wrapper.findAll('canvas')).toHaveLength(1)
    expect(requestAnimationFrame).toHaveBeenCalled()
    await wrapper.setProps({ enabled: false })
    expect(wrapper.findAll('canvas')).toHaveLength(0)
    wrapper.unmount()
  })

  test('animations réduites : une seule image au départ, la boucle repart quand on les rétablit', async () => {
    const wrapper = mount(BackdropLayer, { props: { reducedMotion: true } })
    expect(requestAnimationFrame).not.toHaveBeenCalled()
    await wrapper.setProps({ reducedMotion: false })
    expect(requestAnimationFrame).toHaveBeenCalled()
    wrapper.unmount()
  })

  test('écran flou : pas de boucle d’animation', () => {
    const wrapper = mount(BackdropLayer, { props: { blurred: true } })
    expect(requestAnimationFrame).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  test('prévient le splash une fois, quand l’image est chargée', async () => {
    const wrapper = mount(BackdropLayer)
    expect(wrapper.emitted('ready')).toBeUndefined()
    await wrapper.get('img').trigger('load')
    await wrapper.get('img').trigger('load')
    expect(wrapper.emitted('ready')).toHaveLength(1)
    wrapper.unmount()
  })

  test('prévient aussi le splash si l’image échoue, ou si elle tarde trop', async () => {
    const failed = mount(BackdropLayer)
    await failed.get('img').trigger('error')
    expect(failed.emitted('ready')).toHaveLength(1)
    failed.unmount()

    vi.useFakeTimers()
    const slow = mount(BackdropLayer)
    vi.advanceTimersByTime(4100)
    expect(slow.emitted('ready')).toHaveLength(1)
    slow.unmount()
    vi.useRealTimers()
  })

  test('sans contexte 2D, la couche reste affichée sans erreur', () => {
    hasContext = false
    const wrapper = mount(BackdropLayer)
    expect(wrapper.find('.backdrop').exists()).toBe(true)
    expect(requestAnimationFrame).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  test('libère l’animation au démontage', () => {
    const wrapper = mount(BackdropLayer)
    wrapper.unmount()
    expect(cancelAnimationFrame).toHaveBeenCalled()
  })
})
