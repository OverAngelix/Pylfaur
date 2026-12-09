import type { CastlePlan } from '@castle-raid/sim'

// Compte du propriétaire du projet : recréé à chaque remise à zéro, sans château, avec son mot de passe conservé.
export const OWNER_USERNAME = 'OverAngelix'

export interface Tester {
  username: string
  trophies: number
  gold: number
  // Trésor du château (plein = 1000) et, si renseigné, durée de bouclier restante en heures.
  treasure: number
  shieldHours?: number
  // Ce que le château a de particulier, pour s'y retrouver en test.
  note: string
  plan: CastlePlan
}

const plan = (rows: string[]): CastlePlan => ({ version: 1, rows })

// Faux joueurs avec chacun son château, pour tester sans avoir besoin d'un second appareil.
// Les châteaux restent dans le budget du niveau 1 (60 points) et sont gagnables par le robot.
export const TESTERS: readonly Tester[] = [
  {
    username: 'Gaspard_Fer',
    trophies: 140,
    gold: 320,
    treasure: 1000,
    note: 'Serpent : trois longs couloirs, quatre pièges et deux barricades aux passages.',
    plan: plan([
      '###############',
      '#S..^...^.....#',
      '#############B#',
      '#...^...^.....#',
      '#B#############',
      '#.............#',
      '#############.#',
      '#............T#',
      '###############',
    ]),
  },
  {
    username: 'Ysaure_Lune',
    trophies: 100,
    gold: 80,
    treasure: 1000,
    note: 'Trésor au centre, muré par huit barricades ; deux pièges en bas.',
    plan: plan([
      '###############',
      '#S............#',
      '#.............#',
      '#.....BBB.....#',
      '#.....BTB.....#',
      '#.....BBB.....#',
      '#.............#',
      '#.....^.^.....#',
      '###############',
    ]),
  },
  {
    username: 'Bram_Sylve',
    trophies: 90,
    gold: 0,
    treasure: 1000,
    note: 'Un mur central avec une seule porte barricadée, cinq pièges autour.',
    plan: plan([
      '###############',
      '#S.....#......#',
      '#...^..#...^..#',
      '#......#......#',
      '#......B......#',
      '#...^..#...^..#',
      '#......#.....^#',
      '#......#.....T#',
      '###############',
    ]),
  },
  {
    username: 'Mathilde_Brume',
    trophies: 60,
    gold: 510,
    treasure: 400,
    note: 'Salle ouverte et six pièges en grille ; trésor presque vidé (400).',
    plan: plan([
      '###############',
      '#S............#',
      '#...^....^....#',
      '#.............#',
      '#...^....^....#',
      '#.............#',
      '#...^....^....#',
      '#............T#',
      '###############',
    ]),
  },
  {
    username: 'Roland_Acier',
    trophies: 180,
    gold: 1200,
    treasure: 1000,
    shieldHours: 24,
    note: 'Forteresse intérieure à une porte ; protégé par un bouclier (grisé dans la liste).',
    plan: plan([
      '###############',
      '#S............#',
      '#..^.......^..#',
      '#....#####....#',
      '#....#...#....#',
      '#....#.T.#....#',
      '#....##B##....#',
      '#.....^.^.....#',
      '###############',
    ]),
  },
  {
    username: 'Edwige_Cendre',
    trophies: 110,
    gold: 240,
    treasure: 1000,
    note: 'Deux murs avec une porte chacun : une barricade, puis un piège.',
    plan: plan([
      '###############',
      '#S..#....#....#',
      '#...B....#....#',
      '#...#.^..#....#',
      '#...#....#....#',
      '#...#....#..^.#',
      '#...#....^....#',
      '#...#....#...T#',
      '###############',
    ]),
  },
]
