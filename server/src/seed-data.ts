import { FREE_CASTLE_VERSION, emptyModularCastle, emptyRoomCastle } from '@castle-raid/sim'
import type { CastlePlan, RoomSlot, RoomTemplateId } from '@castle-raid/sim'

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

// Grilles libres (versions 1 à 3) : les châteaux d'avant les salles, toujours jouables.
const plan = (rows: string[]): CastlePlan => ({ version: FREE_CASTLE_VERSION, rows })

// Château en salles (version 4) : on part du château neuf et on pose les ajouts, en coordonnées du château.
const roomPlan = (rooms: RoomTemplateId[], cells: [number, number, string][]): CastlePlan => {
  const base = emptyRoomCastle(rooms)
  const rows = base.rows.map((row) => row.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return { ...base, rows: rows.map((row) => row.join('')) }
}

// Château modulable (version 5) : salles posées sur la grille de 4 × 3 (null = case vide), puis les ajouts en coordonnées du château.
const modularPlan = (rooms: RoomSlot[], cells: [number, number, string][]): CastlePlan => {
  const base = emptyModularCastle(rooms)
  const rows = base.rows.map((row) => row.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return { ...base, rows: rows.map((row) => row.join('')) }
}

const N = null

// Faux joueurs avec chacun son château, pour tester sans avoir besoin d'un second appareil.
// Les châteaux restent dans le budget du niveau 1 (60 points) et sont gagnables par le robot.
export const TESTERS: readonly Tester[] = [
  {
    username: 'Gaspard_Fer',
    trophies: 140,
    gold: 320,
    treasure: 1000,
    note: 'Serpent : trois longs couloirs, deux brasiers, deux pointes et deux barricades aux passages.',
    plan: plan([
      '###############',
      '#S..F...^.....#',
      '#############B#',
      '#...^...F.....#',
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
    note: 'Trésor au centre, muré par deux barricades, un bouclier et un soldat ; deux pointes en bas.',
    plan: plan([
      '###############',
      '#S............#',
      '#.............#',
      '#......B......#',
      '#.....4T1.....#',
      '#......B......#',
      '#.............#',
      '#.....^.......#',
      '###############',
    ]),
  },
  {
    username: 'Bram_Sylve',
    trophies: 90,
    gold: 0,
    treasure: 1000,
    note: 'Un mur central dont la porte est une herse, deux toiles collantes et trois pointes autour.',
    plan: plan([
      '###############',
      '#S.....#......#',
      '#...G..#...^..#',
      '#......#......#',
      '#......H......#',
      '#...G..#...^..#',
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
    note: 'Salle ouverte : un archer, un soldat, une lame verticale et une pointe ; trésor presque vidé (400).',
    plan: plan([
      '###############',
      '#S............#',
      '#.............#',
      '#...^....2....#',
      '#.............#',
      '#........V....#',
      '#...1.........#',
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
    note: 'Forteresse intérieure à une porte, un soldat dedans et un prêtre dehors ; protégé par un bouclier (grisé dans la liste).',
    plan: plan([
      '###############',
      '#S............#',
      '#..^.......^..#',
      '#....#####....#',
      '#....#.1.#....#',
      '#....#.T.#....#',
      '#....##B##....#',
      '#......3......#',
      '###############',
    ]),
  },
  {
    username: 'Edwige_Cendre',
    trophies: 110,
    gold: 240,
    treasure: 1000,
    note: 'Deux murs à une porte chacun : une barricade, puis une lame coulissante ; une mine entre les deux.',
    plan: plan([
      '###############',
      '#S..#....#....#',
      '#...B....#....#',
      '#...#.X..#....#',
      '#...#....#....#',
      '#...#....#..^.#',
      '#...#....W....#',
      '#...#....#...T#',
      '###############',
    ]),
  },
  {
    username: 'Hildegarde_Roc',
    trophies: 120,
    gold: 600,
    treasure: 1000,
    note: 'Salle ouverte, deux barricades et un chef qui garde le trésor.',
    plan: plan([
      '###############',
      '#S............#',
      '#.............#',
      '#.......B.....#',
      '#.............#',
      '#.......B.....#',
      '#...........5.#',
      '#............T#',
      '###############',
    ]),
  },
  {
    username: 'Odile_Marne',
    trophies: 130,
    gold: 150,
    treasure: 1000,
    note: 'Salles : piliers, chicane, nef, alcôves. Une pointe, un soldat dans la chicane, une mine et un archer dans les alcôves.',
    plan: roomPlan(['pillars', 'chicane', 'nave', 'alcoves'], [[4, 2, '^'], [12, 3, '1'], [6, 8, 'X'], [13, 8, '2']]),
  },
  {
    username: 'Thibault_Rivage',
    trophies: 150,
    gold: 420,
    treasure: 1000,
    note: 'Salles : croix, couloirs, carrée, arène. Porte du haut fermée (10 pts) : le chemin fait le tour, bouclier, herse, toile, un mur ajouté et le trésor au cœur des couloirs.',
    plan: roomPlan(
      ['cross', 'corridors', 'square', 'arena'],
      [[8, 3, '#'], [4, 5, 'G'], [4, 9, '4'], [11, 9, 'H'], [12, 5, 'B'], [10, 3, '#'], [15, 9, '.'], [12, 3, 'T']],
    ),
  },
  {
    username: 'Aelis_Vent',
    trophies: 170,
    gold: 800,
    treasure: 1000,
    note: 'Version 5 : croix de cinq salles (piliers au départ). Le trésor est dans le bras droit (nef) ; les bras gauche et bas sont des leurres. Pointe, soldat, mine, archer.',
    plan: modularPlan(
      [N, 'pillars', N, N, 'chicane', 'cross', 'nave', N, N, 'alcoves', N, N],
      [[12, 5, '^'], [12, 9, '1'], [18, 9, 'X'], [22, 7, '2'], [15, 9, '.'], [20, 9, 'T'], [15, 15, '.']],
    ),
  },
  {
    username: 'Corentin_Lac',
    trophies: 210,
    gold: 1500,
    treasure: 1000,
    note: 'Version 5 : serpent de sept salles. Le trésor est au bout, dans la dernière salle ; prêtre, soldat, archer et pointe sur le chemin.',
    plan: modularPlan(
      ['corridors', 'chicane', 'arena', 'square', N, N, N, 'pillars', N, N, 'alcoves', 'nave'],
      [[12, 3, '1'], [20, 3, '2'], [28, 3, '3'], [29, 9, '^'], [31, 15, '.'], [20, 15, 'T']],
    ),
  },
]
