import { describe, expect, test } from 'vitest'
import { Vector3 } from 'three'
import { createRng, nextU32 } from '@burgle-burg/sim'
import { applyViewToCamera, createEditorCamera } from '../../client/src/editor/camera.ts'
import { EditorView } from '../../client/src/editor/view.ts'

const GRID = { width: 15, height: 9 }
const makeView = (width = 1200, height = 800) => new EditorView(GRID, { width, height })

describe('cadrage initial', () => {
  test('toute la grille tient à l’écran, centrée', () => {
    for (const [w, h] of [[1200, 800], [390, 844], [844, 390], [500, 500]] as const) {
      const view = makeView(w, h)
      for (const [x, z] of [[0, 0], [15, 0], [0, 9], [15, 9]] as const) {
        const p = view.worldToScreen(x, z)
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(w)
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.y).toBeLessThanOrEqual(h)
      }
      const middle = view.worldToScreen(7.5, 4.5)
      expect(middle.x).toBeCloseTo(w / 2)
      expect(middle.y).toBeCloseTo(h / 2)
    }
  })

  test('le zoom est limité par la largeur sur téléphone en portrait, par la hauteur sur un écran large', () => {
    expect(makeView(390, 844).zoom).toBeCloseTo((390 * 0.92) / 15)
    expect(makeView(1600, 500).zoom).toBeCloseTo((500 * 0.92) / 9)
  })
})

describe('conversions', () => {
  test('écran → monde → écran se retrouve, même après déplacement et zoom', () => {
    const view = makeView()
    view.zoomAt(2.3, 400, 300)
    view.panBy(-120, 45)
    const rng = createRng(5)
    for (let i = 0; i < 50; i++) {
      const sx = nextU32(rng) % 1200
      const sy = nextU32(rng) % 800
      const w = view.screenToWorld(sx, sy)
      const back = view.worldToScreen(w.x, w.z)
      expect(back.x).toBeCloseTo(sx, 6)
      expect(back.y).toBeCloseTo(sy, 6)
    }
  })

  test('cellAt : le centre d’une case donne cette case, les bords de la grille sont inclus', () => {
    const view = makeView()
    for (const [cx, cy] of [[0, 0], [7, 4], [14, 8], [3, 6]] as const) {
      const p = view.worldToScreen(cx + 0.5, cy + 0.5)
      expect(view.cellAt(p.x, p.y)).toEqual({ x: cx, y: cy })
    }
    const topLeft = view.worldToScreen(0.001, 0.001)
    expect(view.cellAt(topLeft.x, topLeft.y)).toEqual({ x: 0, y: 0 })
    const bottomRight = view.worldToScreen(14.999, 8.999)
    expect(view.cellAt(bottomRight.x, bottomRight.y)).toEqual({ x: 14, y: 8 })
  })

  test('cellAt : hors de la grille, null', () => {
    const view = makeView()
    for (const [x, z] of [[-0.01, 4], [15.01, 4], [7, -0.01], [7, 9.01]] as const) {
      const p = view.worldToScreen(x, z)
      expect(view.cellAt(p.x, p.y)).toBeNull()
    }
    expect(view.cellAt(0, 0)).toBeNull()
  })
})

describe('déplacement', () => {
  test('le contenu suit le doigt', () => {
    const view = makeView()
    const before = view.worldToScreen(7.5, 4.5)
    view.panBy(40, -25)
    const after = view.worldToScreen(7.5, 4.5)
    expect(after.x - before.x).toBeCloseTo(40)
    expect(after.y - before.y).toBeCloseTo(-25)
  })

  test('on ne peut pas perdre la grille : le centre reste dans la grille', () => {
    const view = makeView()
    view.panBy(1e6, 1e6)
    expect(view.center).toEqual({ x: 0, z: 0 })
    view.panBy(-1e6, -1e6)
    expect(view.center).toEqual({ x: 15, z: 9 })
  })
})

describe('zoom', () => {
  test('le point sous le doigt reste en place', () => {
    const view = makeView()
    const [sx, sy] = [300, 250]
    const before = view.screenToWorld(sx, sy)
    view.zoomAt(2, sx, sy)
    const after = view.screenToWorld(sx, sy)
    expect(after.x).toBeCloseTo(before.x, 6)
    expect(after.z).toBeCloseTo(before.z, 6)
  })

  test('zoomer multiplie l’échelle, dézoomer la divise', () => {
    const view = makeView()
    const start = view.zoom
    view.zoomAt(2, 600, 400)
    expect(view.zoom).toBeCloseTo(start * 2)
    view.zoomAt(0.5, 600, 400)
    expect(view.zoom).toBeCloseTo(start)
  })

  test('le zoom est borné (5 fois le cadrage au plus, un peu moins que le cadrage au plus bas)', () => {
    const view = makeView()
    const fit = view.fitZoom
    view.zoomAt(1000, 600, 400)
    expect(view.zoom).toBeCloseTo(fit * 5)
    view.zoomAt(1e-6, 600, 400)
    expect(view.zoom).toBeCloseTo(fit * 0.6)
  })

  test('fit remet le cadrage initial', () => {
    const view = makeView()
    view.zoomAt(3, 100, 100)
    view.panBy(200, 200)
    view.fit()
    expect(view.zoom).toBeCloseTo(view.fitZoom)
    expect(view.center).toEqual({ x: 7.5, z: 4.5 })
  })
})

describe('anchor : fixer le zoom et le point sous le doigt', () => {
  test('place le point du monde sous la position demandée, à l’échelle demandée', () => {
    const view = makeView()
    const world = { x: 4.2, z: 6.1 }
    view.anchor(world, 200, 500, view.fitZoom * 2)
    expect(view.zoom).toBeCloseTo(view.fitZoom * 2)
    const p = view.worldToScreen(world.x, world.z)
    expect(p.x).toBeCloseTo(200, 6)
    expect(p.y).toBeCloseTo(500, 6)
  })

  test('ne dépend pas de l’état précédent de la vue', () => {
    const a = makeView()
    const b = makeView()
    b.zoomAt(3, 100, 100)
    b.panBy(80, -60)
    for (const v of [a, b]) v.anchor({ x: 7, z: 4 }, 600, 400, v.fitZoom * 1.5)
    expect(b.zoom).toBeCloseTo(a.zoom, 9)
    expect(b.center.x).toBeCloseTo(a.center.x, 9)
    expect(b.center.z).toBeCloseTo(a.center.z, 9)
  })

  test('le zoom reste borné', () => {
    const view = makeView()
    view.anchor({ x: 7, z: 4 }, 600, 400, 1e9)
    expect(view.zoom).toBeCloseTo(view.maxZoom)
    view.anchor({ x: 7, z: 4 }, 600, 400, 0)
    expect(view.zoom).toBeCloseTo(view.minZoom)
  })
})

describe('changement de taille d’écran', () => {
  test('la rotation garde le niveau de zoom relatif et la grille visible', () => {
    const view = makeView(390, 844)
    view.zoomAt(2, 195, 422)
    const relative = view.zoom / view.fitZoom
    view.setViewport({ width: 844, height: 390 })
    expect(view.zoom / view.fitZoom).toBeCloseTo(relative)
    expect(view.viewport).toEqual({ width: 844, height: 390 })
  })

  test('sans zoom, la grille entière reste visible après rotation', () => {
    const view = makeView(390, 844)
    view.setViewport({ width: 844, height: 390 })
    for (const [x, z] of [[0, 0], [15, 9]] as const) {
      const p = view.worldToScreen(x, z)
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(844)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeLessThanOrEqual(390)
    }
  })
})

describe('abonnements', () => {
  test('chaque changement de vue prévient les abonnés', () => {
    const view = makeView()
    let calls = 0
    const stop = view.subscribe(() => calls++)
    view.panBy(1, 1)
    view.zoomAt(1.1, 10, 10)
    view.setViewport({ width: 500, height: 500 })
    view.fit()
    view.anchor({ x: 1, z: 1 }, 10, 10, 50)
    expect(calls).toBe(5)
    stop()
    view.panBy(1, 1)
    expect(calls).toBe(5)
  })
})

describe('caméra orthographique de dessus', () => {
  function screenOf(view: EditorView, camera: ReturnType<typeof createEditorCamera>, x: number, z: number) {
    const ndc = new Vector3(x, 0, z).project(camera)
    const { width, height } = view.viewport
    return { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height }
  }

  test('un point du monde se projette exactement où la vue le prévoit', () => {
    const view = makeView(900, 600)
    const camera = createEditorCamera(view)
    for (const [x, z] of [[0, 0], [7.5, 4.5], [15, 9], [3.2, 6.7]] as const) {
      const expected = view.worldToScreen(x, z)
      const actual = screenOf(view, camera, x, z)
      expect(actual.x).toBeCloseTo(expected.x, 3)
      expect(actual.y).toBeCloseTo(expected.y, 3)
    }
  })

  test('toujours cohérent après zoom, déplacement et changement de taille', () => {
    const view = makeView(900, 600)
    const camera = createEditorCamera(view)
    view.zoomAt(2.5, 300, 200)
    view.panBy(-80, 60)
    view.setViewport({ width: 400, height: 800 })
    applyViewToCamera(view, camera)
    const rng = createRng(11)
    for (let i = 0; i < 20; i++) {
      const x = (nextU32(rng) % 1500) / 100
      const z = (nextU32(rng) % 900) / 100
      const expected = view.worldToScreen(x, z)
      const actual = screenOf(view, camera, x, z)
      expect(actual.x).toBeCloseTo(expected.x, 3)
      expect(actual.y).toBeCloseTo(expected.y, 3)
    }
  })

  test('le haut de l’écran est le nord de la grille (z décroissant), la droite est x croissant', () => {
    const view = makeView(900, 600)
    const camera = createEditorCamera(view)
    const north = screenOf(view, camera, 7.5, 1)
    const south = screenOf(view, camera, 7.5, 8)
    expect(north.y).toBeLessThan(south.y)
    const west = screenOf(view, camera, 1, 4.5)
    const east = screenOf(view, camera, 14, 4.5)
    expect(west.x).toBeLessThan(east.x)
  })

  test('un clic sur une case projetée retombe sur cette case', () => {
    const view = makeView(900, 600)
    const camera = createEditorCamera(view)
    view.zoomAt(1.7, 450, 300)
    applyViewToCamera(view, camera)
    for (const [cx, cy] of [[6, 4], [7, 4], [8, 5]] as const) {
      const p = screenOf(view, camera, cx + 0.5, cy + 0.5)
      expect(view.cellAt(p.x, p.y)).toEqual({ x: cx, y: cy })
    }
  })
})
