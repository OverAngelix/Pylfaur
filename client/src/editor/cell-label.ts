import { GUARDIAN_BY_CHAR, TRAP_BY_CHAR } from '@pylfaur/sim'
import { GUARDIAN_LABEL } from '../scene/guardian-style.ts'
import { TRAP_LABEL } from '../scene/trap-style.ts'

// Nom de ce qui est posé sur une case (symbole du plan), pour l'étiquette au survol ; null si la case est vide.
export function cellLabel(tile: string | null): string | null {
  if (!tile) return null
  const trap = TRAP_BY_CHAR[tile]
  if (trap) return TRAP_LABEL[trap].label
  const guardian = GUARDIAN_BY_CHAR[tile]
  if (guardian) return GUARDIAN_LABEL[guardian].label
  if (tile === 'B') return 'Barricade'
  if (tile === 'T') return 'Trésor'
  if (tile === 'S') return 'Départ du héros'
  return null
}
