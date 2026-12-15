import { describe, expect, test } from 'vitest'
import { HERO_IDS, TALENTS, TALENT_EDGES, TALENT_HUB, TALENT_ROOTS } from '@pylfaur/sim'
import { ARM_ANGLE, TREE_RADIUS, linkPath, talentLayout, talentLinks } from '../../client/src/talent-layout.ts'

describe.each(HERO_IDS)('disposition de l’arbre : %s', (hero) => {
  const layout = talentLayout(hero)
  const ids = [...layout.keys()]

  test('chaque nœud et chaque racine a une position', () => {
    for (const id of [...TALENT_ROOTS, ...TALENTS[hero].map((n) => n.id)]) expect(layout.has(id), id).toBe(true)
    expect(layout.size).toBe(TALENT_ROOTS.length + TALENTS[hero].length)
  })

  test('le moyeu est au centre, tout le reste tient dans la zone de l’arbre', () => {
    expect(layout.get(TALENT_HUB)).toEqual({ x: 0, y: 0 })
    for (const [id, at] of layout) expect(Math.hypot(at.x, at.y), id).toBeLessThan(TREE_RADIUS)
  })

  test('deux nœuds ne se chevauchent jamais : de quoi les toucher au doigt', () => {
    let closest = Infinity
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = layout.get(ids[i]!)!
        const b = layout.get(ids[j]!)!
        closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y))
      }
    }
    expect(closest).toBeGreaterThan(36)
  })

  test('chaque lien a ses deux bouts placés et une courbe qui les relie', () => {
    const links = talentLinks(hero)
    expect(links).toHaveLength(TALENT_EDGES[hero].length)
    for (const { a, b, d } of links) {
      const pa = layout.get(a)!
      const pb = layout.get(b)!
      expect(d.startsWith(`M${pa.x} ${pa.y}Q`), `${a}-${b}`).toBe(true)
      expect(d.endsWith(`${pb.x} ${pb.y}`), `${a}-${b}`).toBe(true)
    }
  })

  test('les trois bras partent dans trois directions différentes, de gauche à droite dans l’ordre des emplacements', () => {
    const angle = (id: string) => (Math.atan2(layout.get(id)!.y, layout.get(id)!.x) * 180) / Math.PI
    for (const root of ['s1', 's2', 's3'] as const) expect(angle(root)).toBeCloseTo(ARM_ANGLE[root], 0)
    expect(new Set(['s1', 's2', 's3'].map((r) => Math.round(angle(r)))).size).toBe(3)
  })

  test('la disposition est la même d’un appel à l’autre (mise en cache)', () => {
    expect(talentLayout(hero)).toBe(layout)
  })
})

describe('linkPath', () => {
  test('la courbe bombe d’un côté, puis de l’autre selon le rang du lien', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 100, y: 0 }
    expect(linkPath(a, b, 0)).toBe('M0 0Q50 14 100 0')
    expect(linkPath(a, b, 1)).toBe('M0 0Q50 -14 100 0')
  })
})
