import { MAX_HERO_LEVEL, MODULAR_COLS, MODULAR_SLOTS, ROOM_H, ROOM_W, TILE_COSTS, emptyModularCastle, limitsForLevel, planCost, roomLayout, slotOrigin, xpForLevel } from '@pylfaur/sim'
import type { CastlePlan, RoomSlot, RoomTemplateId } from '@pylfaur/sim'

// Compte du propriétaire du projet : recréé à chaque remise à zéro avec son château (OWNER_PLAN) et son mot de passe conservé.
export const OWNER_USERNAME = 'OverAngelix'
// Tout au maximum pour essayer les trois héros : château de niveau 10 (le seul qui permet le niveau de héros 50) et de l'or pour remettre les arbres à zéro.
export const OWNER_STATE = {
  level: 10, gold: 20000, wood: 300, stone: 500,
  heroXp: { sword: xpForLevel(MAX_HERO_LEVEL), archer: xpForLevel(MAX_HERO_LEVEL), mage: xpForLevel(MAX_HERO_LEVEL) },
} as const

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
  // Château que les robots ne battent pas : pas de preuve de victoire à fabriquer (elle ne sert qu'à la publication par l'API).
  hard?: boolean
}

// Les châteaux se composent à partir de « postes de défense » : des motifs posés dans une salle de 7 × 5 cases, en
// coordonnées de la salle. Une case murée par le modèle de la salle, ou déjà prise, est simplement sautée.
type Post = readonly (readonly [number, number, string])[]

export const POSTS = {
  // Gardiens
  guards: [[4, 1, '1'], [4, 3, '1'], [6, 2, '1']],
  patrol: [[3, 0, '1'], [3, 4, '1'], [5, 1, '1'], [5, 3, '1']],
  archers: [[6, 0, '2'], [6, 4, '2'], [4, 2, '1']],
  volley: [[6, 0, '2'], [6, 4, '2'], [6, 2, '2'], [4, 0, '2']],
  bastion: [[1, 2, '4'], [5, 2, '3'], [3, 0, '1'], [3, 4, '1']],
  coven: [[6, 0, '6'], [6, 4, '6'], [4, 2, '4'], [2, 0, '6']],
  throne: [[4, 2, '5'], [3, 0, '1'], [3, 4, '1'], [6, 2, '3']],
  wardens: [[2, 2, '4'], [5, 0, '2'], [5, 4, '2'], [6, 2, '3']],
  // Pièges
  spikes: [[2, 0, '^'], [2, 1, '^'], [2, 2, '^'], [2, 3, '^'], [2, 4, '^']],
  carpet: [[1, 0, '^'], [1, 2, '^'], [1, 4, '^'], [3, 1, '^'], [3, 3, '^'], [5, 0, '^'], [5, 2, '^'], [5, 4, '^']],
  inferno: [[2, 1, 'F'], [4, 3, 'F'], [4, 0, 'F'], [2, 4, 'F'], [3, 2, 'G']],
  minefield: [[2, 0, 'X'], [2, 4, 'X'], [4, 2, 'X'], [6, 1, 'X'], [6, 3, 'X'], [3, 2, 'G']],
  blades: [[3, 0, 'W'], [3, 4, 'W'], [5, 2, 'V'], [1, 2, 'W']],
  gates: [[1, 2, 'H'], [5, 2, 'H'], [3, 0, 'H'], [3, 4, 'H'], [3, 2, '^']],
  web: [[1, 1, 'G'], [1, 3, 'G'], [2, 2, 'G'], [4, 0, 'G'], [4, 4, 'G']],
  barricades: [[5, 1, 'B'], [5, 2, 'B'], [5, 3, 'B']],
} satisfies Record<string, Post>

export type PostName = keyof typeof POSTS

// Une case de salle occupée : son modèle et les postes qu'on y installe.
export type Defense = readonly [slot: number, room: RoomTemplateId, ...posts: PostName[]]

// Château modulable : les salles données sur la grille de 4 × 4 (numérotées de gauche à droite puis de haut en bas), remplies
// avec leurs postes jusqu'à `share` du budget du niveau, sans dépasser ce que ce niveau a débloqué. Les salles sont servies à
// tour de rôle, un élément chacune, pour qu'aucune ne reste vide. La salle n occupe à partir de (1 + 8 × colonne, 1 + 6 × ligne).
// `edits` : retouches posées avant le remplissage, en coordonnées du château (porte fermée, trésor déplacé) ; leurs murs comptent.
export const fortress = (level: number, share: number, defenses: readonly Defense[], edits: readonly (readonly [number, number, string])[] = []): CastlePlan => {
  const rooms: RoomSlot[] = Array.from({ length: MODULAR_SLOTS }, () => null)
  for (const [slot, room] of defenses) rooms[slot] = room
  const base = emptyModularCastle(rooms)
  const layout = roomLayout(rooms)
  const rows = base.rows.map((row) => row.split(''))
  const { budget, unlocked } = limitsForLevel(level)
  const queues = defenses.map(([slot, , ...posts]) => {
    const origin = slotOrigin(slot, MODULAR_COLS)
    return posts.flatMap((post) => POSTS[post]).map(([dx, dy, tile]) => ({ x: origin.x + dx, y: origin.y + dy, inside: dx < ROOM_W && dy < ROOM_H, tile: tile as string }))
  })
  for (const [x, y, tile] of edits) (rows[y] as string[])[x] = tile
  let cost = planCost({ ...base, rows: rows.map((row) => row.join('')) })
  for (let i = 0; i < Math.max(...queues.map((q) => q.length)); i++) {
    for (const queue of queues) {
      const item = queue[i]
      if (!item || !item.inside || !unlocked?.has(item.tile)) continue
      const price = TILE_COSTS[item.tile] ?? 0
      if (cost + price > budget * share) continue
      const row = rows[item.y]
      if (layout[item.y]?.[item.x]?.kind !== 'floor' || row?.[item.x] !== '.') continue
      row[item.x] = item.tile
      cost += price
    }
  }
  return { ...base, rows: rows.map((row) => row.join('')) }
}

// Château du propriétaire à la remise à zéro : anneau de huit salles (deux chemins du départ au trésor), de quoi tester les niveaux élevés.
export const OWNER_PLAN: CastlePlan = fortress(5, 0.6, [
  [0, 'square', 'spikes'],
  [1, 'chicane', 'guards', 'web'],
  [2, 'pillars', 'archers', 'minefield'],
  [4, 'cross', 'bastion'],
  [6, 'arena', 'coven', 'inferno'],
  [8, 'corridors', 'patrol', 'blades'],
  [9, 'alcoves', 'wardens'],
  [10, 'nave', 'throne', 'gates'],
])

// Faux joueurs avec chacun son château, pour tester sans avoir besoin d'un second appareil.
// Du plus abordable (niveau 1, 4 salles) au plus redoutable (niveau 10, seize salles). Les robots ne battent que les trois premiers.
export const TESTERS: readonly Tester[] = [
  {
    username: 'Gaspard_Fer',
    level: 1,
    trophies: 90,
    gold: 320,
    note: 'Quatre salles en ligne : pointes, toiles, soldats et archers. Le premier à tenter.',
    plan: fortress(1, 0.7, [
      [0, 'square', 'spikes'],
      [1, 'corridors', 'guards', 'web'],
      [2, 'square', 'archers', 'carpet'],
      [3, 'square', 'patrol', 'barricades'],
    ]),
  },
  {
    username: 'Ysaure_Lune',
    level: 1,
    trophies: 100,
    gold: 80,
    note: 'Carré de salles : brasiers, pointes et soldats.',
    plan: fortress(1, 0.9, [
      [0, 'square', 'inferno'],
      [1, 'pillars', 'archers', 'carpet'],
      [4, 'arena', 'guards', 'spikes'],
      [5, 'square', 'patrol', 'barricades', 'inferno'],
    ]),
  },
  {
    username: 'Bram_Sylve',
    level: 2,
    trophies: 110,
    gold: 0,
    note: 'Cinq salles : mines et toiles, puis des archers derrière des pointes.',
    plan: fortress(2, 1, [
      [0, 'square', 'web'],
      [1, 'square', 'minefield', 'guards'],
      [2, 'nave', 'volley', 'carpet'],
      [6, 'square', 'bastion', 'spikes'],
      [5, 'pillars', 'patrol', 'inferno'],
    ]),
  },
  {
    username: 'Odile_Marne',
    level: 3,
    trophies: 130,
    gold: 150,
    note: 'Six salles en serpent : herses, boucliers et mages blancs.',
    hard: true,
    plan: fortress(3, 0.95, [
      [0, 'pillars', 'carpet'],
      [1, 'chicane', 'bastion', 'gates'],
      [2, 'nave', 'archers', 'spikes'],
      [6, 'alcoves', 'wardens', 'minefield'],
      [5, 'square', 'patrol', 'inferno'],
      [4, 'square', 'bastion', 'barricades', 'carpet'],
    ]),
  },
  {
    username: 'Roland_Acier',
    level: 3,
    trophies: 180,
    gold: 1200,
    shieldHours: 24,
    note: 'Forteresse de soldats et de boucliers ; protégée par un bouclier (grisée dans la liste).',
    hard: true,
    plan: fortress(3, 1, [
      [0, 'square', 'spikes'],
      [1, 'square', 'bastion', 'carpet'],
      [2, 'pillars', 'patrol', 'guards'],
      [4, 'arena', 'wardens', 'gates'],
      [5, 'square', 'bastion', 'inferno'],
      [6, 'square', 'guards', 'barricades', 'patrol'],
    ]),
  },
  {
    username: 'Edwige_Cendre',
    level: 4,
    trophies: 150,
    gold: 240,
    note: 'Lames horizontales et mages noirs sur deux rangées.',
    hard: true,
    plan: fortress(4, 0.95, [
      [0, 'square', 'spikes'],
      [1, 'chicane', 'blades', 'guards'],
      [2, 'square', 'coven', 'carpet'],
      [3, 'corridors', 'patrol', 'blades'],
      [7, 'square', 'coven', 'minefield'],
      [6, 'square', 'volley', 'inferno'],
      [5, 'pillars', 'bastion', 'gates'],
      [4, 'square', 'wardens', 'spikes'],
    ]),
  },
  {
    username: 'Thibault_Rivage',
    level: 3,
    trophies: 160,
    gold: 420,
    note: 'Porte du haut fermée : le chemin fait le tour par le bas avant d’atteindre le trésor, au cœur des couloirs.',
    hard: true,
    plan: fortress(
      3,
      0.9,
      [
        [0, 'cross', 'inferno'],
        [1, 'corridors', 'bastion', 'carpet'],
        [4, 'square', 'guards', 'gates'],
        [5, 'arena', 'wardens', 'minefield'],
      ],
      [[8, 3, '#'], [15, 9, '.'], [12, 3, 'T']],
    ),
  },
  {
    username: 'Aelis_Vent',
    level: 4,
    trophies: 170,
    gold: 800,
    note: 'Croix de salles : le trésor est dans le bras du bas, les autres bras sont des leurres.',
    hard: true,
    plan: fortress(4, 1, [
      [1, 'pillars', 'carpet'],
      [5, 'cross', 'bastion', 'inferno'],
      [4, 'chicane', 'guards', 'minefield'],
      [6, 'nave', 'coven', 'blades'],
      [7, 'square', 'patrol', 'wardens'],
      [9, 'alcoves', 'archers', 'gates'],
    ]),
  },
  {
    username: 'Mathilde_Brume',
    level: 5,
    trophies: 190,
    gold: 510,
    treasure: 400,
    note: 'Premier chef : lames verticales, mages noirs et herses ; trésor presque vidé (400).',
    hard: true,
    plan: fortress(5, 1, [
      [0, 'square', 'inferno'],
      [1, 'square', 'coven', 'blades'],
      [2, 'arena', 'patrol', 'gates'],
      [3, 'square', 'volley', 'minefield'],
      [7, 'square', 'bastion', 'carpet'],
      [6, 'pillars', 'wardens', 'spikes'],
      [5, 'square', 'guards', 'inferno'],
      [4, 'square', 'throne', 'blades'],
    ]),
  },
  {
    username: 'Corentin_Lac',
    level: 7,
    trophies: 220,
    gold: 1500,
    note: 'Serpent de douze salles : une longue marche, gardée partout.',
    hard: true,
    plan: fortress(7, 1, [
      [0, 'corridors', 'spikes'],
      [1, 'chicane', 'guards', 'web'],
      [2, 'arena', 'archers', 'carpet'],
      [3, 'square', 'bastion', 'minefield'],
      [7, 'pillars', 'patrol', 'inferno'],
      [6, 'nave', 'coven', 'spikes'],
      [5, 'square', 'volley', 'gates'],
      [4, 'alcoves', 'wardens', 'blades'],
      [8, 'square', 'guards', 'carpet'],
      [9, 'square', 'bastion', 'inferno'],
      [10, 'pillars', 'coven', 'minefield'],
      [11, 'nave', 'throne', 'barricades'],
    ]),
  },
  {
    username: 'Hildegarde_Roc',
    level: 8,
    trophies: 260,
    gold: 2200,
    note: 'Douze salles en bloc, deux chefs près du trésor.',
    hard: true,
    plan: fortress(8, 1, [
      [0, 'square', 'carpet'],
      [1, 'square', 'coven', 'spikes'],
      [2, 'square', 'patrol', 'inferno'],
      [3, 'square', 'volley', 'blades'],
      [4, 'pillars', 'bastion', 'minefield'],
      [5, 'arena', 'wardens', 'gates'],
      [6, 'cross', 'coven', 'inferno'],
      [7, 'square', 'patrol', 'carpet'],
      [8, 'square', 'guards', 'minefield'],
      [9, 'square', 'bastion', 'blades'],
      [10, 'square', 'throne', 'gates'],
      [11, 'square', 'throne', 'barricades'],
    ]),
  },
  {
    username: 'Gontran_Forteresse',
    level: 10,
    trophies: 320,
    gold: 3000,
    note: 'DONJON DES DONJONS : seize salles sur quatre rangées. Aucun robot n’en vient à bout.',
    hard: true,
    plan: fortress(10, 1, [
      [0, 'square', 'carpet'],
      [1, 'square', 'guards', 'web'],
      [2, 'pillars', 'archers', 'spikes'],
      [3, 'square', 'bastion', 'inferno'],
      [7, 'arena', 'coven', 'minefield'],
      [6, 'square', 'patrol', 'blades'],
      [5, 'nave', 'wardens', 'gates'],
      [4, 'square', 'volley', 'carpet'],
      [8, 'square', 'bastion', 'spikes'],
      [9, 'cross', 'coven', 'inferno'],
      [10, 'square', 'patrol', 'minefield'],
      [11, 'square', 'wardens', 'blades'],
      [15, 'square', 'coven', 'gates'],
      [14, 'square', 'bastion', 'carpet'],
      [13, 'pillars', 'throne', 'inferno'],
      [12, 'square', 'throne', 'guards', 'barricades'],
    ]),
  },
]
