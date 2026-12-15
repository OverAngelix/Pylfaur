// Déplacement et zoom de l'arbre : des calculs purs sur une vue `{ x, y, k }` (décalage en pixels et échelle) ; le composant ne fait que les
// brancher sur les gestes (glisser, molette, pincement).
export interface View {
  x: number
  y: number
  k: number
}

export const MIN_ZOOM = 0.35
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

// Garde le centre de l'arbre dans la zone : on ne perd jamais l'arbre hors de l'écran.
export function keepInside(view: View, width: number, height: number): View {
  return { ...view, x: Math.min(width, Math.max(0, view.x)), y: Math.min(height, Math.max(0, view.y)) }
}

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
