import { TRAPS } from '@castle-raid/sim'
import type { TrapKind } from '@castle-raid/sim'

// Forme et couleur brutes de chaque piège, partagées par la scène de jeu et celle de l'éditeur.
// `size` : largeur (x), hauteur (y), profondeur (z), en cases.
export interface TrapStyle {
  size: readonly [number, number, number]
  color: number
}

export const TRAP_STYLE: Record<TrapKind, TrapStyle> = {
  spikes: { size: [0.9, 0.06, 0.9], color: 0xff2a2a },
  fire: { size: [0.9, 0.06, 0.9], color: 0xff8a1f },
  glue: { size: [0.9, 0.05, 0.9], color: 0x9ccc3c },
  gate: { size: [0.9, 0.8, 0.9], color: 0x6c7280 },
  // Une cloison mince qui coulisse : fine dans le sens du mouvement.
  'blade-h': { size: [0.25, 0.7, 0.9], color: 0xd5dbe8 },
  'blade-v': { size: [0.9, 0.7, 0.25], color: 0xd5dbe8 },
  mine: { size: [0.4, 0.18, 0.4], color: 0xb02525 },
}

// Nom affiché (éditeur, cartes) et indication de chaque piège.
export const TRAP_LABEL: Record<TrapKind, { label: string; hint: string }> = {
  spikes: { label: 'Pointes', hint: 'Se hérissent un instant : blessent le héros dessus' },
  fire: { label: 'Brasier', hint: 'Jet de flammes sur la case et ses 8 voisines' },
  glue: { label: 'Toile', hint: 'Ralentit de moitié celui qui est dessus' },
  gate: { label: 'Herse', hint: 'Se ferme périodiquement, bloque le passage et écrase (15)' },
  'blade-h': { label: 'Lame ↔', hint: 'Lame qui coulisse de gauche à droite sur 3 cases' },
  'blade-v': { label: 'Lame ↕', hint: 'Lame qui coulisse de haut en bas sur 3 cases' },
  mine: { label: 'Mine', hint: 'Explose une seule fois au premier contact' },
}

export const trapCost = (kind: TrapKind): number => TRAPS[kind].cost
