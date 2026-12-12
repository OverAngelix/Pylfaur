import { emptyModularCastle } from '@castle-raid/sim'
import type { CastlePlan, RoomSlot, RoomTemplateId } from '@castle-raid/sim'

// Compte du propriétaire du projet : recréé à chaque remise à zéro avec son château (OWNER_PLAN) et son mot de passe conservé.
export const OWNER_USERNAME = 'OverAngelix'
// Niveau 5 (huit salles) avec de quoi essayer l'amélioration.
export const OWNER_STATE = { level: 5, gold: 20000, materials: 500 } as const

export interface Tester {
  username: string
  trophies: number
  gold: number
  // Niveau du compte : le plus petit qui permette les salles et le contenu de son château (testé).
  level: number
  // Trésor du château (plein, c'est-à-dire le plafond de son niveau, si non renseigné) et, si renseigné, durée de bouclier restante en heures.
  treasure?: number
  shieldHours?: number
  // Ce que le château a de particulier, pour s'y retrouver en test.
  note: string
  plan: CastlePlan
  // Château volontairement imbattable par les robots (test à la main) : pas de preuve de victoire à fabriquer.
  hard?: boolean
}

// Château modulable (version 5) : salles posées sur la grille de 4 × 3 (null = case vide, numérotées de gauche à droite puis de haut en bas),
// puis les ajouts en coordonnées du château. Une salle fait 7 × 5 cases : la salle n occupe à partir de (1 + 8 × colonne, 1 + 6 × ligne).
const modularPlan = (rooms: RoomSlot[], cells: [number, number, string][]): CastlePlan => {
  const base = emptyModularCastle(rooms)
  const rows = base.rows.map((row) => row.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return { ...base, rows: rows.map((row) => row.join('')) }
}

const N = null

// Quatre salles en carré (cases 0, 1, 4 et 5 de la grille) ou deux/trois salles en ligne : les formes simples.
const square = (a: RoomTemplateId, b: RoomTemplateId, c: RoomTemplateId, d: RoomTemplateId): RoomSlot[] => [a, b, N, N, c, d, N, N, N, N, N, N]
const row = (...ids: RoomTemplateId[]): RoomSlot[] => [...ids, ...Array<RoomSlot>(12 - ids.length).fill(N)]

// Le même carré de salles que l'ancien format, avec ses ajouts.
const roomPlan = (rooms: [RoomTemplateId, RoomTemplateId, RoomTemplateId, RoomTemplateId], cells: [number, number, string][]): CastlePlan =>
  modularPlan(square(...rooms), cells)

// Château du propriétaire à la remise à zéro : anneau de huit salles (deux chemins du départ au trésor), de quoi tester les niveaux élevés.
export const OWNER_PLAN: CastlePlan = modularPlan(
  ['square', 'chicane', 'pillars', N, 'cross', N, 'arena', N, 'corridors', 'alcoves', 'nave', N],
  [[4, 3, '^'], [12, 3, '1'], [20, 3, 'X'], [12, 15, 'F'], [20, 15, 'G']],
)

// Faux joueurs avec chacun son château, pour tester sans avoir besoin d'un second appareil.
// Les châteaux restent dans le budget du niveau 1 (60 points) et sont gagnables par le robot.
export const TESTERS: readonly Tester[] = [
  {
    username: 'Gaspard_Fer',
    level: 2,
    trophies: 140,
    gold: 320,
    note: 'Deux salles à couloirs : deux brasiers, deux pointes et une barricade au passage de la porte.',
    plan: modularPlan(row('corridors', 'corridors'), [[3, 3, 'F'], [5, 3, '^'], [9, 3, 'B'], [11, 3, 'F'], [13, 3, '^']]),
  },
  {
    username: 'Ysaure_Lune',
    level: 4,
    trophies: 100,
    gold: 80,
    note: 'Trésor au milieu de la deuxième salle, muré par une barricade, un bouclier et un soldat ; une pointe à l\'entrée.',
    plan: modularPlan(row('square', 'square'), [[15, 3, '.'], [12, 3, 'T'], [11, 3, 'B'], [10, 3, '4'], [13, 3, '1'], [4, 3, '^']]),
  },
  {
    username: 'Bram_Sylve',
    level: 4,
    trophies: 90,
    gold: 0,
    note: 'Trois salles en ligne : une herse après la porte, deux toiles collantes et trois pointes autour.',
    plan: modularPlan(row('square', 'square', 'square'), [[9, 3, 'H'], [4, 2, 'G'], [4, 4, 'G'], [12, 2, '^'], [12, 4, '^'], [20, 2, '^']]),
  },
  {
    username: 'Mathilde_Brume',
    level: 6,
    trophies: 60,
    gold: 510,
    treasure: 400,
    note: 'Quatre salles carrées : un archer, un soldat, un mage noir, une lame verticale et une pointe ; trésor presque vidé (400).',
    plan: roomPlan(['square', 'square', 'square', 'square'], [[4, 3, '^'], [12, 2, '2'], [12, 9, '1'], [13, 8, 'V'], [10, 8, '6']]),
  },
  {
    username: 'Roland_Acier',
    level: 3,
    trophies: 180,
    gold: 1200,
    shieldHours: 24,
    note: 'Trésor gardé par un soldat entre deux barricades, un mage blanc devant ; protégé par un bouclier (grisé dans la liste).',
    plan: roomPlan(
      ['square', 'pillars', 'square', 'arena'],
      [[15, 9, '.'], [12, 3, 'T'], [11, 3, 'B'], [13, 3, 'B'], [10, 3, '3'], [12, 2, '1'], [4, 2, '^'], [4, 4, '^']],
    ),
  },
  {
    username: 'Edwige_Cendre',
    level: 5,
    trophies: 110,
    gold: 240,
    note: 'Trois salles en ligne : une barricade, puis une lame coulissante ; une mine entre les deux et une pointe.',
    plan: modularPlan(row('chicane', 'square', 'square'), [[3, 3, 'B'], [12, 3, 'X'], [17, 3, 'W'], [20, 5, '^']]),
  },
  {
    username: 'Hildegarde_Roc',
    level: 8,
    trophies: 120,
    gold: 600,
    note: 'Quatre salles carrées, deux barricades et un chef qui garde le trésor.',
    plan: roomPlan(['square', 'square', 'square', 'square'], [[12, 5, 'B'], [12, 9, 'B'], [14, 9, '5']]),
  },
  {
    username: 'Odile_Marne',
    level: 3,
    trophies: 130,
    gold: 150,
    note: 'Salles : piliers, chicane, nef, alcôves. Une pointe, un soldat dans la chicane, une mine et un archer dans les alcôves.',
    plan: roomPlan(['pillars', 'chicane', 'nave', 'alcoves'], [[4, 2, '^'], [12, 3, '1'], [6, 8, 'X'], [13, 8, '2']]),
  },
  {
    username: 'Thibault_Rivage',
    level: 4,
    trophies: 150,
    gold: 420,
    note: 'Salles : croix, couloirs, carrée, arène. Porte du haut fermée (10 pts) : le chemin fait le tour, bouclier, herse, toile, un mur ajouté et le trésor au cœur des couloirs.',
    plan: roomPlan(
      ['cross', 'corridors', 'square', 'arena'],
      [[8, 3, '#'], [4, 5, 'G'], [4, 9, '4'], [11, 9, 'H'], [12, 5, 'B'], [10, 3, '#'], [15, 9, '.'], [12, 3, 'T']],
    ),
  },
  {
    username: 'Aelis_Vent',
    level: 3,
    trophies: 170,
    gold: 800,
    note: 'Version 5 : croix de cinq salles (piliers au départ). Le trésor est dans le bras droit (nef) ; les bras gauche et bas sont des leurres. Pointe, soldat, mine, archer.',
    plan: modularPlan(
      [N, 'pillars', N, N, 'chicane', 'cross', 'nave', N, N, 'alcoves', N, N],
      [[12, 5, '^'], [12, 9, '1'], [18, 9, 'X'], [22, 7, '2'], [15, 9, '.'], [20, 9, 'T'], [15, 15, '.']],
    ),
  },
  {
    username: 'Corentin_Lac',
    level: 5,
    trophies: 210,
    gold: 1500,
    note: 'Version 5 : serpent de sept salles. Le trésor est au bout, dans la dernière salle ; mage blanc, soldat, archer et pointe sur le chemin.',
    plan: modularPlan(
      ['corridors', 'chicane', 'arena', 'square', N, N, N, 'pillars', N, N, 'alcoves', 'nave'],
      [[12, 3, '1'], [20, 3, '2'], [28, 3, '3'], [29, 9, '^'], [31, 15, '.'], [20, 15, 'T']],
    ),
  },
  {
    username: 'Gontran_Forteresse',
    level: 6,
    trophies: 250,
    gold: 3000,
    note: 'DONJON TRÈS DUR (119 points) : bouclier derrière la porte, archer, mage noir et mage blanc au milieu, deux soldats et un archer devant le trésor, pointes, brasier et mine. Aucun robot ne le bat.',
    hard: true,
    plan: modularPlan(row('square', 'square', 'square'), [
      [9, 3, '4'], [12, 2, '2'], [13, 4, '3'], [14, 3, '1'], [11, 3, '6'], [4, 3, '^'], [5, 2, '^'], [20, 3, 'F'], [21, 2, '1'], [21, 4, '1'], [22, 3, '2'], [6, 3, 'X'],
    ]),
  },
]
