import { TALENTS, TALENT_EDGES, TALENT_HUB } from '@pylfaur/sim'
import type { HeroId, TalentNode } from '@pylfaur/sim'

// Disposition de l'arbre à l'écran : la même forme pour les trois héros. Le moyeu est au centre, les trois compétences de base autour, et chaque
// nœud est placé en rayons : un secteur d'angle par bras, partagé entre les branches selon le nombre de nœuds qu'elles portent, et un rayon qui
// grandit avec la profondeur. Coordonnées en unités de l'arbre.
export interface Point {
  x: number
  y: number
}

// Secteur d'angle de chaque bras, en degrés dans le sens des aiguilles d'une montre à l'écran (y vers le bas) : bras 1 en haut, 2 en bas à
// droite, 3 en bas à gauche.
export const ARM_RANGE: readonly (readonly [number, number])[] = [[-150, -30], [-30, 90], [90, 210]]
const ROOTS = ['s1', 's2', 's3'] as const

// Les compétences de base sont loin du moyeu (elles sont grosses), puis chaque niveau de profondeur ajoute un pas.
const radius = (depth: number): number => (depth === 0 ? 0 : 190 + (depth - 1) * 76)

// Poids d'une feuille : les clés de voûte et la fin des chaînes de bonus généraux prennent un peu plus de place.
const leafWeight = (node: TalentNode): number => (node.kind === 'key' ? 1.6 : node.kind === 'notable' && node.skill === 'gen' ? 2.2 : 1)

const polar = (degrees: number, r: number): Point => ({
  x: Math.round(Math.cos((degrees * Math.PI) / 180) * r * 10) / 10,
  y: Math.round(Math.sin((degrees * Math.PI) / 180) * r * 10) / 10,
})

export interface TreeLayout {
  points: ReadonlyMap<string, Point>
  depth: ReadonlyMap<string, number>
  // Rayon de la zone qui contient tout l'arbre, marge comprise : de quoi ajuster la vue.
  radius: number
}

export interface Bounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

// Le plus petit rectangle qui contient tous les nœuds, avec de quoi loger un nœud et son nom : les limites du déplacement de la vue.
export function treeBounds(layout: TreeLayout, pad = 70): Bounds {
  const xs = [...layout.points.values()].map((p) => p.x)
  const ys = [...layout.points.values()].map((p) => p.y)
  return { minX: Math.min(...xs) - pad, maxX: Math.max(...xs) + pad, minY: Math.min(...ys) - pad, maxY: Math.max(...ys) + pad }
}

const cache = new Map<HeroId, TreeLayout>()

function computeLayout(hero: HeroId): TreeLayout {
  const children = new Map<string, TalentNode[]>()
  for (const node of TALENTS[hero]) {
    const list = children.get(node.parent)
    if (list) list.push(node)
    else children.set(node.parent, [node])
  }
  const byId = new Map(TALENTS[hero].map((n) => [n.id, n]))
  const weights = new Map<string, number>()
  const weight = (id: string): number => {
    const kids = children.get(id) ?? []
    const w = kids.length ? kids.reduce((sum, kid) => sum + weight(kid.id), 0) : leafWeight(byId.get(id) as TalentNode)
    weights.set(id, w)
    return w
  }
  for (const root of ROOTS) weight(root)

  const points = new Map<string, Point>([[TALENT_HUB, { x: 0, y: 0 }]])
  const depth = new Map<string, number>([[TALENT_HUB, 0]])
  let farthest = 0
  const place = (id: string, from: number, to: number, d: number): void => {
    points.set(id, polar((from + to) / 2, radius(d)))
    depth.set(id, d)
    farthest = Math.max(farthest, radius(d))
    const total = weights.get(id) as number
    let start = from
    for (const kid of children.get(id) ?? []) {
      const span = ((to - from) * (weights.get(kid.id) as number)) / total
      place(kid.id, start, start + span, d + 1)
      start += span
    }
  }
  ROOTS.forEach((root, i) => place(root, ARM_RANGE[i]![0], ARM_RANGE[i]![1], 1))
  return { points, depth, radius: farthest + 90 }
}

// Position de chaque nœud de l'arbre d'un héros, racines comprises.
export function talentLayout(hero: HeroId): TreeLayout {
  const known = cache.get(hero)
  if (known) return known
  const layout = computeLayout(hero)
  cache.set(hero, layout)
  return layout
}

// Courbe d'un lien : une quadratique légèrement bombée, du côté alterné selon le lien pour que l'ensemble paraisse organique.
export function linkPath(a: Point, b: Point, bend: number): string {
  const cx = (a.x + b.x) / 2 - (b.y - a.y) * bend
  const cy = (a.y + b.y) / 2 + (b.x - a.x) * bend
  return `M${a.x} ${a.y}Q${Math.round(cx * 10) / 10} ${Math.round(cy * 10) / 10} ${b.x} ${b.y}`
}

export interface LayoutLink {
  a: string
  b: string
  d: string
  // Lien de réseau (échelle entre bras, pont entre grappes), par opposition à un lien de parenté.
  cross: boolean
}

export function talentLinks(hero: HeroId): LayoutLink[] {
  const { points } = talentLayout(hero)
  const family = new Set<string>(['hub|s1', 'hub|s2', 'hub|s3', ...TALENTS[hero].map((n) => `${n.parent}|${n.id}`)])
  let index = 0
  return TALENT_EDGES[hero].map(([a, b]) => {
    const cross = !family.has(`${a}|${b}`)
    const bend = cross ? 0.16 : (index++ % 2 ? 1 : -1) * 0.07
    return { a, b, d: linkPath(points.get(a) as Point, points.get(b) as Point, bend), cross }
  })
}
