import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { Mesh, PerspectiveCamera } from 'three'

// WebGL n'existe pas sous jsdom : on remplace seulement le moteur de rendu, la scène reste la vraie.
const renderers: { dispose: ReturnType<typeof vi.fn>; render: ReturnType<typeof vi.fn>; domElement: HTMLCanvasElement; setPixelRatio: ReturnType<typeof vi.fn> }[] = []
let webgl = true
vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>()
  class FakeRenderer {
    domElement = document.createElement('canvas')
    dispose = vi.fn()
    render = vi.fn()
    setPixelRatio = vi.fn()
    setSize = vi.fn()
    setClearColor = vi.fn()
    constructor() {
      if (!webgl) throw new Error('Error creating WebGL context.')
      renderers.push(this)
    }
  }
  return { ...actual, WebGLRenderer: FakeRenderer }
})

const { BACKDROP_COLORS, MenuBackdrop, buildBackdropScene, focusShift, placeCamera } = await import('../../client/src/scene/menu-backdrop.ts')
const { default: BackdropLayer } = await import('../../client/src/components/BackdropLayer.vue')

beforeEach(() => {
  renderers.length = 0
  webgl = true
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})
afterEach(() => vi.unstubAllGlobals())

describe('scène du décor', () => {
  test('construit un château, des arbres, des nuages, des oiseaux et du pollen', () => {
    const backdrop = buildBackdropScene()
    expect(backdrop.stats.meshes).toBeGreaterThan(80)
    expect(backdrop.stats.meshes).toBeLessThan(400)
    const colors = new Set<number>()
    backdrop.scene.traverse((o) => {
      const material = (o as Mesh).material as { color?: { getHex(): number } } | undefined
      if (material?.color) colors.add(material.color.getHex())
    })
    expect(colors.has(BACKDROP_COLORS.roofRed)).toBe(true)
    expect(colors.has(BACKDROP_COLORS.roofBlue)).toBe(true)
    expect(colors.has(BACKDROP_COLORS.grass)).toBe(true)
    backdrop.dispose()
  })

  test('la disposition est stable d’une construction à l’autre', () => {
    const positions = () => {
      const backdrop = buildBackdropScene()
      const list: number[] = []
      backdrop.scene.traverse((o) => list.push(o.position.x, o.position.z))
      backdrop.dispose()
      return list
    }
    expect(positions()).toEqual(positions())
  })

  test('update anime l’île, les nuages et le pollen', () => {
    const backdrop = buildBackdropScene()
    const snapshot = () => backdrop.scene.children.map((c) => c.position.toArray().join(','))
    backdrop.update(0)
    const before = snapshot()
    backdrop.update(10)
    expect(snapshot()).not.toEqual(before)
    backdrop.dispose()
  })

  test('update ne dépend que du temps : même instant, même image', () => {
    const backdrop = buildBackdropScene()
    backdrop.update(7.5)
    const first = backdrop.scene.children.map((c) => c.position.toArray().join(','))
    backdrop.update(3)
    backdrop.update(7.5)
    expect(backdrop.scene.children.map((c) => c.position.toArray().join(','))).toEqual(first)
    backdrop.dispose()
  })
})

describe('caméra du décor', () => {
  test('regarde toujours le château, à distance constante pendant l’orbite', () => {
    const camera = new PerspectiveCamera()
    const distances = [0, 30, 90].map((t) => {
      placeCamera(camera, t, { pointerX: 0, pointerY: 0, aspect: 16 / 9 })
      return Math.hypot(camera.position.x, camera.position.z)
    })
    expect(distances[0]).toBeCloseTo(distances[1]!, 5)
    expect(distances[0]).toBeCloseTo(distances[2]!, 5)
  })

  test('écran étroit : la caméra recule pour garder le château entier', () => {
    const wide = new PerspectiveCamera()
    const narrow = new PerspectiveCamera()
    placeCamera(wide, 0, { pointerX: 0, pointerY: 0, aspect: 16 / 9 })
    placeCamera(narrow, 0, { pointerX: 0, pointerY: 0, aspect: 9 / 19 })
    expect(Math.hypot(narrow.position.x, narrow.position.z)).toBeGreaterThan(Math.hypot(wide.position.x, wide.position.z))
  })

  test('le pointeur décale légèrement l’angle de vue', () => {
    const a = new PerspectiveCamera()
    const b = new PerspectiveCamera()
    placeCamera(a, 0, { pointerX: -1, pointerY: 0, aspect: 1.6 })
    placeCamera(b, 0, { pointerX: 1, pointerY: 0, aspect: 1.6 })
    expect(a.position.x).not.toBeCloseTo(b.position.x, 1)
  })
})

describe('cadrage selon l’interface', () => {
  test('écran large : le décor se range à gauche, plus loin quand l’écran est étroit', () => {
    const desktop = focusShift('left', 1.6, 1280)
    const phone = focusShift('left', 2.16, 844)
    expect(desktop.y).toBe(0)
    expect(desktop.x).toBeGreaterThan(0.15)
    expect(phone.x).toBeGreaterThan(desktop.x)
    expect(phone.x).toBeLessThanOrEqual(0.36)
  })

  test('portrait : le décor monte pour laisser les cartes en bas', () => {
    expect(focusShift('left', 0.46, 390)).toEqual({ x: 0, y: 0.36 })
  })

  test('connexion en haut, écrans flous au centre', () => {
    expect(focusShift('top', 1.6, 1280)).toEqual({ x: 0, y: 0.12 })
    expect(focusShift('center', 1.6, 1280)).toEqual({ x: 0, y: 0 })
  })
})

describe('MenuBackdrop', () => {
  test('crée un rendu dans le conteneur, le retire et le libère au dispose', () => {
    const container = document.createElement('div')
    const backdrop = new MenuBackdrop(container)
    expect(container.querySelectorAll('canvas')).toHaveLength(1)
    expect(renderers[0]?.render).toHaveBeenCalled()
    backdrop.dispose()
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
    expect(renderers[0]?.dispose).toHaveBeenCalledTimes(1)
    expect(cancelAnimationFrame).toHaveBeenCalled()
  })

  test('dispose peut être appelé deux fois', () => {
    const backdrop = new MenuBackdrop(document.createElement('div'))
    backdrop.dispose()
    backdrop.dispose()
    expect(renderers[0]?.dispose).toHaveBeenCalledTimes(1)
  })

  test('écran flou : image plus légère (pixel ratio 1)', () => {
    const backdrop = new MenuBackdrop(document.createElement('div'))
    backdrop.setBlurred(true)
    expect(renderers[0]?.setPixelRatio).toHaveBeenLastCalledWith(1)
    backdrop.dispose()
  })

  test('mouvement réduit : une seule image, aucune boucle d’animation', () => {
    const backdrop = new MenuBackdrop(document.createElement('div'), { reducedMotion: true })
    expect(requestAnimationFrame).not.toHaveBeenCalled()
    expect(renderers[0]?.render).toHaveBeenCalledTimes(1)
    backdrop.dispose()
  })

  test('mouvement réduit activé en route : la boucle s’arrête sur une image fixe, puis repart', () => {
    const backdrop = new MenuBackdrop(document.createElement('div'))
    const frames = (requestAnimationFrame as unknown as ReturnType<typeof vi.fn>).mock.calls.length
    backdrop.setReducedMotion(true)
    expect(cancelAnimationFrame).toHaveBeenCalled()
    expect(renderers[0]?.render).toHaveBeenCalledTimes(2)
    backdrop.setReducedMotion(true)
    expect(renderers[0]?.render).toHaveBeenCalledTimes(2)
    backdrop.setReducedMotion(false)
    expect((requestAnimationFrame as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(frames + 1)
    backdrop.dispose()
    backdrop.setReducedMotion(true)
    expect(renderers[0]?.render).toHaveBeenCalledTimes(2)
  })

  test('sans WebGL, le constructeur lève (l’appelant garde le ciel CSS)', () => {
    webgl = false
    expect(() => new MenuBackdrop(document.createElement('div'))).toThrow()
  })
})

describe('BackdropLayer', () => {
  test('affiche le ciel et l’état flou, puis libère le rendu au démontage', async () => {
    const wrapper = mount(BackdropLayer, { props: { blurred: false } })
    expect(wrapper.get('.backdrop').attributes('data-blurred')).toBe('false')
    expect(wrapper.findAll('canvas')).toHaveLength(1)
    await wrapper.setProps({ blurred: true })
    expect(wrapper.get('.backdrop').attributes('data-blurred')).toBe('true')
    wrapper.unmount()
    expect(renderers[0]?.dispose).toHaveBeenCalledTimes(1)
  })

  test('décor 3D désactivé : pas de rendu, il reste le ciel ; réactivé : le rendu revient', async () => {
    const wrapper = mount(BackdropLayer, { props: { enabled: false } })
    expect(renderers).toHaveLength(0)
    expect(wrapper.find('.backdrop').exists()).toBe(true)
    await wrapper.setProps({ enabled: true })
    expect(renderers).toHaveLength(1)
    expect(wrapper.findAll('canvas')).toHaveLength(1)
    await wrapper.setProps({ enabled: false })
    expect(renderers[0]?.dispose).toHaveBeenCalledTimes(1)
    expect(wrapper.findAll('canvas')).toHaveLength(0)
    wrapper.unmount()
    expect(renderers[0]?.dispose).toHaveBeenCalledTimes(1)
  })

  test('animations réduites : une seule image au départ, la boucle repart quand on les rétablit', async () => {
    const wrapper = mount(BackdropLayer, { props: { reducedMotion: true } })
    expect(requestAnimationFrame).not.toHaveBeenCalled()
    await wrapper.setProps({ reducedMotion: false })
    expect(requestAnimationFrame).toHaveBeenCalled()
    wrapper.unmount()
  })

  test('prévient le splash quand le décor est monté, avec ou sans rendu 3D', () => {
    const on = mount(BackdropLayer)
    expect(on.emitted('ready')).toHaveLength(1)
    const off = mount(BackdropLayer, { props: { enabled: false } })
    expect(off.emitted('ready')).toHaveLength(1)
    webgl = false
    const broken = mount(BackdropLayer)
    expect(broken.emitted('ready')).toHaveLength(1)
    for (const w of [on, off, broken]) w.unmount()
  })

  test('sans WebGL, la couche reste affichée sans erreur', () => {
    webgl = false
    const wrapper = mount(BackdropLayer)
    expect(wrapper.find('.backdrop').exists()).toBe(true)
    expect(wrapper.findAll('canvas')).toHaveLength(0)
    wrapper.unmount()
  })
})
