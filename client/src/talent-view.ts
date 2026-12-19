// Déplacement et zoom de l'arbre : des calculs purs sur une vue `{ x, y, k }` (décalage en pixels et échelle) ; le composant ne fait que les
// brancher sur les gestes (glisser, molette, pincement).
export interface View {
  x: number
  y: number
  k: number
}

export const MIN_ZOOM = 0.2
export const MAX_ZOOM = 2.6

export const clampZoom = (k: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k))

// Vue qui montre tout l'arbre (un cercle de rayon `radius` autour de l'origine) au centre d'une zone, avec une petite marge.
export function fitView(width: number, height: number, radius: number): View {
  const k = clampZoom(Math.min(width, height) / (radius * 2))
  return { x: width / 2, y: height / 2, k }
}

// Zoom d'un facteur autour d'un point de l'écran : ce point reste sous le doigt ou le curseur.
export function zoomAt(view: View, factor: number, cx: number, cy: number): View {
  const k = clampZoom(view.k * factor)
  const real = k / view.k
  return { k, x: cx - (cx - view.x) * real, y: cy - (cy - view.y) * real }
}

export const panBy = (view: View, dx: number, dy: number): View => ({ ...view, x: view.x + dx, y: view.y + dy })

// Marge qu'on peut laisser vide entre le bord de l'arbre et celui de la zone.
export const PAN_MARGIN = 60

// L'arbre occupe le rectangle `bounds` (en unités) : à l'écran, ce rectangle multiplié par `k` et décalé de la vue. Zoomé, on peut le déplacer
// jusqu'à voir chacun de ses bords ; dézoomé, il reste entier dans la zone. Dans les deux cas on ne le perd jamais hors de l'écran.
export interface Bounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}
export function keepInside(view: View, width: number, height: number, bounds: Bounds): View {
  const range = (size: number, value: number, min: number, max: number): number => {
    const a = PAN_MARGIN - min * view.k // bord de l'arbre à la marge près du bord de la zone, d'un côté
    const b = size - PAN_MARGIN - max * view.k // de l'autre
    return Math.min(Math.max(a, b), Math.max(Math.min(a, b), value))
  }
  return { ...view, x: range(width, view.x, bounds.minX, bounds.maxX), y: range(height, view.y, bounds.minY, bounds.maxY) }
}

// Noms écrits sur l'arbre selon le zoom : les compétences toujours, puis les clés de voûte, les notables et enfin les petits bonus à mesure
// qu'on s'approche, pour que les noms ne se chevauchent pas. Un nœud choisi montre toujours son nom.
export type NodeKind = 'hub' | 'base' | 'skill' | 'key' | 'notable' | 'small'
export const LABEL_MIN_ZOOM: Record<NodeKind, number> = { hub: Infinity, base: 0, skill: 0, key: 0.4, notable: 0.8, small: 1.4 }
export const labelVisible = (kind: NodeKind, k: number, selected = false): boolean => kind !== 'hub' && (selected || k >= LABEL_MIN_ZOOM[kind])

// Taille des noms à l'écran, en pixels : elle ne grandit ni ne rétrécit avec le zoom.
export const LABEL_PX: Record<NodeKind, number> = { hub: 0, base: 15, skill: 15, key: 12, notable: 12, small: 11 }

export interface Touch {
  x: number
  y: number
}

// Pincement : de deux doigts avant à deux doigts après, le facteur de zoom et le déplacement du milieu.
export function pinch(before: readonly [Touch, Touch], after: readonly [Touch, Touch], view: View): View {
  const distance = (t: readonly [Touch, Touch]): number => Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y)
  const midpoint = (t: readonly [Touch, Touch]): Touch => ({ x: (t[0].x + t[1].x) / 2, y: (t[0].y + t[1].y) / 2 })
  const was = distance(before)
  const factor = was > 0 ? distance(after) / was : 1
  const from = midpoint(before)
  const to = midpoint(after)
  return panBy(zoomAt(view, factor, from.x, from.y), to.x - from.x, to.y - from.y)
}

// Un mouvement plus court que ça reste un appui, pas un glissement.
export const DRAG_THRESHOLD = 5
