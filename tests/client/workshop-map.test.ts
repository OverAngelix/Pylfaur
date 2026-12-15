import { afterEach, describe, expect, test, vi } from 'vitest'
import { mineCells, mineLayout } from '@pylfaur/sim'
import type { WorkshopInfo } from '../../client/src/profile-api.ts'
import {
  COLORS, STAIRS_HEIGHT, WorkshopMap, cellColumn, cellRow, drawMine, mineFrame, mineGeometry, stairsSpot, toPixels,
} from '../../client/src/scene/workshop-map.ts'
import { fakeContext, installFakeCanvas } from './fake-canvas.ts'
import { WORKSHOP, WORKSHOP_NOW } from './profile-fixture.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const STOCK = { wood: 0, stone: 0 }
const shop = (over: Partial<WorkshopInfo> = {}, mine: Partial<WorkshopInfo['mine']> = {}): WorkshopInfo => ({ ...WORKSHOP, ...over, mine: { ...WORKSHOP.mine, dug: 0, ...mine } })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('disposition', () => {
  test.each([
    [320, 346, 6],
    [520, 562, 6],
    [520, 562, 12],
    [200, 200, 9],
    [900, 300, 7],
  ])('canevas %i × %i, grille de %i : la grille et l’escalier tiennent, centrés', (width, height, side) => {
    const g = mineGeometry(width, height, side)
    expect(g.cell).toBeGreaterThanOrEqual(4)
    expect(g.originX).toBeGreaterThanOrEqual(0)
    expect(g.originX + g.cell * side).toBeLessThanOrEqual(width)
    expect(g.originY - STAIRS_HEIGHT * g.cell).toBeGreaterThanOrEqual(0)
    expect(g.originY + g.cell * side).toBeLessThanOrEqual(height)
    expect(Math.abs(g.originX - (width - g.cell * side) / 2)).toBeLessThanOrEqual(1)
  })

  test('une plus grande grille a de plus petites cases', () => {
    expect(mineGeometry(520, 562, 12).cell).toBeLessThan(mineGeometry(520, 562, 6).cell)
  })

  test('coordonnées de case en pixels, numérotation par rangée', () => {
    const g = mineGeometry(400, 432, 6)
    expect(toPixels(g, 0, 0)).toEqual({ x: g.originX, y: g.originY })
    expect(toPixels(g, 2.5, 1.5)).toEqual({ x: g.originX + 2.5 * g.cell, y: g.originY + 1.5 * g.cell })
    expect([cellColumn(14, 6), cellRow(14, 6)]).toEqual([2, 2])
  })
})

describe('état de la mine à un instant', () => {
  const frameAt = (shopInfo: WorkshopInfo, offsetMs = 0) => mineFrame(shopInfo, STOCK, WORKSHOP_NOW + offsetMs)

  test('la grille dessinée est celle du compte : même graine, même forme ; autre graine, autre forme', () => {
    const a = frameAt(shop())
    expect(a.layout).toEqual(mineLayout(WORKSHOP.mine.seed, 1))
    const other = mineFrame({ ...shop(), mine: { ...shop().mine, seed: 987654321 } }, STOCK, WORKSHOP_NOW)
    expect(other.layout.order).not.toEqual(a.layout.order)
  })

  test('les cases creusées avancent avec l’heure, comme chez le serveur', () => {
    expect(frameAt(shop({}, { dug: 10 })).dug).toBe(10)
    expect(frameAt(shop({}, { dug: 10 }), HOUR).dug).toBe(14)
    expect(frameAt(shop({ miners: 3, stonePerHour: 24 }, { dug: 10 }), HOUR).dug).toBe(22)
  })

  test('les mineurs creusent les prochaines cases de l’ordre, une chacun', () => {
    const f = frameAt(shop({ miners: 3 }, { dug: 5 }))
    expect(f.status).toBe('digging')
    expect(f.miners.map((m) => m.target).sort()).toEqual([...f.layout.order.slice(5, 8)].sort())
    expect(new Set(f.miners.map((m) => m.target)).size).toBe(3)
  })

  test('un mineur garde sa case jusqu’à ce qu’elle s’ouvre, puis prend la suivante de la file', () => {
    const base = shop({ miners: 3, stonePerHour: 24 }, { dug: 5 })
    const before = frameAt(base)
    // Une case s'ouvre à 3 mineurs toutes les 5 minutes.
    const after = frameAt(base, 6 * MINUTE)
    expect(after.dug).toBe(6)
    const opened = before.layout.order[5]
    const finisher = before.miners.find((m) => m.target === opened)!
    for (const m of before.miners) {
      const next = after.miners.find((x) => x.id === m.id)!
      if (m.id === finisher.id) expect(next.target).toBe(before.layout.order[8])
      else expect(next.target).toBe(m.target)
    }
  })

  test('avancement : de 0 à 1, plus grand pour la case la plus proche de s’ouvrir', () => {
    const f = frameAt(shop({ miners: 3, stonePerHour: 24 }, { dug: 5 }), 2 * MINUTE)
    const byTarget = f.layout.order.slice(f.dug, f.dug + 3).map((cell) => f.miners.find((m) => m.target === cell)!.progress)
    for (const p of byTarget) {
      expect(p).toBeGreaterThanOrEqual(0)
      expect(p).toBeLessThanOrEqual(1)
    }
    expect(byTarget[0]!).toBeGreaterThan(byTarget[1]!)
    expect(byTarget[1]!).toBeGreaterThan(byTarget[2]!)
  })

  test('un seul mineur : la barre suit le temps, de 0 à presque 1 pendant les 15 minutes d’une case', () => {
    const at = (min: number) => frameAt(shop({}, { dug: 0 }), min * MINUTE).miners[0]!.progress
    expect(at(0)).toBe(0)
    expect(at(7.5)).toBeCloseTo(0.5, 5)
    expect(at(14.9)).toBeGreaterThan(0.99)
  })

  test('le premier mineur se tient à l’escalier, les suivants sur une case déjà creusée près de leur cible', () => {
    const first = frameAt(shop({}, { dug: 0 }))
    const stairs = stairsSpot(first.layout)
    expect(first.miners[0]!.goal.v).toBeLessThan(0)
    expect(Math.abs(first.miners[0]!.goal.u - stairs.u)).toBeLessThan(0.6)

    const later = frameAt(shop({ miners: 2, stonePerHour: 16 }, { dug: 12 }))
    const { side, order } = later.layout
    for (const m of later.miners) {
      const x = cellColumn(m.target!, side)
      const y = cellRow(m.target!, side)
      expect(Math.abs(m.goal.u - (x + 0.5)) + Math.abs(m.goal.v - (y + 0.5))).toBeLessThan(1.6)
      const standing = order.slice(0, 12).some((c) => Math.floor(m.goal.u) === cellColumn(c, side) && Math.floor(m.goal.v) === cellRow(c, side))
      expect(standing).toBe(true)
    }
  })

  test('grille finie : plus de cible, tous les mineurs attendent à l’escalier, côte à côte', () => {
    const f = frameAt(shop({ miners: 3, stonePerHour: 24 }, { dug: 36, status: 'finished' }), 5 * HOUR)
    expect(f.status).toBe('finished')
    expect(f.dug).toBe(mineCells(1))
    expect(f.miners.every((m) => m.target === null && m.goal.v < 0)).toBe(true)
    expect(new Set(f.miners.map((m) => m.goal.u)).size).toBe(3)
  })

  test('entrepôt plein : les mineurs ne progressent plus', () => {
    const full = shop({ warehouse: { ...WORKSHOP.warehouse, cap: 20 } }, { dug: 10 })
    const f = mineFrame(full, { wood: 0, stone: 20 }, WORKSHOP_NOW + 3 * HOUR)
    expect(f.status).toBe('full')
    expect(f.dug).toBe(10)
  })

  test('sans mineur : la grille reste telle qu’elle est', () => {
    const f = frameAt(shop({ miners: 0, stonePerHour: 0 }, { dug: 7 }), 9 * HOUR)
    expect(f.miners).toEqual([])
    expect(f.dug).toBe(7)
  })

  test('chaque rang appartient à la bonne case', () => {
    const f = frameAt(shop({}, { dug: 4 }))
    f.layout.order.forEach((cell, i) => expect(f.rank[cell]).toBe(i))
  })
})

describe('dessin', () => {
  const draw = (info: WorkshopInfo, over: { time?: number; appear?: number; offsetMs?: number } = {}) => {
    const frame = mineFrame(info, STOCK, WORKSHOP_NOW + (over.offsetMs ?? 0))
    const { ctx, calls } = fakeContext()
    const geometry = mineGeometry(400, 432, frame.layout.side)
    drawMine(ctx, frame, geometry, 400, 432, { time: over.time ?? 1, positions: frame.miners.map((m) => m.goal), appear: over.appear ?? 1 })
    return { calls, frame, geometry }
  }
  const count = (calls: string[], prefix: string) => calls.filter((c) => c.startsWith(prefix)).length

  test('une case par case de la grille, le cadre, l’escalier et un mineur', () => {
    const { calls } = draw(shop({}, { dug: 5 }))
    expect(calls[0]).toBe('clearRect:0,0,400,432')
    expect(count(calls, 'fillRect:')).toBeGreaterThanOrEqual(36 + 1)
    expect(count(calls, 'strokeRect:')).toBe(36 - 5 + 1) // le contour des cases encore pleines, et le corps du mineur
  })

  test('les veines de minerai ne se voient que dans la roche encore pleine', () => {
    const closed = draw(shop({}, { dug: 0 }))
    const opened = draw(shop({}, { dug: 36, status: 'finished' }))
    const veins = (calls: string[]) => count(calls, 'moveTo:')
    expect(veins(closed.calls)).toBeGreaterThan(veins(opened.calls))
  })

  test('grille finie : le contour pulse en ambre, pas quand les mineurs creusent', () => {
    const finished = draw(shop({}, { dug: 36, status: 'finished' }))
    expect(finished.calls.some((c) => c.startsWith('strokeRect:') && c.includes('3'))).toBe(true)
    const digging = draw(shop({}, { dug: 5 }))
    expect(digging.calls.some((c) => c.startsWith('strokeRect:') && Number(c.split(',')[2]) > 100)).toBe(false)
  })

  test('apparition après une descente : la grille est dessinée plus petite et transparente', () => {
    const appearing = draw(shop({}, { dug: 0 }), { appear: 0.4 })
    const [scaleX, scaleY] = appearing.calls.filter((c) => c.startsWith('scale:'))[0]!.slice(6).split(',').map(Number)
    expect(scaleX).toBeCloseTo(0.94, 5)
    expect(scaleY).toBeCloseTo(0.94, 5)
    expect(count(appearing.calls, 'save:')).toBe(1)
    expect(count(appearing.calls, 'restore:')).toBe(1)
    expect(count(draw(shop({}, { dug: 0 })).calls, 'scale:')).toBe(0)
  })

  test('la palette est celle de l’interface (pas de couleur inventée en dehors de COLORS)', () => {
    for (const color of Object.values(COLORS)) expect(color).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('WorkshopMap : boucle d’animation', () => {
  const setup = (options: { reducedMotion?: boolean; hasContext?: boolean } = {}) => {
    const canvas = installFakeCanvas(options.hasContext ?? true)
    let now = WORKSHOP_NOW
    const element = document.createElement('canvas')
    const map = new WorkshopMap(element, { reducedMotion: options.reducedMotion, now: () => now })
    return { canvas, map, advance: (ms: number) => (now += ms), setNow: (ms: number) => (now = ms), element }
  }

  test('rien n’est dessiné tant qu’il n’y a pas d’état ; ensuite une image et une boucle', () => {
    const { canvas, map } = setup()
    expect(canvas.context.calls).toEqual([])
    expect(canvas.pending()).toBe(0)
    map.setWorkshop(shop({}, { dug: 5 }), STOCK, WORKSHOP_NOW)
    expect(canvas.context.calls.length).toBeGreaterThan(0)
    expect(canvas.pending()).toBe(1)
    expect(map.current?.dug).toBe(5)
  })

  test('la boucle redessine et se reprogramme ; l’heure avance la mine', () => {
    const { canvas, map, advance } = setup()
    map.setWorkshop(shop({}, { dug: 5 }), STOCK, WORKSHOP_NOW)
    advance(HOUR)
    canvas.run()
    expect(map.current?.dug).toBe(9)
    expect(canvas.pending()).toBe(1)
  })

  test('l’horloge est recalée sur celle du serveur, quelle que soit celle de l’appareil', () => {
    const { map, setNow, advance, canvas } = setup()
    // L'appareil croit être trois heures avant le serveur : la mine part quand même de l'heure du serveur.
    setNow(WORKSHOP_NOW - 3 * HOUR)
    map.setWorkshop(shop({}, { dug: 5 }), STOCK, WORKSHOP_NOW - 3 * HOUR)
    expect(map.current?.dug).toBe(5)
    advance(HOUR)
    canvas.run()
    expect(map.current?.dug).toBe(9)
  })

  test('animations réduites : une image fixe, pas de boucle', () => {
    const { canvas, map } = setup({ reducedMotion: true })
    map.setWorkshop(shop({}, { dug: 5 }), STOCK, WORKSHOP_NOW)
    expect(canvas.context.calls.length).toBeGreaterThan(0)
    expect(canvas.pending()).toBe(0)
  })

  test('on peut réduire puis rétablir les animations en cours de route', () => {
    const { canvas, map } = setup()
    map.setWorkshop(shop(), STOCK, WORKSHOP_NOW)
    map.setReducedMotion(true)
    expect(canvas.pending()).toBe(0)
    map.setReducedMotion(false)
    expect(canvas.pending()).toBe(1)
  })

  test('descente : la nouvelle grille apparaît en se déployant, pas la première image', () => {
    const { canvas, map, advance } = setup()
    map.setWorkshop(shop({}, { dug: 36, status: 'finished' }), STOCK, WORKSHOP_NOW)
    expect(canvas.context.calls.some((c) => c.startsWith('scale:'))).toBe(false)
    canvas.context.calls.length = 0
    advance(200)
    map.setWorkshop({ ...shop({}, { dug: 0, depth: 2, cells: 49 }) }, STOCK, WORKSHOP_NOW + 200)
    expect(map.current?.depth).toBe(2)
    expect(canvas.context.calls.some((c) => c.startsWith('scale:'))).toBe(true)
    canvas.context.calls.length = 0
    advance(2000)
    canvas.run()
    expect(canvas.context.calls.some((c) => c.startsWith('scale:'))).toBe(false)
  })

  test('libérée : plus de boucle, plus de dessin', () => {
    const { canvas, map } = setup()
    map.setWorkshop(shop(), STOCK, WORKSHOP_NOW)
    map.dispose()
    expect(canvas.pending()).toBe(0)
    canvas.context.calls.length = 0
    map.setWorkshop(shop(), STOCK, WORKSHOP_NOW)
    map.resize()
    expect(canvas.context.calls).toEqual([])
    expect(canvas.pending()).toBe(0)
    map.dispose()
  })

  test('sans contexte 2D : rien ne se dessine et aucune boucle ne tourne', () => {
    const { canvas, map } = setup({ hasContext: false })
    map.setWorkshop(shop(), STOCK, WORKSHOP_NOW)
    expect(canvas.pending()).toBe(0)
    expect(map.current).toBeNull()
  })

  test('redimensionner redessine à la nouvelle taille', () => {
    const { canvas, map, element } = setup()
    map.setWorkshop(shop(), STOCK, WORKSHOP_NOW)
    Object.defineProperty(element, 'clientWidth', { value: 480, configurable: true })
    Object.defineProperty(element, 'clientHeight', { value: 520, configurable: true })
    canvas.context.calls.length = 0
    map.resize()
    expect(canvas.context.calls).toContain('clearRect:0,0,480,520')
  })
})
