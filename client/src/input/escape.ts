// Échap doit-il agir sur l'écran ? Non s'il a déjà servi (champ, capture d'une touche), avec une combinaison, ou si une fenêtre modale est ouverte :
// la modale ferme alors elle-même, et Échap ne fait qu'une chose à la fois.
export function shouldHandleEscape(event: KeyboardEvent, doc: Document = document): boolean {
  if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return false
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false
  if (doc.querySelector('[role="dialog"]')) return false
  const target = event.target
  if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return false
  return true
}
