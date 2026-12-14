import { BARRICADE_COST, CASTLE_BUDGET, CASTLE_HEIGHT, CASTLE_WIDTH } from './config.ts'
import { GUARDIANS, GUARDIAN_KINDS, TRAPS, TRAP_KINDS } from './content.ts'
import { CONTENT_UNLOCKS } from './levels.ts'
import { parseRoom } from './room.ts'
import {
  DEFAULT_MODULAR_ROOMS, DOOR_CLOSE_COST, MODULAR_SLOTS, ROOM_SLOTS, V5_SLOTS, WALL_COST, emptyRoomRows, gridOf, isRoomTemplateId, occupiedSlots, roomLayout, roomsConnected, startCellOf,
} from './rooms.ts'
import type { RoomSlot, RoomTemplateId } from './rooms.ts'
import type { Room } from './types.ts'

// Version 2 : les types de pièges (brasier, toile, herse, lames, mine). Les plans de la version 1 n'utilisent que des
// caractères qui n'ont pas changé de sens : ils restent valides tels quels, sans migration.
// Version 3 : les gardiens (chiffres 1 à 5). Version 4 : un carré de salles prédéfinies (rooms.ts) ; les versions 1 à 3 sont des
// grilles libres de 15 × 9, toujours valides et jouables.
// Version 5 : les salles se placent librement sur une grille de 4 × 3 cases de salle (certaines restent vides).
export const FREE_CASTLE_VERSION = 3
export const ROOM_CASTLE_VERSION = 4
export const MODULAR_CASTLE_VERSION = 5
// Version 6 : la grille modulable avec une quatrième rangée de salles (4 × 4, soit 16 salles).
export const GRAND_CASTLE_VERSION = 6
// Version produite par l'éditeur. Un château en version 5 s'y convertit sans rien perdre (upgradeCastlePlan).
export const CASTLE_VERSION = GRAND_CASTLE_VERSION
const SUPPORTED_VERSIONS: readonly number[] = [1, 2, 3, 4, 5, 6]
// Plus petit château modulable : le départ et le trésor, chacun dans sa salle.
export const MIN_ROOMS = 2

const isModularVersion = (version: unknown): version is 5 | 6 => version === MODULAR_CASTLE_VERSION || version === GRAND_CASTLE_VERSION
const isRoomVersion = (version: unknown): version is 4 | 5 | 6 => version === ROOM_CASTLE_VERSION || isModularVersion(version)
const slotsOf = (version: 4 | 5 | 6): number => (version === ROOM_CASTLE_VERSION ? ROOM_SLOTS : version === MODULAR_CASTLE_VERSION ? V5_SLOTS : MODULAR_SLOTS)
// Aucun gardien à moins de cette distance (en cases, la plus grande des deux différences) du départ.
export const GUARDIAN_MIN_START_DISTANCE = 3

// Plan d'un château : les lignes utilisent la légende de la salle (# mur, . sol, S départ, T trésor, B barricade, un
// caractère par piège).
// Le format est donc lisible, compact et directement jouable.
export interface CastlePlan {
  version: number
  rows: string[]
  // Versions 4 à 6 : le modèle de chaque case de salle, dans l'ordre de lecture ; en versions 5 et 6, null pour une case vide.
  rooms?: (string | null)[]
}

export type CastleErrorCode =
  | 'invalid-format' | 'version' | 'size' | 'border' | 'unknown-tile'
  | 'start' | 'treasure' | 'budget' | 'no-path' | 'guardian-near-start' | 'rooms' | 'layout' | 'floor' | 'locked'

export interface CastleError {
  code: CastleErrorCode
  message: string
}

export interface CastleLimits {
  width: number
  height: number
  budget: number
  // Nombre maximal de salles d'un château modulable (version 5) ; sans valeur, toute la grille.
  maxRooms?: number
  // Contenus posables (caractères du plan : barricade, pièges, gardiens) ; sans valeur, tout est permis (niveau du château : levels.ts).
  unlocked?: ReadonlySet<string>
}

export const DEFAULT_CASTLE_LIMITS: Readonly<CastleLimits> = { width: CASTLE_WIDTH, height: CASTLE_HEIGHT, budget: CASTLE_BUDGET }

// Un château déjà publié se rejoue quel que soit son prix : le budget, le nombre de salles et les contenus débloqués se vérifient à la publication,
// avec le niveau de son propriétaire. Au raid, seules les règles de forme comptent (plan lisible, chemin jusqu'au trésor…).
export const PLAYABLE_LIMITS: Readonly<CastleLimits> = { ...DEFAULT_CASTLE_LIMITS, budget: Number.POSITIVE_INFINITY }

// `cost` est toujours renseigné (0 si le format est illisible) : l'éditeur l'affiche même pour un plan incomplet.
export type CastleValidation =
  | { ok: true; errors: []; cost: number; room: Room }
  | { ok: false; errors: CastleError[]; cost: number; room: null }

export const TILE_COSTS: Readonly<Record<string, number>> = {
  B: BARRICADE_COST,
  ...Object.fromEntries(TRAP_KINDS.map((kind) => [TRAPS[kind].char, TRAPS[kind].cost])),
  ...Object.fromEntries(GUARDIAN_KINDS.map((kind) => [GUARDIANS[kind].char, GUARDIANS[kind].cost])),
}

const KNOWN_TILES = new Set(['#', '.', 'S', 'T', 'B', ...TRAP_KINDS.map((kind) => TRAPS[kind].char), ...GUARDIAN_KINDS.map((kind) => GUARDIANS[kind].char)])

export function castleCost(rows: readonly string[]): number {
  let cost = 0
  for (const row of rows) for (const tile of row) cost += TILE_COSTS[tile] ?? 0
  return cost
}

function validRooms(version: unknown, rooms: unknown): rooms is RoomSlot[] {
  if (!Array.isArray(rooms) || !isRoomVersion(version) || rooms.length !== slotsOf(version)) return false
  return rooms.every((room) => isRoomTemplateId(room) || (room === null && isModularVersion(version)))
}

// Coût d'un plan : contenus, plus (versions 4 et 5) les murs ajoutés et les portes fermées.
export function planCost(plan: CastlePlan): number {
  let cost = castleCost(plan.rows)
  if (!isRoomVersion(plan.version) || !validRooms(plan.version, plan.rooms)) return cost
  const layout = roomLayout(plan.rooms)
  plan.rows.forEach((row, y) =>
    [...row].forEach((tile, x) => {
      const kind = layout[y]?.[x]?.kind
      if (tile === '#' && kind === 'door') cost += DOOR_CLOSE_COST
      else if (tile === '#' && kind === 'floor') cost += WALL_COST
    }),
  )
  return cost
}

// Coût d'une pose sur une case, selon la nature de la case (versions 4 et 5).
export function tileCostAt(tile: string, kind: 'border' | 'wall' | 'floor' | 'door'): number {
  if (tile === '#') return kind === 'door' ? DOOR_CLOSE_COST : kind === 'floor' ? WALL_COST : 0
  return TILE_COSTS[tile] ?? 0
}

// Château libre de départ (versions 1 à 3) : contour en murs, départ et trésor aux deux coins opposés, aucun coût.
export function emptyCastle(limits: CastleLimits = DEFAULT_CASTLE_LIMITS): CastlePlan {
  const { width, height } = limits
  const rows = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return '#'
      if (x === 1 && y === 1) return 'S'
      if (x === width - 2 && y === height - 2) return 'T'
      return '.'
    }).join(''),
  )
  return { version: FREE_CASTLE_VERSION, rows }
}

// Château neuf de la version 4 : quatre salles carrées, aucun coût.
export function emptyRoomCastle(rooms: readonly RoomTemplateId[] = ['square', 'square', 'square', 'square']): CastlePlan {
  return { version: ROOM_CASTLE_VERSION, rooms: [...rooms], rows: emptyRoomRows(rooms) }
}

// Château neuf modulable : les salles données, les autres cases vides, aucun coût. Douze cases de salle donnent la
// version 5, seize la version actuelle.
export function emptyModularCastle(rooms: readonly RoomSlot[] = DEFAULT_MODULAR_ROOMS): CastlePlan {
  const version = rooms.length === V5_SLOTS ? MODULAR_CASTLE_VERSION : GRAND_CASTLE_VERSION
  return { version, rooms: [...rooms], rows: emptyRoomRows(rooms) }
}

// Passe un château modulable de la version 5 à la version actuelle : une rangée de salles vides en plus, en bas.
// Les autres plans sont rendus tels quels.
export function upgradeCastlePlan(plan: CastlePlan): CastlePlan {
  if (plan.version !== MODULAR_CASTLE_VERSION || !validRooms(plan.version, plan.rooms)) return plan
  const rooms: RoomSlot[] = [...(plan.rooms as RoomSlot[]), ...Array<RoomSlot>(MODULAR_SLOTS - V5_SLOTS).fill(null)]
  // Les lignes ajoutées ne sont que des murs (séparation, salles vides et contour) : rien ne bouge au-dessus.
  const { width, height } = gridOf(MODULAR_SLOTS) as NonNullable<ReturnType<typeof gridOf>>
  const extra = Array<string>(Math.max(0, height - plan.rows.length)).fill('#'.repeat(width))
  return { version: GRAND_CASTLE_VERSION, rooms, rows: [...plan.rows, ...extra] }
}

// Un chemin existe-t-il du départ au trésor ? Seuls les murs bloquent : barricades et pièges se franchissent.
function hasPath(rows: readonly string[], width: number, height: number): boolean {
  const find = (tile: string): [number, number] | null => {
    for (let y = 0; y < height; y++) {
      const x = rows[y]?.indexOf(tile) ?? -1
      if (x >= 0) return [x, y]
    }
    return null
  }
  const start = find('S')
  const treasure = find('T')
  if (!start || !treasure) return false

  const seen = new Set<number>([start[1] * width + start[0]])
  const queue: [number, number][] = [start]
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i] as [number, number]
    if (x === treasure[0] && y === treasure[1]) return true
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
      const key = ny * width + nx
      if (seen.has(key) || rows[ny]?.[nx] === '#') continue
      seen.add(key)
      queue.push([nx, ny])
    }
  }
  return false
}

function countTile(rows: readonly string[], tile: string): number {
  let n = 0
  for (const row of rows) for (const t of row) if (t === tile) n++
  return n
}

const CONTENT_TILES = new Set(['B', ...TRAP_KINDS.map((kind) => TRAPS[kind].char), ...GUARDIAN_KINDS.map((kind) => GUARDIANS[kind].char)])

// Versions 4 et 5 : le plan doit être l'assemblage des salles choisies, avec seulement les ajouts permis.
function layoutErrors(lines: readonly string[], rooms: readonly RoomSlot[]): CastleError[] {
  const layout = roomLayout(rooms)
  const startCell = startCellOf(rooms)
  const firstRoom = occupiedSlots(rooms)[0]
  const errors: CastleError[] = []
  let fixed = false
  let misplaced = false
  let treasureOutside = false
  lines.forEach((row, y) =>
    [...row].forEach((tile, x) => {
      const cell = layout[y]?.[x]
      if (!cell) return
      const isStart = x === startCell.x && y === startCell.y
      if (isStart) {
        if (tile !== 'S') fixed = true
      } else if (tile === 'S') fixed = true
      else if (cell.kind === 'border' || cell.kind === 'wall') {
        if (tile !== '#') fixed = true
      } else if (tile === 'T') {
        if (cell.kind === 'door' || cell.slot === firstRoom) treasureOutside = true
      } else if (CONTENT_TILES.has(tile)) {
        if (cell.kind !== 'floor') misplaced = true
      }
    }),
  )
  if (fixed) errors.push({ code: 'layout', message: 'Les murs des salles et le départ ne se déplacent pas.' })
  if (misplaced) errors.push({ code: 'floor', message: 'Les pièges, gardiens et barricades se posent sur le sol d’une salle, pas sur une porte.' })
  if (treasureOutside) errors.push({ code: 'layout', message: 'Le trésor se pose dans une autre salle que celle du départ, pas sur une porte.' })
  return errors
}

// Valide un plan reçu de n'importe où (éditeur, serveur) et remonte toutes les erreurs d'un coup.
export function validateCastle(plan: unknown, limits: CastleLimits = DEFAULT_CASTLE_LIMITS): CastleValidation {
  const fail = (errors: CastleError[], cost = 0): CastleValidation => ({ ok: false, errors, cost, room: null })
  const { budget } = limits
  let { width, height } = limits

  if (typeof plan !== 'object' || plan === null || Array.isArray(plan)) {
    return fail([{ code: 'invalid-format', message: 'Le château est illisible.' }])
  }
  const { version, rows, rooms } = plan as Record<string, unknown>
  if (!Array.isArray(rows) || rows.some((r) => typeof r !== 'string')) {
    return fail([{ code: 'invalid-format', message: 'Les lignes du château sont illisibles.' }])
  }
  if (typeof version !== 'number' || !SUPPORTED_VERSIONS.includes(version)) {
    return fail([{ code: 'version', message: `Version ${String(version)} non gérée.` }])
  }

  const lines = rows as string[]
  const roomPlan = isRoomVersion(version)
  if (roomPlan) {
    if (!validRooms(version, rooms)) {
      const message = version === ROOM_CASTLE_VERSION
        ? `Il faut ${ROOM_SLOTS} salles, chacune d’un modèle connu.`
        : `Il faut ${slotsOf(version as 5 | 6)} cases de salle, chacune vide ou d’un modèle connu.`
      return fail([{ code: 'rooms', message }], castleCost(lines))
    }
    const grid = gridOf(rooms.length) as NonNullable<ReturnType<typeof gridOf>>
    width = grid.width
    height = grid.height
    if (isModularVersion(version)) {
      const count = occupiedSlots(rooms).length
      const maxRooms = limits.maxRooms ?? rooms.length
      const problem = count < MIN_ROOMS ? `Il faut au moins ${MIN_ROOMS} salles.` : count > maxRooms ? `Ton niveau permet ${maxRooms} salles, il y en a ${count}.` : !roomsConnected(rooms) ? 'Les salles doivent se toucher : un seul château, d’un seul bloc.' : null
      if (problem) return fail([{ code: 'rooms', message: problem }], castleCost(lines))
    }
  }
  const cost = planCost({ version: version as number, rows: lines, ...(roomPlan ? { rooms: rooms as string[] } : {}) })
  if (lines.length !== height || lines.some((r) => r.length !== width)) {
    return fail([{ code: 'size', message: `Le château doit faire ${width} × ${height} cases.` }], cost)
  }

  const errors: CastleError[] = []
  const unknown = lines.flatMap((row) => [...row]).find((t) => !KNOWN_TILES.has(t))
  if (unknown !== undefined) errors.push({ code: 'unknown-tile', message: `Case inconnue « ${unknown} ».` })

  if (limits.unlocked && unknown === undefined) {
    const locked = new Map<string, string>()
    for (const char of new Set(lines.flatMap((row) => [...row]))) {
      const unlock = CONTENT_UNLOCKS[char]
      if (unlock && !limits.unlocked.has(char)) locked.set(char, `${unlock.name} (niveau ${unlock.level})`)
    }
    if (locked.size > 0) errors.push({ code: 'locked', message: `Contenu verrouillé : ${[...locked.values()].join(', ')}.` })
  }

  const borderOpen = lines.some((row, y) =>
    [...row].some((t, x) => (x === 0 || y === 0 || x === width - 1 || y === height - 1) && t !== '#'),
  )
  if (borderOpen) errors.push({ code: 'border', message: 'Le contour du château doit rester en murs.' })

  if (roomPlan && unknown === undefined) errors.push(...layoutErrors(lines, rooms as RoomSlot[]))

  const starts = countTile(lines, 'S')
  if (starts !== 1) errors.push({ code: 'start', message: starts === 0 ? 'Il manque le départ.' : 'Un seul départ est permis.' })
  const treasures = countTile(lines, 'T')
  if (treasures !== 1) errors.push({ code: 'treasure', message: treasures === 0 ? 'Il manque le trésor.' : 'Un seul trésor est permis.' })

  if (starts === 1 && !errors.some((e) => e.code === 'unknown-tile')) {
    const guardianChars = new Set(GUARDIAN_KINDS.map((kind) => GUARDIANS[kind].char))
    const sy = lines.findIndex((row) => row.includes('S'))
    const sx = (lines[sy] as string).indexOf('S')
    const tooClose = lines.some((row, y) =>
      [...row].some((t, x) => guardianChars.has(t) && Math.max(Math.abs(x - sx), Math.abs(y - sy)) < GUARDIAN_MIN_START_DISTANCE),
    )
    if (tooClose) errors.push({ code: 'guardian-near-start', message: `Aucun gardien à moins de ${GUARDIAN_MIN_START_DISTANCE} cases du départ.` })
  }

  if (cost > budget) errors.push({ code: 'budget', message: `Budget dépassé : ${cost} points sur ${budget}.` })
  if (starts === 1 && treasures === 1 && !errors.some((e) => e.code === 'unknown-tile') && !hasPath(lines, width, height)) {
    errors.push({ code: 'no-path', message: 'Aucun chemin ne mène du départ au trésor.' })
  }

  if (errors.length > 0) return fail(errors, cost)
  return { ok: true, errors: [], cost, room: parseRoom(lines) }
}
