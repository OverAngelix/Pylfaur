import { TALENTS, TALENT_EDGES, TALENT_HUB, TALENT_ROOTS } from '@pylfaur/sim'
import type { HeroId, TalentBranch, TalentNode } from '@pylfaur/sim'

// Disposition de l'arbre à l'écran : la même pour les trois héros. Le moyeu est au centre, les trois compétences de base autour, un bras part
// de chacune (deux voies, recharge et puissance), et un anneau de bonus occupe l'espace entre deux bras. Coordonnées en unités de l'arbre.
export interface Point {
  x: number
  y: number
}

// Angles en degrés, dans le sens des aiguilles d'une montre à l'écran (y vers le bas) : emplacement 1 en haut, 2 en bas à droite, 3 en bas à gauche.
export const ARM_ANGLE: Record<'s1' | 's2' | 's3', number> = { s1: -90, s2: 30, s3: 150 }
// Anneaux : entre le bras qui les précède et celui qui les suit.
export const RING_ANGLE: Record<'hp' | 'dmg' | 'spd', number> = { hp: -30, dmg: 90, spd: 210 }

const LANE = 10
const ROOT_RADIUS = 110
const armRadius = (tier: number): number => 190 + 72 * (tier - 1)
const ringRadius = (tier: number): number => 140 + 45 * (tier - 1)

const polar = (degrees: number, radius: number): Point => ({
  x: Math.round(Math.cos((degrees * Math.PI) / 180) * radius * 10) / 10,
  y: Math.round(Math.sin((degrees * Math.PI) / 180) * radius * 10) / 10,
})

function positionOf(node: TalentNode): Point {
  const { branch, tier } = node
  if (branch === 'hp' || branch === 'dmg' || branch === 'spd') return polar(RING_ANGLE[branch] + (tier % 2 === 1 ? -5 : 5), ringRadius(tier))
  const arm = ARM_ANGLE[branch]
  if (node.effect.type === 'skill') return polar(arm, armRadius(tier) + 36)
  // Recharge d'un côté de l'axe du bras, puissance de l'autre (celui qui fait face à l'anneau suivant).
  return polar(node.effect.type === 'upgrade' && node.effect.stat === 'cooldown' ? arm - LANE : arm + LANE, armRadius(tier))
}

const cache = new Map<HeroId, ReadonlyMap<string, Point>>()

// Position de chaque nœud de l'arbre d'un héros, racines comprises.
export function talentLayout(hero: HeroId): ReadonlyMap<string, Point> {
  const known = cache.get(hero)
  if (known) return known
  const map = new Map<string, Point>([[TALENT_HUB, { x: 0, y: 0 }]])
  for (const root of TALENT_ROOTS) if (root !== TALENT_HUB) map.set(root, polar(ARM_ANGLE[root as 's1' | 's2' | 's3'], ROOT_RADIUS))
  for (const node of TALENTS[hero]) map.set(node.id, positionOf(node))
  cache.set(hero, map)
  return map
}

// Courbe d'un lien : une quadratique légèrement bombée, du côté alterné selon le lien pour que l'ensemble paraisse organique.
export function linkPath(a: Point, b: Point, index: number): string {
  const bend = (index % 2 === 0 ? 1 : -1) * 0.14
  const cx = (a.x + b.x) / 2 - (b.y - a.y) * bend
  const cy = (a.y + b.y) / 2 + (b.x - a.x) * bend
  return `M${a.x} ${a.y}Q${Math.round(cx * 10) / 10} ${Math.round(cy * 10) / 10} ${b.x} ${b.y}`
}

export interface LayoutLink {
  a: string
  b: string
  d: string
}

export function talentLinks(hero: HeroId): LayoutLink[] {
  const layout = talentLayout(hero)
  return TALENT_EDGES[hero].map(([a, b], i) => ({ a, b, d: linkPath(layout.get(a) as Point, layout.get(b) as Point, i) }))
}

export const BRANCH_ORDER: readonly TalentBranch[] = ['s1', 's2', 's3', 'hp', 'dmg', 'spd']

// Rayon de la zone qui contient tout l'arbre, marge comprise : de quoi ajuster la vue.
export const TREE_RADIUS = 520
