import type { BackdropFocus } from './scene/menu-backdrop.ts'

export interface BackdropMode {
  blurred: boolean
  focus: BackdropFocus
}

// Décor 3D : net derrière la connexion et le menu, flou derrière les écrans secondaires (héros, liste, journal, réglages), absent pendant un raid ou dans
// l'éditeur (ces écrans ont leur propre rendu WebGL : le navigateur limite le nombre de contextes).
export function backdropFor(screen: string, signedIn: boolean): BackdropMode | null {
  if (!signedIn) return { blurred: false, focus: 'top' }
  if (screen === 'menu') return { blurred: false, focus: 'left' }
  if (screen === 'hero' || screen === 'workshop' || screen === 'list' || screen === 'journal' || screen === 'settings') return { blurred: true, focus: 'center' }
  return null
}
