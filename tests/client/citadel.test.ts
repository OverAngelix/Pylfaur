import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, test } from 'vitest'
import { buildCitadel } from '../../client/src/scene/citadel.ts'
import { frameCitadel } from '../../client/src/scene/citadel-view.ts'

describe('Citadelle du menu', () => {
  test('la géométrie comporte du relief, des sommets fixes et des bannières animées', () => {
    const geometry = buildCitadel()
    const vertices = geometry.getAttribute('position')
    expect(vertices.count % 3).toBe(0)
    for (const name of ['position', 'normal', 'tint', 'wind']) {
      const attribute = geometry.getAttribute(name)
      expect(attribute.count).toBe(vertices.count)
      expect(attribute.array.every(Number.isFinite)).toBe(true)
    }
    const wind = geometry.getAttribute('wind').array
    expect(wind.some((value) => value > 0)).toBe(true)
    expect(wind.some((value) => value === 0)).toBe(true)
    geometry.computeBoundingBox()
    expect(geometry.boundingBox!.min.z).toBeLessThan(0)
    expect(geometry.boundingBox!.max.z).toBeGreaterThan(30)
    geometry.dispose()
  })

  test.each([
    [390, 311],
    [430, 353],
    [768, 398],
  ])('porte centrée en portrait avec un canevas de %i × %i', (width, height) => {
    const camera = new PerspectiveCamera(45)
    for (const drift of [-1.25, 0, 1.25]) {
      frameCitadel(camera, width, height, true, drift)
      camera.updateMatrixWorld()
      expect(new Vector3(0, 0, 0).project(camera).x).toBeCloseTo(0)
      expect(Math.abs(new Vector3(1, 28, -12).project(camera).x)).toBeLessThan(0.01)
    }
  })

  test('la rotation du téléphone replace la porte dans la partie droite en paysage', () => {
    const camera = new PerspectiveCamera(45)
    for (const portrait of [true, false, true]) {
      frameCitadel(camera, portrait ? 390 : 844, portrait ? 311 : 338, portrait)
      camera.updateMatrixWorld()
      const gate = new Vector3(0, 0, 0).project(camera)
      expect(gate.x).toBeCloseTo(portrait ? 0 : 0.47)
      expect(Math.abs(gate.y)).toBeLessThan(1)
      expect(Math.abs(new Vector3(1, 29, -12).project(camera).y)).toBeLessThan(1)
    }
  })
})
