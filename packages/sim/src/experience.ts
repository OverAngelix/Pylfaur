import { TICK_RATE } from './config.ts'
import { GUARDIAN_KINDS } from './content.ts'
import type { GuardianKind } from './content.ts'
import { MAX_HERO_LEVEL } from './talents.ts'
import type { RaidState, RaidStatus } from './types.ts'

// L'expérience d'un héros : gagnée en raid sur un château (même en perdant), elle fait monter son niveau, et chaque niveau donne des points
// à dépenser dans l'arbre de talents. Le niveau d'un héros ne dépasse jamais 5 fois celui du château du joueur : l'expérience au-delà du
// plafond est gardée, et le héros rattrape ses niveaux quand le château monte.

// --- Gain d'un raid ----------------------------------------------------------------------------------------------------------
// Une victoire rapporte 30. Une défaite (mort ou temps écoulé) rapporte 10 si le joueur est resté au moins 10 secondes : mourir tout de
// suite ne rapporte rien. Un raid abandonné ou jamais terminé (navigateur fermé) ne rapporte rien : il n'arrive pas jusqu'ici.
export const RAID_XP_LOSS = 10
export const RAID_XP_MIN_TICKS = 10 * TICK_RATE
export const RAID_XP_WIN = 30
// Réglage provisoire pour monter plus vite le temps d'équilibrer les niveaux : multiplie tout le gain d'un raid (1 = les valeurs ci-dessus).
export const XP_BOOST = 3

// Par ennemi vaincu, selon sa dangerosité.
export const KILL_XP: Record<GuardianKind, number> = { soldier: 2, bowman: 3, priest: 3, shield: 4, darkmage: 5, chief: 10 }

export type KillCount = Record<GuardianKind, number>

export const emptyKills = (): KillCount => Object.fromEntries(GUARDIAN_KINDS.map((kind) => [kind, 0])) as KillCount

// Gardiens vaincus à cet instant. Seul le héros fait tomber leurs points de vie à 0, et un gardien vaincu reste dans la liste.
export function raidKills(state: Pick<RaidState, 'guardians'>): KillCount {
  const kills = emptyKills()
  for (const g of state.guardians) if (g.hp <= 0) kills[g.kind]++
  return kills
}

export interface RaidOutcome {
  status: Exclude<RaidStatus, 'running'>
  ticks: number
  kills: KillCount
}

export function raidExperience(outcome: RaidOutcome): number {
  const outcomeXp = outcome.status === 'won' ? RAID_XP_WIN : outcome.ticks >= RAID_XP_MIN_TICKS ? RAID_XP_LOSS : 0
  const kills = GUARDIAN_KINDS.reduce((sum, kind) => sum + KILL_XP[kind] * outcome.kills[kind], 0)
  return (outcomeXp + kills) * XP_BOOST
}

// --- Niveaux -----------------------------------------------------------------------------------------------------------------
// Passer du niveau n au suivant demande 40 + 12 × n : 52 au premier, 628 au dernier ; environ 16 700 au total pour le niveau 50.
export const xpToNext = (level: number): number => 40 + 12 * level

const THRESHOLDS: readonly number[] = (() => {
  // THRESHOLDS[n - 1] = expérience totale pour atteindre le niveau n.
  const table = [0]
  for (let level = 1; level < MAX_HERO_LEVEL; level++) table.push((table[level - 1] as number) + xpToNext(level))
  return table
})()

// Expérience totale pour atteindre un niveau (le niveau 1 : 0).
export function xpForLevel(level: number): number {
  const clamped = Math.min(Math.max(Math.trunc(level), 1), MAX_HERO_LEVEL)
  return THRESHOLDS[clamped - 1] as number
}

// Niveau que l'expérience donnerait sans plafond.
export function levelFromXp(xp: number): number {
  let level = 1
  while (level < MAX_HERO_LEVEL && xp >= (THRESHOLDS[level] as number)) level++
  return level
}

// 5 niveaux de héros par niveau de château, jusqu'à 50.
export const LEVELS_PER_CASTLE_LEVEL = 5
export const heroLevelCap = (castleLevel: number): number => Math.min(MAX_HERO_LEVEL, LEVELS_PER_CASTLE_LEVEL * Math.max(1, Math.trunc(castleLevel)))

export const heroLevel = (xp: number, castleLevel: number): number => Math.min(levelFromXp(xp), heroLevelCap(castleLevel))

export interface HeroProgress {
  xp: number
  level: number
  // Niveau maximal permis par le château.
  cap: number
  // Expérience dans le niveau en cours, et ce qu'il faut pour le suivant (0 au niveau 50).
  xpInLevel: number
  xpForNext: number
  // L'expérience gagnée dépasse déjà ce que le château permet : il faut améliorer le château pour monter.
  blocked: boolean
}

export function heroProgress(xp: number, castleLevel: number): HeroProgress {
  const cap = heroLevelCap(castleLevel)
  const level = Math.min(levelFromXp(xp), cap)
  const atMax = level >= MAX_HERO_LEVEL
  return {
    xp,
    level,
    cap,
    xpInLevel: atMax ? 0 : Math.min(xp - xpForLevel(level), xpToNext(level)),
    xpForNext: atMax ? 0 : xpToNext(level),
    blocked: levelFromXp(xp) > cap,
  }
}
