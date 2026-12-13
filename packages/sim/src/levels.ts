import { CASTLE_HEIGHT, CASTLE_WIDTH } from './config.ts'
import { GUARDIANS, TRAPS } from './content.ts'
import type { GuardianKind, TrapKind } from './content.ts'
import type { CastleLimits } from './castle.ts'

// Niveaux de château (étape 4f) : tout est une donnée, réglable ici. Le niveau décide du nombre de salles, du budget de défense,
// du plafond du trésor et de ce qu'on a le droit de poser ; l'améliorer coûte de l'or et des matériaux.
export const MAX_LEVEL = 10

export interface LevelDef {
  level: number
  // Nombre maximal de salles (grille de 4 × 3 : 12 au plus).
  rooms: number
  // Budget de défense en points.
  budget: number
  // Plafond du trésor du château.
  treasureCap: number
  // Prix pour atteindre ce niveau depuis le précédent ; absent au niveau 1.
  upgrade?: { gold: number; materials: number }
}

export const CASTLE_LEVELS: readonly LevelDef[] = [
  { level: 1, rooms: 4, budget: 60, treasureCap: 1000 },
  { level: 2, rooms: 4, budget: 70, treasureCap: 1000, upgrade: { gold: 600, materials: 20 } },
  { level: 3, rooms: 6, budget: 80, treasureCap: 3000, upgrade: { gold: 1000, materials: 40 } },
  { level: 4, rooms: 6, budget: 95, treasureCap: 3000, upgrade: { gold: 3500, materials: 70 } },
  { level: 5, rooms: 8, budget: 110, treasureCap: 6000, upgrade: { gold: 3800, materials: 110 } },
  { level: 6, rooms: 8, budget: 125, treasureCap: 6000, upgrade: { gold: 15000, materials: 160 } },
  { level: 7, rooms: 10, budget: 140, treasureCap: 10000, upgrade: { gold: 22500, materials: 220 } },
  { level: 8, rooms: 10, budget: 160, treasureCap: 10000, upgrade: { gold: 75000, materials: 300 } },
  { level: 9, rooms: 12, budget: 180, treasureCap: 15000, upgrade: { gold: 88000, materials: 380 } },
  { level: 10, rooms: 12, budget: 200, treasureCap: 15000, upgrade: { gold: 170000, materials: 440 } },
]

export function isValidLevel(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_LEVEL
}

export function levelDef(level: number): LevelDef {
  const def = CASTLE_LEVELS[level - 1]
  if (!isValidLevel(level) || !def) throw new RangeError(`Niveau inconnu : ${level}`)
  return def
}

export const treasureCapOf = (level: number): number => levelDef(level).treasureCap

// Niveau à partir duquel chaque contenu se pose, et son nom pour les messages.
const TRAP_UNLOCK: Record<TrapKind, { level: number; name: string }> = {
  spikes: { level: 1, name: 'Pointes' },
  glue: { level: 1, name: 'Toile' },
  fire: { level: 2, name: 'Brasier' },
  mine: { level: 3, name: 'Mine' },
  gate: { level: 4, name: 'Herse' },
  'blade-h': { level: 5, name: 'Lame horizontale' },
  'blade-v': { level: 6, name: 'Lame verticale' },
}

const GUARDIAN_UNLOCK: Record<GuardianKind, { level: number; name: string }> = {
  soldier: { level: 1, name: 'Soldat' },
  bowman: { level: 2, name: 'Archer' },
  priest: { level: 3, name: 'Mage blanc' },
  shield: { level: 4, name: 'Bouclier' },
  darkmage: { level: 6, name: 'Mage noir' },
  chief: { level: 8, name: 'Chef' },
}

// Par caractère du plan : la barricade, les pièges et les gardiens.
export const CONTENT_UNLOCKS: Readonly<Record<string, { level: number; name: string }>> = {
  B: { level: 1, name: 'Barricade' },
  ...Object.fromEntries((Object.keys(TRAP_UNLOCK) as TrapKind[]).map((kind) => [TRAPS[kind].char, TRAP_UNLOCK[kind]])),
  ...Object.fromEntries((Object.keys(GUARDIAN_UNLOCK) as GuardianKind[]).map((kind) => [GUARDIANS[kind].char, GUARDIAN_UNLOCK[kind]])),
}

// Contenus posables au niveau donné (caractères du plan).
export function unlockedChars(level: number): Set<string> {
  return new Set(Object.entries(CONTENT_UNLOCKS).filter(([, unlock]) => unlock.level <= level).map(([char]) => char))
}

// Ce que ce niveau apporte de nouveau comme contenu, pour l'afficher.
export function newContentAt(level: number): { kind: 'barricade' | TrapKind | GuardianKind; name: string }[] {
  const out: { kind: 'barricade' | TrapKind | GuardianKind; name: string }[] = []
  if (level === 1) out.push({ kind: 'barricade', name: 'Barricade' })
  for (const kind of Object.keys(TRAP_UNLOCK) as TrapKind[]) if (TRAP_UNLOCK[kind].level === level) out.push({ kind, name: TRAP_UNLOCK[kind].name })
  for (const kind of Object.keys(GUARDIAN_UNLOCK) as GuardianKind[]) if (GUARDIAN_UNLOCK[kind].level === level) out.push({ kind, name: GUARDIAN_UNLOCK[kind].name })
  return out
}

// Limites d'un château de ce niveau, à passer à `validateCastle` (serveur à la publication, éditeur à l'écran).
export function limitsForLevel(level: number): CastleLimits {
  const def = levelDef(level)
  return { width: CASTLE_WIDTH, height: CASTLE_HEIGHT, budget: def.budget, maxRooms: def.rooms, unlocked: unlockedChars(level) }
}

// Prix pour passer au niveau suivant, ou null au niveau maximum.
export function nextUpgrade(level: number): { level: number; gold: number; materials: number } | null {
  const next = CASTLE_LEVELS[level]
  return next?.upgrade ? { level: next.level, ...next.upgrade } : null
}

export function canUpgrade(level: number, gold: number, materials: number): boolean {
  const next = nextUpgrade(level)
  return next !== null && gold >= next.gold && materials >= next.materials
}
