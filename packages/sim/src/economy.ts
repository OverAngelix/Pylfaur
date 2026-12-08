import {
  LOOT_MAX,
  LOOT_PERCENT,
  MAX_RAIDS_PER_CASTLE_PER_WINDOW,
  MAX_RAIDS_PER_WINDOW,
  REPUBLISH_COOLDOWN_MINUTES,
  SHIELD_MINUTES,
  TREASURE_CAP,
  TREASURE_INCOME_PER_HOUR,
  TROPHIES_ATTACKER_LOSS,
  TROPHIES_ATTACKER_WIN,
  TROPHIES_DEFENDER_HOLD,
  TROPHIES_DEFENDER_LOSS,
} from './config.ts'

// Règles d'économie : fonctions pures en entiers. Les instants sont des millisecondes passées par l'appelant
// (jamais d'horloge ici), ce qui garde le serveur testable sans attendre.
const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000

function assertCount(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} doit être un entier positif ou nul : ${value}`)
}

export interface Treasure {
  amount: number
  // Instant jusqu'auquel le revenu a déjà été compté.
  atMs: number
}

// Revenu passif calculé à la lecture. Seules les unités d'or entières sont comptées : la fraction d'heure restante
// reste « en cours », si bien que lire souvent ou rarement donne le même résultat.
export function regenerateTreasure(amount: number, sinceMs: number, nowMs: number): Treasure {
  assertCount('amount', amount)
  assertCount('sinceMs', sinceMs)
  assertCount('nowMs', nowMs)
  if (nowMs <= sinceMs) return { amount, atMs: sinceMs }
  if (amount >= TREASURE_CAP) return { amount, atMs: nowMs }
  const gained = Math.floor(((nowMs - sinceMs) * TREASURE_INCOME_PER_HOUR) / HOUR_MS)
  const next = Math.min(TREASURE_CAP, amount + gained)
  if (next >= TREASURE_CAP) return { amount: next, atMs: nowMs }
  return { amount: next, atMs: sinceMs + Math.floor((gained * HOUR_MS) / TREASURE_INCOME_PER_HOUR) }
}

// Butin d'un raid réussi : un pourcentage du trésor, plafonné, jamais plus que le trésor.
export function lootOf(treasure: number): number {
  assertCount('treasure', treasure)
  return Math.min(Math.floor((treasure * LOOT_PERCENT) / 100), LOOT_MAX, treasure)
}

export interface SettlementInput {
  won: boolean
  treasure: number
  attackerTrophies: number
  defenderTrophies: number
}

export interface Settlement {
  // Or déplacé du trésor du défenseur vers la bourse de l'attaquant.
  loot: number
  treasure: number
  attackerTrophies: number
  defenderTrophies: number
  // Variations réellement appliquées (après le plancher à 0).
  attackerDelta: number
  defenderDelta: number
  // Un bouclier protège le château après un pillage réussi seulement.
  shield: boolean
}

export function settleRaid(input: SettlementInput): Settlement {
  assertCount('treasure', input.treasure)
  assertCount('attackerTrophies', input.attackerTrophies)
  assertCount('defenderTrophies', input.defenderTrophies)
  const loot = input.won ? lootOf(input.treasure) : 0
  const attackerTrophies = Math.max(0, input.attackerTrophies + (input.won ? TROPHIES_ATTACKER_WIN : TROPHIES_ATTACKER_LOSS))
  const defenderTrophies = Math.max(0, input.defenderTrophies + (input.won ? TROPHIES_DEFENDER_LOSS : TROPHIES_DEFENDER_HOLD))
  return {
    loot,
    treasure: input.treasure - loot,
    attackerTrophies,
    defenderTrophies,
    attackerDelta: attackerTrophies - input.attackerTrophies,
    defenderDelta: defenderTrophies - input.defenderTrophies,
    shield: input.won,
  }
}

export function shieldUntilMs(nowMs: number): number {
  assertCount('nowMs', nowMs)
  return nowMs + SHIELD_MINUTES * MINUTE_MS
}

export type RaidRefusal = 'shielded' | 'castle-quota' | 'daily-quota'

export type RaidPermission = { ok: true } | { ok: false; reason: RaidRefusal; retryAfterMs?: number }

export interface RaidAttempt {
  nowMs: number
  shieldUntilMs: number | null
  // Raids déjà lancés par cet attaquant sur la fenêtre glissante : sur ce château, puis au total.
  raidsOnCastle: number
  raidsTotal: number
}

// Le bouclier passe avant les quotas : c'est la raison la plus utile à afficher (il se lève tout seul).
export function checkRaidAllowed(attempt: RaidAttempt): RaidPermission {
  assertCount('raidsOnCastle', attempt.raidsOnCastle)
  assertCount('raidsTotal', attempt.raidsTotal)
  if (attempt.shieldUntilMs !== null && attempt.shieldUntilMs > attempt.nowMs) {
    return { ok: false, reason: 'shielded', retryAfterMs: attempt.shieldUntilMs - attempt.nowMs }
  }
  if (attempt.raidsOnCastle >= MAX_RAIDS_PER_CASTLE_PER_WINDOW) return { ok: false, reason: 'castle-quota' }
  if (attempt.raidsTotal >= MAX_RAIDS_PER_WINDOW) return { ok: false, reason: 'daily-quota' }
  return { ok: true }
}

// Temps restant avant de pouvoir republier un château (0 = tout de suite).
export function republishWaitMs(lastPublishedMs: number, nowMs: number): number {
  assertCount('lastPublishedMs', lastPublishedMs)
  assertCount('nowMs', nowMs)
  return Math.max(0, lastPublishedMs + REPUBLISH_COOLDOWN_MINUTES * MINUTE_MS - nowMs)
}
