import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { FpsCounter, FpsMeter } from '../../client/src/ui/fps.ts'

function feed(meter: FpsMeter, frameMs: number, frames: number, start = 0): number {
  let t = start
  for (let i = 0; i < frames; i++) {
    meter.frame(t)
    t += frameMs
  }
  return t
}

describe('FpsMeter', () => {
  test('rien mesuré avec moins de deux images', () => {
    const meter = new FpsMeter()
    expect(meter.fps()).toBe(0)
    meter.frame(0)
    expect(meter.fps()).toBe(0)
    expect(meter.minFps()).toBe(0)
  })

  test('60 images par seconde réguliers', () => {
    const meter = new FpsMeter()
    feed(meter, 1000 / 60, 120)
    expect(meter.fps()).toBeCloseTo(60, 0)
    expect(meter.minFps()).toBeCloseTo(60, 0)
  })

  test('un à-coup abaisse le minimum sans bouger beaucoup la moyenne', () => {
    const meter = new FpsMeter()
    let t = feed(meter, 1000 / 60, 30)
    t += 150
    feed(meter, 1000 / 60, 20, t)
    expect(meter.minFps()).toBeLessThan(8)
    expect(meter.fps()).toBeGreaterThan(30)
  })

  test('les images anciennes sortent de la fenêtre', () => {
    const meter = new FpsMeter(1000)
    const t = feed(meter, 100, 20) // 10 FPS pendant 2 s
    feed(meter, 1000 / 60, 120, t) // puis 60 FPS
    expect(meter.fps()).toBeGreaterThan(55)
    expect(meter.minFps()).toBeGreaterThan(55)
  })
})

describe('FpsCounter (jsdom)', () => {
  let root: HTMLElement
  beforeEach(() => {
    root = document.createElement('div')
    document.body.append(root)
  })
  afterEach(() => root.remove())
  const text = () => (root.querySelector('.fps') as HTMLElement).textContent

  test('caché tant qu’on ne l’affiche pas, visible sur demande', () => {
    const counter = new FpsCounter(root)
    const node = root.querySelector('.fps') as HTMLElement
    expect(node.hidden).toBe(true)
    counter.setVisible(true)
    expect(node.hidden).toBe(false)
    counter.setVisible(false)
    expect(node.hidden).toBe(true)
  })

  test('dispose retire le compteur de la page', () => {
    const counter = new FpsCounter(root)
    counter.dispose()
    expect(root.querySelector('.fps')).toBeNull()
  })

  test('affiche les FPS et le minimum', () => {
    const counter = new FpsCounter(root)
    for (let t = 0; t <= 1000; t += 1000 / 60) counter.frame(t)
    expect(text()).toMatch(/^\d+ FPS · min \d+$/)
  })

  test('le texte n’est rafraîchi que quatre fois par seconde', () => {
    const counter = new FpsCounter(root)
    counter.frame(0)
    const first = text()
    counter.frame(16)
    counter.frame(32)
    expect(text()).toBe(first)
    for (let t = 48; t <= 300; t += 16) counter.frame(t)
    expect(text()).not.toBe(first)
  })

  test('signale le retard de la simulation seulement quand il y en a', () => {
    const counter = new FpsCounter(root)
    counter.frame(0, 0)
    for (let t = 16; t <= 600; t += 16) counter.frame(t, 0)
    expect(text()).not.toContain('retard')
    for (let t = 616; t <= 1000; t += 16) counter.frame(t, 3)
    expect(text()).toContain('retard ×3')
  })
})
