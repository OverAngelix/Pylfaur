import { afterEach, describe, expect, test, vi } from 'vitest'
import { CLEARING_COLORS, CYCLE_SECONDS, ClearingMap, TREE_COUNT, clearingFrame, clearingGeometry, drawClearing, treeSpots } from '../../client/src/scene/clearing-map.ts'
import { fakeContext, installFakeCanvas } from './fake-canvas.ts'
import { WORKSHOP, WORKSHOP_NOW } from './profile-fixture.ts'

const CYCLE_MS = CYCLE_SECONDS * 1000
const SEED = 123456789
const spots = treeSpots(SEED)
// Un instant au milieu d'un tour : le tour `cycle`, à la part `progress` de sa durée.
const at = (cycle: number, progress: number): number => (cycle + progress) * CYCLE_MS
const frame = (lumberjacks: number, cycle: number, progress: number) => clearingFrame({ lumberjacks }, spots, at(cycle, progress))
const countState = <T extends { state: string }>(items: T[], state: string) => items.filter((i) => i.state === state).length

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('disposition des arbres', () => {
  test('douze arbres dans le carré de la clairière, de taille variée, hors de la bande du bas', () => {
    expect(spots).toHaveLength(TREE_COUNT)
    for (const tree of spots) {
      expect(tree.u).toBeGreaterThan(0.05)
      expect(tree.u).toBeLessThan(0.95)
      expect(tree.v).toBeGreaterThan(0.1)
      expect(tree.v).toBeLessThan(0.85)
      expect(tree.size).toBeGreaterThanOrEqual(0.8)
      expect(tree.size).toBeLessThanOrEqual(1.1)
    }
  })

  test('propre à chaque compte : même graine, même clairière ; autre graine, autre clairière', () => {
    expect(treeSpots(SEED)).toEqual(spots)
    expect(treeSpots(SEED + 1)).not.toEqual(spots)
    expect(new Set(spots.map((s) => `${s.u.toFixed(3)},${s.v.toFixed(3)}`)).size).toBe(TREE_COUNT)
  })

  test('le carré de la clairière tient dans le canevas, centré', () => {
    for (const [w, h] of [[360, 390], [520, 560], [900, 300], [60, 60]] as const) {
      const g = clearingGeometry(w, h)
      expect(g.x).toBeGreaterThanOrEqual(0)
      expect(g.y).toBeGreaterThanOrEqual(0)
      expect(g.x + g.size).toBeLessThanOrEqual(w)
      expect(g.y + g.size).toBeLessThanOrEqual(h)
    }
  })
})

describe('bûcherons et arbres à un instant', () => {
  test('autant de bûcherons dessinés que de bûcherons au travail, jamais plus que d’arbres', () => {
    expect(frame(0, 3, 0.5).cutters).toEqual([])
    expect(frame(1, 3, 0.5).cutters).toHaveLength(1)
    expect(frame(5, 3, 0.5).cutters).toHaveLength(5)
    expect(frame(40, 3, 0.5).cutters).toHaveLength(TREE_COUNT)
  })

  test('même heure, même image', () => {
    expect(frame(4, 7, 0.37)).toEqual(frame(4, 7, 0.37))
  })

  test('un tour : marcher vers l’arbre, couper, abattre, attendre', () => {
    const actions = (progress: number) => frame(3, 5, progress).cutters.map((c) => c.action)
    expect(actions(0.02)).toEqual(['walk', 'walk', 'walk'])
    expect(actions(0.5)).toEqual(['chop', 'chop', 'chop'])
    expect(actions(0.97)).toEqual(['idle', 'idle', 'idle'])
    // Les départs sont décalés : à un même instant les bûcherons ne sont pas tous au même point du tour.
    expect(new Set(frame(5, 5, 0.3).cutters.map((c) => c.action)).size).toBeGreaterThan(1)
  })

  test('à un tour donné, deux bûcherons ne coupent jamais le même arbre', () => {
    for (const n of [2, 5, 8, 11]) {
      for (let cycle = 0; cycle < 6; cycle++) {
        const chopping = frame(n, cycle, 0.5).cutters
        expect(chopping.every((c) => c.action === 'chop')).toBe(true)
        expect(new Set(chopping.map((c) => `${c.u.toFixed(4)},${c.v.toFixed(4)}`)).size, `${n} bûcherons, tour ${cycle}`).toBe(n)
      }
    }
  })

  test('la hache n’est balancée que pendant la coupe', () => {
    const chopping = frame(2, 4, 0.5).cutters
    expect(chopping.every((c) => c.chop > 0 && c.chop < 1)).toBe(true)
    expect(frame(2, 4, 0.02).cutters.every((c) => c.chop === 0)).toBe(true)
  })

  test('le bûcheron marche de son ancien arbre au nouveau, sans sauter', () => {
    const start = frame(1, 6, 0).cutters[0]!
    const middle = frame(1, 6, 0.125).cutters[0]!
    const end = frame(1, 6, 0.3).cutters[0]!
    const between = (a: number, b: number, v: number) => v >= Math.min(a, b) - 1e-9 && v <= Math.max(a, b) + 1e-9
    expect(between(start.u, end.u, middle.u)).toBe(true)
    expect(between(start.v, end.v, middle.v)).toBe(true)
    expect([middle.u, middle.v]).not.toEqual([start.u, start.v])
  })

  test('un arbre se coupe : debout, puis il tombe, puis il reste une souche', () => {
    const rank = { standing: 0, falling: 1, stump: 2 } as const
    const felled = frame(3, 5, 0.1).trees.map((t, k) => (t.state === 'standing' && frame(3, 5, 0.99).trees[k]!.state === 'stump' ? k : -1)).filter((k) => k >= 0)
    expect(felled).toHaveLength(3)
    for (const k of felled) {
      const states = Array.from({ length: 100 }, (_, i) => frame(3, 5, i / 100).trees[k]!)
      const ranks = states.map((t) => rank[t.state])
      expect(ranks, `arbre ${k}`).toEqual([...ranks].sort((x, y) => x - y))
      expect(states.some((t) => t.state === 'falling' && t.fall > 0 && t.fall < 1)).toBe(true)
    }
    expect(countState(frame(3, 5, 0.5).trees, 'stump')).toBe(3) // ceux du tour d'avant
    expect(countState(frame(3, 5, 0.99).trees, 'stump')).toBe(6) // et ceux de ce tour
    expect(countState(frame(3, 5, 0.99).trees, 'falling')).toBe(0)
  })

  test('une souche repousse : de petite, elle grandit au début du tour suivant', () => {
    const felled = frame(3, 5, 0.97).trees.filter((t) => t.state === 'stump')
    expect(felled).toHaveLength(6)
    // Deux tours après avoir été coupés, les trois premiers sont debout mais encore petits, puis ils ont repoussé.
    const early = frame(3, 7, 0.05).trees
    expect(early.filter((t) => t.state === 'standing' && t.grow < 1).length).toBeGreaterThan(0)
    expect(early.every((t) => t.grow >= 0.4 && t.grow <= 1)).toBe(true)
    expect(frame(3, 7, 0.6).trees.every((t) => t.grow === 1)).toBe(true)
  })

  test('une souche n’est jamais sous un bûcheron qui coupe un autre arbre : les arbres visés sont debout', () => {
    for (let cycle = 0; cycle < 5; cycle++) {
      const f = frame(4, cycle, 0.4)
      expect(countState(f.trees, 'falling')).toBe(0)
      expect(countState(f.trees, 'stump')).toBe(4) // le tour d'avant : le décor tourne sans fin, même au premier tour
    }
  })
})

describe('dessin', () => {
  const draw = (lumberjacks: number, progress: number) => {
    const { ctx, calls } = fakeContext()
    drawClearing(ctx, frame(lumberjacks, 5, progress), clearingGeometry(400, 400), 400, 400, 1)
    return calls
  }
  const count = (calls: string[], prefix: string) => calls.filter((c) => c.startsWith(prefix)).length

  test('le sol, des touffes, les arbres (cimes en octogone) et les bûcherons', () => {
    const calls = draw(3, 0.5)
    expect(calls[0]).toBe('clearRect:0,0,400,400')
    expect(count(calls, 'fillRect:')).toBeGreaterThan(28)
    // 9 arbres debout × 2 octogones, 3 souches sans cime, 3 casquettes de bûcheron.
    expect(count(calls, 'closePath:')).toBe(9 * 2 + 3)
  })

  test('sans bûcheron, il n’y a que des arbres debout', () => {
    expect(count(draw(0, 0.5), 'closePath:')).toBe(TREE_COUNT * 2)
  })

  test('un arbre qui tombe pivote autour de son pied', () => {
    const falling = countState(frame(3, 5, 0.8).trees, 'falling')
    expect(falling).toBeGreaterThan(0)
    expect(count(draw(3, 0.8), 'rotate:')).toBe(falling)
    expect(count(draw(3, 0.5), 'rotate:')).toBe(0)
  })

  test('la palette est faite de couleurs fixes', () => {
    const palette = Object.values(CLEARING_COLORS)
    expect(palette.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
  })
})

describe('ClearingMap : boucle d’animation', () => {
  const setup = (options: { reducedMotion?: boolean; hasContext?: boolean } = {}) => {
    const canvas = installFakeCanvas(options.hasContext ?? true)
    let now = WORKSHOP_NOW
    const map = new ClearingMap(document.createElement('canvas'), { reducedMotion: options.reducedMotion, now: () => now })
    return { canvas, map, advance: (ms: number) => (now += ms) }
  }

  test('rien tant qu’il n’y a pas d’état ; ensuite une image et une boucle', () => {
    const { canvas, map } = setup()
    expect(canvas.context.calls).toEqual([])
    map.setWorkshop({ ...WORKSHOP, lumberjacks: 3 }, WORKSHOP_NOW)
    expect(canvas.context.calls.length).toBeGreaterThan(0)
    expect(canvas.pending()).toBe(1)
    expect(map.current?.cutters).toHaveLength(3)
  })

  test('la boucle avance le décor avec l’heure', () => {
    const { canvas, map, advance } = setup()
    map.setWorkshop({ ...WORKSHOP, lumberjacks: 2 }, WORKSHOP_NOW)
    const before = JSON.stringify(map.current)
    advance(CYCLE_MS / 4)
    canvas.run()
    expect(JSON.stringify(map.current)).not.toBe(before)
    expect(canvas.pending()).toBe(1)
  })

  test('animations réduites : image fixe, bûcherons en pleine coupe, pas de boucle', () => {
    const { canvas, map, advance } = setup({ reducedMotion: true })
    map.setWorkshop({ ...WORKSHOP, lumberjacks: 3 }, WORKSHOP_NOW)
    expect(canvas.pending()).toBe(0)
    expect(map.current?.cutters.every((c) => c.action === 'chop')).toBe(true)
    const still = JSON.stringify(map.current)
    advance(5 * CYCLE_MS)
    map.resize()
    expect(JSON.stringify(map.current)).toBe(still)
  })

  test('la clairière change avec le compte', () => {
    const { map } = setup()
    map.setWorkshop({ ...WORKSHOP, lumberjacks: 1, mine: { ...WORKSHOP.mine, seed: 1 } }, WORKSHOP_NOW)
    const first = map.current!.trees.map((t) => t.u)
    map.setWorkshop({ ...WORKSHOP, lumberjacks: 1, mine: { ...WORKSHOP.mine, seed: 2 } }, WORKSHOP_NOW)
    expect(map.current!.trees.map((t) => t.u)).not.toEqual(first)
  })

  test('libérée : plus de boucle, plus de dessin', () => {
    const { canvas, map } = setup()
    map.setWorkshop(WORKSHOP, WORKSHOP_NOW)
    map.dispose()
    expect(canvas.pending()).toBe(0)
    canvas.context.calls.length = 0
    map.setWorkshop(WORKSHOP, WORKSHOP_NOW)
    expect(canvas.context.calls).toEqual([])
  })

  test('sans contexte 2D : rien ne se dessine', () => {
    const { canvas, map } = setup({ hasContext: false })
    map.setWorkshop(WORKSHOP, WORKSHOP_NOW)
    expect(canvas.pending()).toBe(0)
    expect(map.current).toBeNull()
  })
})
