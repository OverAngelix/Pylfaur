import { describe, expect, test } from 'vitest'
import { MAX_ZOOM, MIN_ZOOM, clampZoom, fitView, keepInside, panBy, pinch, zoomAt } from '../../client/src/talent-view.ts'

describe('vue de l’arbre', () => {
  test('ajustée : centrée, et l’arbre entier tient dans la plus petite dimension', () => {
    expect(fitView(800, 600, 500)).toEqual({ x: 400, y: 300, k: 0.6 })
    expect(fitView(400, 900, 500).k).toBeCloseTo(0.4)
  })

  test('l’échelle reste dans les bornes, même pour une zone minuscule ou énorme', () => {
    expect(fitView(50, 50, 500).k).toBe(MIN_ZOOM)
    expect(fitView(9000, 9000, 100).k).toBe(MAX_ZOOM)
    expect([clampZoom(0), clampZoom(99), clampZoom(1)]).toEqual([MIN_ZOOM, MAX_ZOOM, 1])
  })

  test('zoomer autour d’un point garde ce point sous le curseur', () => {
    const view = { x: 300, y: 200, k: 1 }
    const next = zoomAt(view, 2, 500, 350)
    expect(next.k).toBe(2)
    // Le point de l'arbre sous le curseur avant (500-300, 350-200) / 1 est le même après : (500-x) / k.
    expect((500 - next.x) / next.k).toBeCloseTo((500 - view.x) / view.k)
    expect((350 - next.y) / next.k).toBeCloseTo((350 - view.y) / view.k)
  })

  test('zoomer au-delà des bornes ne déplace plus rien', () => {
    const max = { x: 10, y: 20, k: MAX_ZOOM }
    expect(zoomAt(max, 3, 100, 100)).toEqual(max)
    const min = { x: 10, y: 20, k: MIN_ZOOM }
    expect(zoomAt(min, 0.1, 100, 100)).toEqual(min)
  })

  test('glisser décale la vue sans changer l’échelle', () => {
    expect(panBy({ x: 10, y: 10, k: 1.5 }, -4, 7)).toEqual({ x: 6, y: 17, k: 1.5 })
  })

  test('on ne perd jamais le centre de l’arbre hors de la zone', () => {
    expect(keepInside({ x: -50, y: 900, k: 1 }, 800, 600)).toEqual({ x: 0, y: 600, k: 1 })
    expect(keepInside({ x: 400, y: 300, k: 1 }, 800, 600)).toEqual({ x: 400, y: 300, k: 1 })
  })

  test('pincer : l’écartement fixe le zoom, le déplacement du milieu glisse la vue', () => {
    const view = { x: 400, y: 300, k: 1 }
    const spread = pinch([{ x: 300, y: 300 }, { x: 500, y: 300 }], [{ x: 200, y: 300 }, { x: 600, y: 300 }], view)
    expect(spread.k).toBe(2)
    // Le milieu n'a pas bougé : le point sous les doigts reste en place.
    expect((400 - spread.x) / spread.k).toBeCloseTo((400 - view.x) / view.k)

    const slide = pinch([{ x: 300, y: 300 }, { x: 500, y: 300 }], [{ x: 340, y: 330 }, { x: 540, y: 330 }], view)
    expect(slide.k).toBe(1)
    expect([slide.x, slide.y]).toEqual([440, 330])
  })

  test('deux doigts au même endroit ne font ni zoom ni erreur', () => {
    const view = { x: 1, y: 2, k: 1 }
    expect(pinch([{ x: 5, y: 5 }, { x: 5, y: 5 }], [{ x: 5, y: 5 }, { x: 5, y: 5 }], view)).toEqual(view)
  })
})
