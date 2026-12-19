import { describe, expect, test } from 'vitest'
import { HERO_IDS, TALENTS, TALENT_EDGES, TALENT_HUB, TALENT_ROOTS } from '@pylfaur/sim'
import { ARM_RANGE, linkPath, talentLayout, talentLinks, treeBounds } from '../../client/src/talent-layout.ts'

describe.each(HERO_IDS)('disposition de l’arbre : %s', (hero) => {
  const { points, depth, radius } = talentLayout(hero)
  const ids = [...points.keys()]

  test('les limites de l’arbre contiennent tous les nœuds, avec une marge', () => {
    const bounds = treeBounds(talentLayout(hero), 70)
    for (const p of points.values()) {
      expect(p.x).toBeGreaterThanOrEqual(bounds.minX + 70 - 0.01)
      expect(p.x).toBeLessThanOrEqual(bounds.maxX - 70 + 0.01)
      expect(p.y).toBeGreaterThanOrEqual(bounds.minY + 70 - 0.01)
      expect(p.y).toBeLessThanOrEqual(bounds.maxY - 70 + 0.01)
    }
    expect(bounds.minX).toBeLessThan(0)
    expect(bounds.maxX).toBeGreaterThan(0)
  })

  test('chaque nœud et chaque racine a une position', () => {
    for (const id of [...TALENT_ROOTS, ...TALENTS[hero].map((n) => n.id)]) expect(points.has(id), id).toBe(true)
    expect(points.size).toBe(TALENT_ROOTS.length + TALENTS[hero].length)
  })

  test('le moyeu est au centre, tout le reste tient dans la zone de l’arbre', () => {
    expect(points.get(TALENT_HUB)).toEqual({ x: 0, y: 0 })
    for (const [id, at] of points) expect(Math.hypot(at.x, at.y), id).toBeLessThan(radius)
  })

  test('deux nœuds ne se chevauchent jamais : de quoi les toucher au doigt', () => {
    let closest = Infinity
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = points.get(ids[i]!)!
        const b = points.get(ids[j]!)!
        closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y))
      }
    }
    expect(closest).toBeGreaterThan(44)
  })

  test('chaque lien a ses deux bouts placés et une courbe qui les relie ; les échelles et les ponts sont des liens de réseau', () => {
    const links = talentLinks(hero)
    expect(links).toHaveLength(TALENT_EDGES[hero].length)
    for (const { a, b, d } of links) {
      const pa = points.get(a)!
      const pb = points.get(b)!
      expect(d.startsWith(`M${pa.x} ${pa.y}Q`), `${a}-${b}`).toBe(true)
      expect(d.endsWith(`${pb.x} ${pb.y}`), `${a}-${b}`).toBe(true)
    }
    // Neuf échelles entre les bras, plus des ponts entre grappes voisines (de 12 à 15 selon le héros).
    expect(links.filter((l) => l.cross).length).toBeGreaterThanOrEqual(21)
    expect(links.filter((l) => l.cross).length).toBeLessThanOrEqual(24)
    expect(links.filter((l) => !l.cross)).toHaveLength(3 + TALENTS[hero].length)
  })

  test('chaque nœud reste dans le secteur de son bras, sauf pour rejoindre un autre bras par une échelle', () => {
    for (const node of TALENTS[hero]) {
      const at = points.get(node.id)!
      const degrees = (Math.atan2(at.y, at.x) * 180) / Math.PI
      const [from, to] = ARM_RANGE[node.arm]!
      const normalized = degrees < from - 1 ? degrees + 360 : degrees
      expect(normalized, node.id).toBeGreaterThanOrEqual(from - 1)
      expect(normalized, node.id).toBeLessThanOrEqual(to + 1)
    }
  })

  test('la profondeur grandit d’un parent à son enfant, et le rayon avec elle', () => {
    for (const node of TALENTS[hero]) {
      expect(depth.get(node.id)).toBe((depth.get(node.parent) as number) + 1)
      const parent = points.get(node.parent)!
      const at = points.get(node.id)!
      expect(Math.hypot(at.x, at.y)).toBeGreaterThan(Math.hypot(parent.x, parent.y))
    }
  })

  test('la disposition est la même d’un appel à l’autre (mise en cache)', () => {
    expect(talentLayout(hero)).toBe(talentLayout(hero))
  })
})

test('les trois bras partent dans trois directions : emplacement 1 en haut, 2 en bas à droite, 3 en bas à gauche', () => {
  const { points } = talentLayout('archer')
  const angle = (id: string) => Math.round((Math.atan2(points.get(id)!.y, points.get(id)!.x) * 180) / Math.PI)
  expect([angle('s1'), angle('s2'), angle('s3')]).toEqual([-90, 30, 150])
})

describe('linkPath', () => {
  test('la courbe bombe d’un côté, puis de l’autre selon le signe', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 100, y: 0 }
    expect(linkPath(a, b, 0.14)).toBe('M0 0Q50 14 100 0')
    expect(linkPath(a, b, -0.14)).toBe('M0 0Q50 -14 100 0')
  })
})

test('les nœuds d’impact du mage sont à distance des liens existants', () => {
  const { points } = talentLayout('mage')
  for (const id of ['impactWide', 'impactWave']) {
    const point = points.get(id)!
    for (const link of talentLinks('mage')) {
      if (link.a === id || link.b === id) continue
      const [, , cx, cy] = link.d.match(/-?[\d.]+/g)!.map(Number)
      const a = points.get(link.a)!
      const b = points.get(link.b)!
      for (let i = 0; i <= 32; i++) {
        const t = i / 32
        const u = 1 - t
        const x = u * u * a.x + 2 * t * u * cx! + t * t * b.x
        const y = u * u * a.y + 2 * t * u * cy! + t * t * b.y
        expect(Math.hypot(point.x - x, point.y - y), `${id} / ${link.a}–${link.b}`).toBeGreaterThan(30)
      }
    }
  }
})
