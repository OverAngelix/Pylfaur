// Évite les gestes du navigateur qui gênent le jeu sur téléphone : menu contextuel
// à l'appui long, zoom par pincement sous iOS Safari.
export function lockMobileGestures(target: Document = document): () => void {
  const prevent = (event: Event) => event.preventDefault()
  target.addEventListener('contextmenu', prevent)
  target.addEventListener('gesturestart', prevent)
  return () => {
    target.removeEventListener('contextmenu', prevent)
    target.removeEventListener('gesturestart', prevent)
  }
}
