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
    id: 'sword-bruiser',
    hero: 'sword',
    label: 'Bretteur : frappe fatale, soif de sang, fureur',
    goals: ['deathblow', 'bloodlust', 'fury', 'deathblow.p1', 'bloodlust.nA', 'fury.p2', 'deathblow.nA', 'fury.nA'],
  },
  {
    id: 'sword-tank',
    hero: 'sword',
    label: 'Rempart : séisme, second souffle, éveil des sentinelles',
    goals: ['quake', 'secondwind', 'divine', 'quake.nA', 'secondwind.nA', 'divine.nA', 'quake.nB', 'divine.nB'],
  },
  {
    id: 'sword-classic',
    hero: 'sword',
    label: 'Classique : tourbillon, garde, charge améliorés',
    goals: ['whirlwind.nA', 'guard.nA', 'charge.nA', 'whirlwind.nB', 'guard.s2', 'charge.s1', 'g0R2'],
  },
  {
    id: 'mage-storm',
    hero: 'mage',
    label: 'Orage : chaîne d’éclair, faille, brise-temps',
    goals: ['chainlightning', 'rift', 'timebreak', 'chainlightning.nA', 'rift.nB', 'timebreak.nA', 'chainlightning.nC'],
  },
  {
    id: 'mage-control',
    hero: 'mage',
    label: 'Contrôle : nova de givre, emprise, sanctuaire',
    goals: ['frostnova', 'dominate', 'sanctuary', 'frostnova.nA', 'dominate.nB', 'sanctuary.nA', 'frostnova.p2'],
  },
  {
    id: 'mage-fire',
    hero: 'mage',
    label: 'Feu : boule de feu, flash, barrière améliorés',
    goals: ['fireball.nA', 'fireball.s1', 'blink.nC', 'barrier.nB', 'fireball.nB', 'barrier.nA', 'g0R2'],
  },
  {
    id: 'archer-mobile',
    hero: 'archer',
    label: 'Mobile : roulade, salve, désamorçage',
    goals: ['roll.nA', 'volley.nA', 'disarm.nA', 'volley.k1', 'roll.k1', 'disarm.k1', 'g1L2', 'g1R2'],
  },
]
