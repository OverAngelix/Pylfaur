import { randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import {
  QUOTA_WINDOW_HOURS,
  RAID_VALIDITY_MINUTES,
  checkRaidAllowed,
  regenerateTreasure,
  runRaid,
  settleRaid,
  shieldUntilMs,
  validateCastle,
} from '@castle-raid/sim'
import type { CastlePlan, RaidRefusal, RaidResult, Replay, Room } from '@castle-raid/sim'
import type { CastleStore } from './castle-store.ts'
import { inTransaction } from './db.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

export interface StartedRaid {
  id: string
  seed: number
  castleId: string
  plan: CastlePlan
  expiresAt: string
}

export type StartOutcome =
  | { ok: true; raid: StartedRaid }
  | { ok: false; reason: 'castle-not-found' | 'own-castle' | 'unreadable-castle' }
  | { ok: false; reason: RaidRefusal; retryAfterMs?: number }

export interface Settlement {
  loot: number
  attackerDelta: number
  // Valeurs de l'attaquant après le raid.
  attackerTrophies: number
  gold: number
  shielded: boolean
}

export type FinishOutcome =
  | { ok: true; result: RaidResult; match: boolean | null; settlement: Settlement }
  | { ok: false; reason: 'not-found' | 'already-finished' | 'expired' | 'seed-mismatch' }

interface RaidRow {
  id: string
  attacker_id: string
  defender_id: string
  castle_id: string
  seed: number
  plan: string
  status: string
  expires_at: string
}

function sameResult(a: RaidResult, b: RaidResult): boolean {
  return a.status === b.status && a.ticks === b.ticks && a.hp === b.hp && a.hash === b.hash
}

// Déroulement serveur d'un raid : lancement (graine tirée ici, bouclier et quotas vérifiés), puis règlement
// (replay rejoué avec cette graine, butin, trophées, bouclier) dans une seule transaction.
// Tout est synchrone : deux raids ne peuvent pas se régler en même temps sur la même base.
export class RaidStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly castles: CastleStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  start(attackerId: string, castleId: string): StartOutcome {
    const castle = this.castles.get(castleId)
    if (!castle) return { ok: false, reason: 'castle-not-found' }
    if (castle.ownerId === attackerId) return { ok: false, reason: 'own-castle' }
    if (!validateCastle(castle.plan).ok) return { ok: false, reason: 'unreadable-castle' }

    return inTransaction(this.db, () => {
      this.sweepExpired()
      const nowMs = this.now().getTime()
      const windowStart = new Date(nowMs - QUOTA_WINDOW_HOURS * HOUR).toISOString()
      const total = this.db.prepare('SELECT COUNT(*) AS n FROM raids WHERE attacker_id = ? AND started_at > ?').get(attackerId, windowStart) as { n: number }
      const onCastle = this.db
        .prepare('SELECT COUNT(*) AS n FROM raids WHERE attacker_id = ? AND castle_id = ? AND started_at > ?')
        .get(attackerId, castleId, windowStart) as { n: number }
      const shield = this.castles.economyOf(castleId)?.shieldUntil ?? null
      const permission = checkRaidAllowed({
        nowMs,
        shieldUntilMs: shield === null ? null : Date.parse(shield),
        raidsOnCastle: onCastle.n,
        raidsTotal: total.n,
      })
      if (!permission.ok) return { ok: false, reason: permission.reason, retryAfterMs: permission.retryAfterMs }

      // Un seul raid ouvert à la fois : en lancer un autre abandonne le précédent. Sans cela, on pourrait
      // regarder plusieurs graines et ne terminer que la meilleure.
      this.abandonOpenRaids(attackerId)

      const id = randomBytes(9).toString('base64url')
      const seed = randomBytes(4).readUInt32BE()
      const startedAt = new Date(nowMs).toISOString()
      const expiresAt = new Date(nowMs + RAID_VALIDITY_MINUTES * MINUTE).toISOString()
      this.db
        .prepare(
          `INSERT INTO raids (id, attacker_id, defender_id, castle_id, seed, plan, status, started_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, 'started', ?, ?)`,
        )
        .run(id, attackerId, castle.ownerId, castleId, seed, JSON.stringify(castle.plan), startedAt, expiresAt)
      return { ok: true, raid: { id, seed, castleId, plan: castle.plan, expiresAt } }
    })
  }

  finish(attackerId: string, raidId: string, replay: Replay, claimed?: RaidResult): FinishOutcome {
    return inTransaction(this.db, () => {
      this.sweepExpired()
      const row = this.db.prepare('SELECT * FROM raids WHERE id = ? AND attacker_id = ?').get(raidId, attackerId) as RaidRow | undefined
      if (!row) return { ok: false, reason: 'not-found' }
      if (row.status === 'finished') return { ok: false, reason: 'already-finished' }
      if (row.status !== 'started') return { ok: false, reason: 'expired' }
      if (replay.seed !== row.seed) return { ok: false, reason: 'seed-mismatch' }

      const validation = validateCastle(JSON.parse(row.plan))
      if (!validation.ok) throw new Error(`plan du raid ${row.id} illisible`)
      const result = runRaid(validation.room as Room, replay)
      const won = result.status === 'won'
      const nowMs = this.now().getTime()
      const now = new Date(nowMs).toISOString()

      // Trésor relu à l'instant du règlement : un autre attaquant a pu piller le château pendant ce raid.
      const castle = this.db.prepare('SELECT treasure, treasure_at FROM castles WHERE id = ?').get(row.castle_id) as { treasure: number; treasure_at: string }
      const regenerated = regenerateTreasure(castle.treasure, Date.parse(castle.treasure_at), nowMs)
      const attacker = this.trophiesAndGold(row.attacker_id)
      const defender = this.trophiesAndGold(row.defender_id)
      const settled = settleRaid({
        won,
        treasure: regenerated.amount,
        attackerTrophies: attacker.trophies,
        defenderTrophies: defender.trophies,
      })

      this.db
        .prepare('UPDATE castles SET treasure = ?, treasure_at = ?, shield_until = CASE WHEN ? THEN ? ELSE shield_until END WHERE id = ?')
        .run(settled.treasure, new Date(regenerated.atMs).toISOString(), settled.shield ? 1 : 0, new Date(shieldUntilMs(nowMs)).toISOString(), row.castle_id)
      this.db.prepare('UPDATE accounts SET gold = gold + ?, trophies = ? WHERE id = ?').run(settled.loot, settled.attackerTrophies, row.attacker_id)
      this.db.prepare('UPDATE accounts SET trophies = ? WHERE id = ?').run(settled.defenderTrophies, row.defender_id)
      this.db
        .prepare(
          `UPDATE raids SET status = 'finished', finished_at = ?, outcome = ?, ticks = ?, hp = ?, hash = ?,
             loot = ?, attacker_delta = ?, defender_delta = ?, replay = ? WHERE id = ?`,
        )
        .run(now, result.status, result.ticks, result.hp, result.hash, settled.loot, settled.attackerDelta, settled.defenderDelta, JSON.stringify(replay), row.id)

      return {
        ok: true,
        result,
        match: claimed ? sameResult(result, claimed) : null,
        settlement: {
          loot: settled.loot,
          attackerDelta: settled.attackerDelta,
          attackerTrophies: settled.attackerTrophies,
          gold: attacker.gold + settled.loot,
          shielded: settled.shield,
        },
      }
    })
  }

  // Raids lancés dont le délai est passé : abandonnés, comptés comme un échec pour l'attaquant seulement.
  private sweepExpired(): void {
    const stale = this.db
      .prepare("SELECT id, attacker_id FROM raids WHERE status = 'started' AND expires_at <= ?")
      .all(this.now().toISOString()) as { id: string; attacker_id: string }[]
    for (const raid of stale) this.abandon(raid.id, raid.attacker_id, 'expired')
  }

  private abandonOpenRaids(attackerId: string): void {
    const open = this.db.prepare("SELECT id FROM raids WHERE attacker_id = ? AND status = 'started'").all(attackerId) as { id: string }[]
    for (const raid of open) this.abandon(raid.id, attackerId, 'abandoned')
  }

  private abandon(raidId: string, attackerId: string, status: 'expired' | 'abandoned'): void {
    const before = this.trophiesAndGold(attackerId)
    // Seule la part de l'attaquant s'applique : le défenseur n'a rien repoussé.
    const settled = settleRaid({ won: false, treasure: 0, attackerTrophies: before.trophies, defenderTrophies: 0 })
    this.db.prepare('UPDATE accounts SET trophies = ? WHERE id = ?').run(settled.attackerTrophies, attackerId)
    this.db
      .prepare('UPDATE raids SET status = ?, finished_at = ?, attacker_delta = ? WHERE id = ?')
      .run(status, this.now().toISOString(), settled.attackerDelta, raidId)
  }

  private trophiesAndGold(accountId: string): { gold: number; trophies: number } {
    const row = this.db.prepare('SELECT gold, trophies FROM accounts WHERE id = ?').get(accountId) as { gold: number; trophies: number } | undefined
    if (!row) throw new Error(`compte ${accountId} introuvable`)
    return row
  }
}
