import { describe, expect, test } from 'vitest'
import { LABEL_MIN_ZOOM, LABEL_PX, MAX_ZOOM, MIN_ZOOM, PAN_MARGIN, clampZoom, fitView, keepInside, labelVisible, panBy, pinch, zoomAt } from '../../client/src/talent-view.ts'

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

  describe('déplacement borné par la taille de l’arbre', () => {
    const R = 500
    const box = { minX: -R, maxX: R, minY: -R, maxY: R }
    test('dézoomé, l’arbre reste entier dans la zone', () => {
      // 0,3 × 500 = 150 px de rayon : le centre reste à au moins 150 + marge des bords.
      const min = 150 + PAN_MARGIN
      expect(keepInside({ x: -50, y: 900, k: 0.3 }, 800, 600, box)).toEqual({ x: min, y: 600 - min, k: 0.3 })
      expect(keepInside({ x: 400, y: 300, k: 0.3 }, 800, 600, box)).toEqual({ x: 400, y: 300, k: 0.3 })
    })

    test('zoomé, on peut aller voir chaque bord de l’arbre', () => {
      // k = 2 : l’arbre fait 2 000 px de large pour une zone de 800 px.
      const reach = R * 2
      const farRight = keepInside({ x: 99999, y: 300, k: 2 }, 800, 600, box)
      expect(farRight.x).toBe(reach + PAN_MARGIN) // le bord gauche de l’arbre est à la marge près du bord gauche de la zone
      const farLeft = keepInside({ x: -99999, y: 300, k: 2 }, 800, 600, box)
      expect(farLeft.x).toBe(800 - reach - PAN_MARGIN)
      // Le centre peut donc sortir de la zone, bien au-delà des anciennes limites (0 à largeur).
      expect(farLeft.x).toBeLessThan(0)
      expect(farRight.x).toBeGreaterThan(800)
    })

    test('une position valide ne bouge pas, et l’échelle n’est jamais changée', () => {
      const view = { x: 200, y: -300, k: 2 }
      expect(keepInside(view, 800, 600, box)).toEqual(view)
    })

    test('l’arbre n’est pas forcément centré : ses bords réels décident', () => {
      const lopsided = { minX: -100, maxX: 900, minY: -R, maxY: R } // plus étendu à droite
      const farLeft = keepInside({ x: -99999, y: 300, k: 2 }, 800, 600, lopsided)
      expect(farLeft.x).toBe(800 - PAN_MARGIN - 900 * 2) // son bord droit (900 × 2) arrive à la marge près
      const farRight = keepInside({ x: 99999, y: 300, k: 2 }, 800, 600, lopsided)
      expect(farRight.x).toBe(PAN_MARGIN + 100 * 2) // son bord gauche (−100 × 2)
    })

    test('à l’échelle de « Tout voir », la vue centrée est déjà valide', () => {
      const fit = fitView(1060, 770, R)
      expect(keepInside(fit, 1060, 770, box)).toEqual(fit)
    })
  })

  describe('noms écrits sur l’arbre', () => {
    test('les compétences ont toujours leur nom, le centre jamais', () => {
      for (const k of [0.2, 1, 2.6]) {
        expect(labelVisible('skill', k)).toBe(true)
        expect(labelVisible('base', k)).toBe(true)
        expect(labelVisible('hub', k, true)).toBe(false)
      }
    })

    test('clés de voûte, puis notables, puis petits bonus apparaissent à mesure qu’on zoome', () => {
      expect(LABEL_MIN_ZOOM.key).toBeLessThan(LABEL_MIN_ZOOM.notable)
      expect(LABEL_MIN_ZOOM.notable).toBeLessThan(LABEL_MIN_ZOOM.small)
      expect(labelVisible('key', 0.5)).toBe(true)
      expect(labelVisible('notable', 0.5)).toBe(false)
      expect(labelVisible('notable', 1)).toBe(true)
      expect(labelVisible('small', 1)).toBe(false)
      expect(labelVisible('small', 1.5)).toBe(true)
    })

    test('un nœud choisi montre son nom même loin', () => {
      expect(labelVisible('small', 0.3, true)).toBe(true)
    })

    test('les noms restent lisibles : jamais sous 11 px à l’écran', () => {
      for (const px of Object.entries(LABEL_PX).filter(([kind]) => kind !== 'hub').map(([, v]) => v)) expect(px).toBeGreaterThanOrEqual(11)
    })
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
