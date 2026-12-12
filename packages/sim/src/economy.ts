import {
  LOOT_MAX_PERCENT_OF_CAP,
  LOOT_PERCENT,
  MATERIALS_CAP_PER_LEVEL,
  MATERIALS_LOOT_BASE,
  MATERIALS_PER_HOUR_PER_LEVEL,
  MAX_RAIDS_PER_CASTLE_PER_WINDOW,
  MAX_RAIDS_PER_WINDOW,
  REPUBLISH_COOLDOWN_MINUTES,
  SHIELD_MINUTES,
  TREASURE_CAP,
  TREASURE_INCOME_PERCENT_PER_HOUR,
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

// Revenu passif calculé à la lecture. Seules les unités entières sont comptées : la fraction d'heure restante
// reste « en cours », si bien que lire souvent ou rarement donne le même résultat.
function regenerate(amount: number, sinceMs: number, nowMs: number, cap: number, perHour: number): Treasure {
  assertCount('amount', amount)
  assertCount('sinceMs', sinceMs)
  assertCount('nowMs', nowMs)
  assertCount('cap', cap)
  if (nowMs <= sinceMs || perHour <= 0) return { amount, atMs: nowMs <= sinceMs ? sinceMs : nowMs }
  if (amount >= cap) return { amount, atMs: nowMs }
  const gained = Math.floor(((nowMs - sinceMs) * perHour) / HOUR_MS)
  const next = Math.min(cap, amount + gained)
  if (next >= cap) return { amount: next, atMs: nowMs }
  return { amount: next, atMs: sinceMs + Math.floor((gained * HOUR_MS) / perHour) }
}

// Le plafond est celui du niveau du château ; sans précision, celui du niveau 1.
export function regenerateTreasure(amount: number, sinceMs: number, nowMs: number, cap: number = TREASURE_CAP): Treasure {
  return regenerate(amount, sinceMs, nowMs, cap, (cap * TREASURE_INCOME_PERCENT_PER_HOUR) / 100)
}

// Butin d'un raid réussi : un pourcentage du trésor, plafonné (par le plafond du château pillé), jamais plus que le trésor.
export function lootOf(treasure: number, cap: number = TREASURE_CAP): number {
  assertCount('treasure', treasure)
  assertCount('cap', cap)
  return Math.min(Math.floor((treasure * LOOT_PERCENT) / 100), Math.floor((cap * LOOT_MAX_PERCENT_OF_CAP) / 100), treasure)
}

// Matériaux : le château en produit chaque heure selon son niveau, jusqu'à un plafond ; un raid gagné en rapporte en plus.
export function materialsCapOf(level: number): number {
  assertCount('level', level)
  return MATERIALS_CAP_PER_LEVEL * level
}

export function regenerateMaterials(amount: number, sinceMs: number, nowMs: number, level: number): Treasure {
  return regenerate(amount, sinceMs, nowMs, materialsCapOf(level), MATERIALS_PER_HOUR_PER_LEVEL * level)
}

export function materialsLoot(defenderLevel: number): number {
  assertCount('defenderLevel', defenderLevel)
  return MATERIALS_LOOT_BASE + defenderLevel
}

export interface SettlementInput {
  won: boolean
  treasure: number
  // Plafond du trésor du château pillé (selon son niveau) ; sans valeur, celui du niveau 1.
  treasureCap?: number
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
  const loot = input.won ? lootOf(input.treasure, input.treasureCap) : 0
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
