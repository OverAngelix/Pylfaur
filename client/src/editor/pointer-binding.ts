import type { EditorGestures } from './gestures.ts'

export interface PointerBindingOptions {
  // Outil « main » : un seul pointeur déplace la vue au lieu de peindre.
  isHandMode: () => boolean
}

// Relaie les événements pointeur d'un élément (canvas) vers les gestes de l'éditeur.
// Clic du milieu ou outil « main » : déplace la vue ; clic droit : idem de dessus, tourne la caméra en 3D. Molette : zoom.
// Renvoie la fonction qui débranche tout.
export function bindPointerEvents(element: HTMLElement, gestures: EditorGestures, options: PointerBindingOptions): () => void {
  const local = (e: { clientX: number; clientY: number }) => {
    const rect = element.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const onDown = (e: PointerEvent) => {
    e.preventDefault()
    element.setPointerCapture?.(e.pointerId)
    const { x, y } = local(e)
    gestures.pointerDown(e.pointerId, x, y, { pan: e.button === 1 || options.isHandMode(), secondary: e.button === 2 })
  }
  const onMove = (e: PointerEvent) => {
    const { x, y } = local(e)
    gestures.pointerMove(e.pointerId, x, y)
  }
  const onUp = (e: PointerEvent) => gestures.pointerUp(e.pointerId)
  const onCancel = (e: PointerEvent) => gestures.pointerCancel(e.pointerId)
  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const { x, y } = local(e)
    // deltaMode 1 : la molette compte en lignes plutôt qu'en pixels.
    gestures.wheel(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, x, y)
  }
  const onContextMenu = (e: Event) => e.preventDefault()

  element.addEventListener('pointerdown', onDown)
  element.addEventListener('pointermove', onMove)
  element.addEventListener('pointerup', onUp)
  element.addEventListener('pointercancel', onCancel)
  element.addEventListener('wheel', onWheel, { passive: false })
  element.addEventListener('contextmenu', onContextMenu)

  return () => {
    element.removeEventListener('pointerdown', onDown)
    element.removeEventListener('pointermove', onMove)
    element.removeEventListener('pointerup', onUp)
    element.removeEventListener('pointercancel', onCancel)
    element.removeEventListener('wheel', onWheel)
    element.removeEventListener('contextmenu', onContextMenu)
  }
}
