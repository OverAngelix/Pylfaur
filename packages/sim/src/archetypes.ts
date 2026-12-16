import type { Archetype } from './balance.ts'

// Les builds types de chaque classe, à trois niveaux de héros : le niveau 10 (château de niveau 2), 25 (niveau 5) et 50 (niveau 10).
// Les objectifs sont des identifiants de nœuds de l'arbre ; `planBuild` achète le chemin le plus court vers chacun, dans l'ordre.
export const BUILD_LEVELS = [10, 25, 50] as const

export const ARCHETYPES: readonly Archetype[] = [
  {
    id: 'archer-hunter',
    hero: 'archer',
    label: 'Chasseur : foudre, poison, repli',
    goals: ['thunder', 'thunder.cd', 'poison', 'poison.p1', 'retreat', 'thunder.k1', 'poison.k1', 'g0R2', 'retreat.nA', 'gk0R'],
  },
  {
    id: 'archer-trapper',
    hero: 'archer',
    label: 'Piégeur : camouflage, entrave, pièges',
    goals: ['camouflage', 'bind', 'huntertrap', 'bind.nA', 'huntertrap.nA', 'camouflage.nA', 'bind.k1', 'huntertrap.k1', 'g2L2'],
  },
  {
    id: 'archer-mobile',
    hero: 'archer',
    label: 'Mobile : roulade, salve, désamorçage',
    goals: ['roll.nA', 'volley.nA', 'disarm.nA', 'volley.k1', 'roll.k1', 'disarm.k1', 'g1L2', 'g1R2'],
  },
]
