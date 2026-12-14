import { BoxGeometry, CylinderGeometry } from 'three'
import type { BufferGeometry } from 'three'
import type { GuardianKind } from '@pylfaur/sim'

// Forme et couleur brutes de chaque gardien, partagées par la scène de jeu et celle de l'éditeur.
// Les couleurs évitent celles des héros (bleu, vert, violet) pour qu'on ne les confonde pas.
export type GuardianShape = 'cylinder' | 'cone' | 'box'

export interface GuardianStyle {
  color: number
  shape: GuardianShape
  // Rayon (ou demi-côté de la base) et hauteur, en cases.
  radius: number
  height: number
}

// Couleur de l'affinité, comme les classes de héros : bleu la mêlée, vert la distance, violet la magie ; le chef, neutre, est
// rouge. Ce sont aussi les couleurs dominantes de leurs modèles.
export const GUARDIAN_STYLE: Record<GuardianKind, GuardianStyle> = {
  soldier: { color: 0x2f6fe0, shape: 'cylinder', radius: 0.3, height: 0.7 },
  bowman: { color: 0x2fa860, shape: 'cone', radius: 0.32, height: 0.85 },
  priest: { color: 0xc9b8ff, shape: 'cylinder', radius: 0.22, height: 1 },
  shield: { color: 0x23468f, shape: 'box', radius: 0.4, height: 0.8 },
  chief: { color: 0xb0222f, shape: 'cylinder', radius: 0.4, height: 1.05 },
  darkmage: { color: 0x5b2a9e, shape: 'cone', radius: 0.3, height: 1 },
}

// Nom affiché (éditeur) et indication de chaque gardien.
export const GUARDIAN_LABEL: Record<GuardianKind, { label: string; hint: string }> = {
  soldier: { label: 'Soldat', hint: 'Poursuit le héros et le frappe au contact' },
  bowman: { label: 'Archer', hint: 'Tire de loin, sur un projectile qu’on peut esquiver' },
  priest: { label: 'Mage blanc', hint: 'Ne frappe pas : soigne les gardiens blessés autour de lui' },
  shield: { label: 'Bouclier', hint: 'Lent et solide : le héros ne peut pas le traverser' },
  chief: { label: 'Chef', hint: 'Très résistant, frappe fort ; aucun avantage de classe' },
  darkmage: { label: 'Mage noir', hint: 'Lance des sorts de loin : fort contre l’archer, faible contre l’épéiste' },
}

export function guardianGeometry(kind: GuardianKind): BufferGeometry {
  const { shape, radius, height } = GUARDIAN_STYLE[kind]
  if (shape === 'box') return new BoxGeometry(radius * 2, height, radius * 2)
  return new CylinderGeometry(shape === 'cone' ? 0 : radius, radius, height, 20)
}
