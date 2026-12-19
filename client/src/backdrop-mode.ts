export interface BackdropMode {
  blurred: boolean
}

// Décor de la citadelle : net derrière la connexion et le menu, flou derrière les écrans secondaires (héros, liste, journal, réglages,
// atelier), absent pendant un raid ou dans l'éditeur (ces écrans ont leur propre décor).
export function backdropFor(screen: string, signedIn: boolean): BackdropMode | null {
  if (!signedIn || screen === 'menu') return { blurred: false }
  if (screen === 'achievements' || screen === 'hero' || screen === 'workshop' || screen === 'list' || screen === 'raid-hero' || screen === 'journal' || screen === 'settings' || screen === 'admin') return { blurred: true }
  return null
}
