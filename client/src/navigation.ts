// Les écrans de l'application (voir App.vue) et où mène Échap depuis chacun. Le raid et l'éditeur gèrent la touche eux-mêmes
// (pause, outil, retour) : ils n'ont pas de cible ici.
export type Screen = 'achievements' | 'menu' | 'editor' | 'test' | 'list' | 'raid-hero' | 'raid-other' | 'journal' | 'replay' | 'hero' | 'settings' | 'workshop' | 'admin' | 'talents'

export const BACK_TARGET: Partial<Record<Screen, Screen>> = {
  list: 'menu',
  journal: 'menu',
  hero: 'menu',
  settings: 'menu',
  workshop: 'menu',
  admin: 'menu',
  achievements: 'menu',
  talents: 'hero',
  replay: 'journal',
}
