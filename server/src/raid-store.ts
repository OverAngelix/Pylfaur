import { recordFact } from './achievements.ts'
import { randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import {
  MATCH_LIST_SIZE,
  PLAYABLE_LIMITS,
  DEFAULT_BUILD,
  DEFAULT_HERO,
  InvalidReplayError,
  QUOTA_WINDOW_HOURS,
  RAID_VALIDITY_MINUTES,
  REPLAY_RETENTION_DAYS,
  buildsEqual,
  checkRaidAllowed,
  isDefaultBuild,
  isHeroId,
  lootOf,
  raidExperience,
  raidLoot,
  regenerateTreasure,
  runRaid,
  runRaidReport,
  settleRaid,
  shieldUntilMs,
  treasureCapOf,
  validateCastle,
} from '@pylfaur/sim'
import type { CastlePlan, HeroBuild, HeroId, RaidRefusal, RaidResult, Replay, Room } from '@pylfaur/sim'
import type { CastleStore } from './castle-store.ts'
import { inTransaction } from './db.ts'
import { HeroStore } from './hero-store.ts'
import { WorkshopStore } from './workshop-store.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export interface StartedRaid {
  id: string
  seed: number
  hero: HeroId
  // Build du héros fixé au lancement, comme le héros : le replay doit annoncer le même.
  build: HeroBuild
  castleId: string
  plan: CastlePlan
  expiresAt: string
}

export type StartOutcome =
  | { ok: true; raid: StartedRaid }
  | { ok: false; reason: 'castle-not-found' | 'own-castle' | 'unreadable-castle' }
  | { ok: false; reason: RaidRefusal; retryAfterMs?: number }

// Un château vu par un attaquant : disponible, ou indisponible avec la raison.
export interface Target {
  id: string
  cost: number
  updatedAt: string
  owner: { username: string; trophies: number; level: number }
  // Butin qu'un raid réussi rapporterait maintenant.
  loot: number
  available: boolean
  reason?: RaidRefusal
  retryAfterMs?: number
}

// Un raid subi par mon château (je suis le défenseur).
export interface ReceivedRaid {
  id: string
  attacker: string
  outcome: 'won' | 'dead' | 'timeout'
  // Or perdu par mon château.
  loot: number
  // Variation de mes trophées.
  trophies: number
  at: string
  // Pas encore vu dans le journal avant cette consultation.
  unread: boolean
  replayable: boolean
}

// Un raid que j'ai lancé (je suis l'attaquant), terminé ou abandonné.
export interface SentRaid {
  id: string
  target: string
  status: 'finished' | 'expired' | 'abandoned'
  outcome: 'won' | 'dead' | 'timeout' | null
  loot: number
  trophies: number
  at: string
  replayable: boolean
}

// De quoi regarder un raid terminé, pour celui qui l'a lancé ou celui qui l'a subi.
export interface RaidReplay {
  raidId: string
  role: 'attacker' | 'defender'
  attacker: string
  target: string
  // Le plan tel qu'il était au lancement du raid.
  plan: CastlePlan
  replay: Replay
  result: RaidResult
  at: string
}

export type ReplayOutcome =
  | { ok: true; replay: RaidReplay }
  | { ok: false; reason: 'not-found' | 'replay-deleted' | 'outdated-rules' }

export interface Settlement {
  loot: number
  attackerDelta: number
  // Valeurs de l'attaquant après le raid.
  attackerTrophies: number
  gold: number
  // Bois et pierre gagnés par ce raid.
  wood: number
  stone: number
  shielded: boolean
  // Expérience du héros joué : gagnée par ce raid, niveau avant et après (plafonné par le château), total.
  xp: { hero: HeroId; gained: number; total: number; levelBefore: number; level: number }
}

export type FinishOutcome =
  | { ok: true; result: RaidResult; match: boolean | null; settlement: Settlement; canRetry: boolean }
  | { ok: false; reason: 'not-found' | 'already-finished' | 'expired' | 'seed-mismatch' | 'hero-mismatch' | 'build-mismatch' }

interface RaidRow {
  id: string
  attacker_id: string
  defender_id: string
  castle_id: string
  seed: number
  plan: string
  status: string
  expires_at: string
  hero: HeroId
  build: string | null
}

interface AccountState {
  gold: number
  trophies: number
  level: number
}

function sameResult(a: RaidResult, b: RaidResult): boolean {
  return a.status === b.status && a.ticks === b.ticks && a.hp === b.hp && a.hash === b.hash
}

// Les entrées seules ne suffisent pas : si les règles ont changé depuis, le même replay ne donne plus le même raid.
function stillReplays(plan: CastlePlan, replay: Replay, recorded: RaidResult): boolean {
  const validation = validateCastle(plan, PLAYABLE_LIMITS)
  if (!validation.ok) return false
  try {
    return sameResult(runRaid(validation.room as Room, replay), recorded)
  } catch (error) {
    if (error instanceof InvalidReplayError) return false
    throw error
  }
}

// Déroulement serveur d'un raid : lancement (graine tirée ici, bouclier et quotas vérifiés), puis règlement
// (replay rejoué avec cette graine, butin, trophées, bouclier) dans une seule transaction.
// Tout est synchrone : deux raids ne peuvent pas se régler en même temps sur la même base.
export class RaidStore {
  private readonly workshop: WorkshopStore
  private readonly heroes: HeroStore

  constructor(
    private readonly db: DatabaseSync,
    private readonly castles: CastleStore,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.workshop = new WorkshopStore(db, now)
    this.heroes = new HeroStore(db)
  }

  private raidPermission(attackerId: string, castleId: string, nowMs: number) {
    const windowStart = new Date(nowMs - QUOTA_WINDOW_HOURS * HOUR).toISOString()
    const total = this.db.prepare('SELECT COUNT(*) AS n FROM raids WHERE attacker_id = ? AND started_at > ?').get(attackerId, windowStart) as { n: number }
    const onCastle = this.db
      .prepare('SELECT COUNT(*) AS n FROM raids WHERE attacker_id = ? AND castle_id = ? AND started_at > ?')
      .get(attackerId, castleId, windowStart) as { n: number }
    const shield = this.castles.economyOf(castleId)?.shieldUntil ?? null
    return checkRaidAllowed({
      nowMs,
      shieldUntilMs: shield === null ? null : Date.parse(shield),
      raidsOnCastle: onCastle.n,
      raidsTotal: total.n,
    })
  }

  canStart(attackerId: string, castleId: string): boolean {
    const castle = this.castles.get(castleId)
    return !!castle && castle.ownerId !== attackerId &&
      validateCastle(castle.plan, PLAYABLE_LIMITS).ok &&
      this.raidPermission(attackerId, castleId, this.now().getTime()).ok
  }

  start(attackerId: string, castleId: string, raidHero?: HeroId): StartOutcome {
    const castle = this.castles.get(castleId)
    if (!castle) return { ok: false, reason: 'castle-not-found' }
    if (castle.ownerId === attackerId) return { ok: false, reason: 'own-castle' }
    if (!validateCastle(castle.plan, PLAYABLE_LIMITS).ok) return { ok: false, reason: 'unreadable-castle' }

    return inTransaction(this.db, () => {
      this.sweepExpired()
      this.purgeOldReplays()
      const nowMs = this.now().getTime()
      const permission = this.raidPermission(attackerId, castleId, nowMs)
      if (!permission.ok) return { ok: false, reason: permission.reason, retryAfterMs: permission.retryAfterMs }

      // Un seul raid ouvert à la fois : en lancer un autre abandonne le précédent. Sans cela, on pourrait
      // regarder plusieurs graines et ne terminer que la meilleure.
      this.abandonOpenRaids(attackerId)

      // Le héros et son build sont figés pour ce raid. Le profil fournit le choix par défaut.
      const chosen = this.db.prepare('SELECT hero FROM accounts WHERE id = ?').get(attackerId) as { hero: string } | undefined
      const hero = raidHero ?? (chosen && isHeroId(chosen.hero) ? chosen.hero : DEFAULT_HERO)
      const build = this.heroes.get(attackerId, hero)
      const id = randomBytes(9).toString('base64url')
      const seed = randomBytes(4).readUInt32BE()
      const startedAt = new Date(nowMs).toISOString()
      const expiresAt = new Date(nowMs + RAID_VALIDITY_MINUTES * MINUTE).toISOString()
      this.db
        .prepare(
          `INSERT INTO raids (id, attacker_id, defender_id, castle_id, seed, plan, status, started_at, expires_at, hero, build)
           VALUES (?, ?, ?, ?, ?, ?, 'started', ?, ?, ?, ?)`,
        )
        .run(id, attackerId, castle.ownerId, castleId, seed, JSON.stringify(castle.plan), startedAt, expiresAt, hero, isDefaultBuild(build) ? null : JSON.stringify(build))
      return { ok: true, raid: { id, seed, hero, build, castleId, plan: castle.plan, expiresAt } }
    })
  }

  // Adversaires possibles : disponibles d'abord, puis par niveau proche du sien, puis par trophées proches, les plus récents en cas d'égalité.
  listTargets(attackerId: string, limit = MATCH_LIST_SIZE): Target[] {
    const nowMs = this.now().getTime()
    const mine = this.db.prepare('SELECT trophies, level FROM accounts WHERE id = ?').get(attackerId) as { trophies: number; level: number } | undefined
    const windowStart = new Date(nowMs - QUOTA_WINDOW_HOURS * HOUR).toISOString()
    const perCastle = new Map<string, number>()
    let total = 0
    const counts = this.db
      .prepare('SELECT castle_id, COUNT(*) AS n FROM raids WHERE attacker_id = ? AND started_at > ? GROUP BY castle_id')
      .all(attackerId, windowStart) as { castle_id: string; n: number }[]
    for (const row of counts) {
      perCastle.set(row.castle_id, row.n)
      total += row.n
    }

    const rows = this.db
      .prepare(
        `SELECT c.id, c.cost, c.updated_at, c.treasure, c.treasure_at, c.shield_until, a.username, a.trophies, a.level
         FROM castles c JOIN accounts a ON a.id = c.owner_id
         WHERE c.owner_id != ?
         ORDER BY ABS(a.level - ?), ABS(a.trophies - ?), c.updated_at DESC, c.id
         LIMIT 200`,
      )
      .all(attackerId, mine?.level ?? 1, mine?.trophies ?? 0) as {
      id: string
      cost: number
      updated_at: string
      treasure: number
      treasure_at: string
      shield_until: string | null
      username: string
      trophies: number
      level: number
    }[]

    const targets = rows.map((row): Target => {
      const permission = checkRaidAllowed({
        nowMs,
        shieldUntilMs: row.shield_until === null ? null : Date.parse(row.shield_until),
        raidsOnCastle: perCastle.get(row.id) ?? 0,
        raidsTotal: total,
      })
      const cap = treasureCapOf(row.level)
      const loot = lootOf(regenerateTreasure(row.treasure, Date.parse(row.treasure_at), nowMs, cap).amount, cap)
      const base = { id: row.id, cost: row.cost, updatedAt: row.updated_at, owner: { username: row.username, trophies: row.trophies, level: row.level }, loot }
      return permission.ok
        ? { ...base, available: true }
        : { ...base, available: false, reason: permission.reason, ...(permission.retryAfterMs === undefined ? {} : { retryAfterMs: permission.retryAfterMs }) }
    })
    // Array.prototype.sort est stable : l'ordre par trophées proches est conservé dans chaque groupe.
    return targets.sort((a, b) => Number(b.available) - Number(a.available)).slice(0, limit)
  }

  finish(attackerId: string, raidId: string, replay: Replay, claimed?: RaidResult): FinishOutcome {
    return inTransaction(this.db, () => {
      this.sweepExpired()
      const row = this.db.prepare('SELECT * FROM raids WHERE id = ? AND attacker_id = ?').get(raidId, attackerId) as RaidRow | undefined
      if (!row) return { ok: false, reason: 'not-found' }
      if (row.status === 'finished') return { ok: false, reason: 'already-finished' }
      if (row.status !== 'started') return { ok: false, reason: 'expired' }
      if (replay.seed !== row.seed) return { ok: false, reason: 'seed-mismatch' }
      if ((replay.hero ?? DEFAULT_HERO) !== row.hero) return { ok: false, reason: 'hero-mismatch' }
      if (!buildsEqual(replay.build ?? DEFAULT_BUILD, row.build ? (JSON.parse(row.build) as HeroBuild) : DEFAULT_BUILD)) return { ok: false, reason: 'build-mismatch' }

      const validation = validateCastle(JSON.parse(row.plan), PLAYABLE_LIMITS)
      if (!validation.ok) throw new Error(`plan du raid ${row.id} illisible`)
      const { result, kills, damaged, cast, trapKinds } = runRaidReport(validation.room as Room, replay)
      const won = result.status === 'won'
      if (won && !damaged) recordFact(this.db, attackerId, 'untouched')
      if (won && !cast) recordFact(this.db, attackerId, 'basic')
      for (let n = 1; n <= Math.min(3, trapKinds); n++) recordFact(this.db, row.defender_id, 'traps', String(n))
      const nowMs = this.now().getTime()
      const now = new Date(nowMs).toISOString()

      // Trésor relu à l'instant du règlement : un autre attaquant a pu piller le château pendant ce raid.
      const castle = this.db.prepare('SELECT treasure, treasure_at FROM castles WHERE id = ?').get(row.castle_id) as { treasure: number; treasure_at: string }
      const attacker = this.trophiesAndGold(row.attacker_id)
      const defender = this.trophiesAndGold(row.defender_id)
      const treasureCap = treasureCapOf(defender.level)
      const regenerated = regenerateTreasure(castle.treasure, Date.parse(castle.treasure_at), nowMs, treasureCap)
      const settled = settleRaid({
        won,
        treasure: regenerated.amount,
        treasureCap,
        attackerTrophies: attacker.trophies,
        defenderTrophies: defender.trophies,
      })

      this.db
        .prepare('UPDATE castles SET treasure = ?, treasure_at = ?, shield_until = CASE WHEN ? THEN ? ELSE shield_until END WHERE id = ?')
        .run(settled.treasure, new Date(regenerated.atMs).toISOString(), settled.shield ? 1 : 0, new Date(shieldUntilMs(nowMs)).toISOString(), row.castle_id)
      this.db.prepare('UPDATE accounts SET gold = gold + ?, trophies = ? WHERE id = ?').run(settled.loot, settled.attackerTrophies, row.attacker_id)
      this.db.prepare('UPDATE accounts SET trophies = ? WHERE id = ?').run(settled.defenderTrophies, row.defender_id)
      // Un raid gagné rapporte aussi un peu de bois et de pierre, qui rejoignent l'entrepôt de l'attaquant (production réglée d'abord).
      const loot = won ? raidLoot(defender.level) : { wood: 0, stone: 0 }
      if (won) this.workshop.adjust(row.attacker_id, loot.wood, loot.stone)
      // Expérience du héros : gagnée même en perdant, jamais retirée ; le niveau est celui que permet le château de l'attaquant.
      const gained = raidExperience({ status: result.status, ticks: result.ticks, kills })
      const levelBefore = this.heroes.level(row.attacker_id, row.hero)
      this.heroes.addXp(row.attacker_id, row.hero, gained)
      const level = this.heroes.level(row.attacker_id, row.hero)
      this.db
        .prepare(
          `UPDATE raids SET status = 'finished', finished_at = ?, outcome = ?, ticks = ?, hp = ?, hash = ?,
             loot = ?, attacker_delta = ?, defender_delta = ?, replay = ?, xp = ? WHERE id = ?`,
        )
        .run(now, result.status, result.ticks, result.hp, result.hash, settled.loot, settled.attackerDelta, settled.defenderDelta, JSON.stringify(replay), gained, row.id)

      return {
        ok: true,
        result,
        match: claimed ? sameResult(result, claimed) : null,
        canRetry: !won && this.raidPermission(attackerId, row.castle_id, nowMs).ok,
        settlement: {
          loot: settled.loot,
          attackerDelta: settled.attackerDelta,
          attackerTrophies: settled.attackerTrophies,
          gold: attacker.gold + settled.loot,
          wood: loot.wood,
          stone: loot.stone,
          shielded: settled.shield,
          xp: { hero: row.hero, gained, total: this.heroes.xp(row.attacker_id, row.hero), levelBefore, level },
        },
      }
    })
  }

  // Journal : les raids terminés contre mon château, les plus récents d'abord. Les consulter les marque comme vus.
  received(accountId: string, limit = 20): ReceivedRaid[] {
    return inTransaction(this.db, () => {
      this.purgeOldReplays()
      const rows = this.db
        .prepare(
          `SELECT r.id, a.username AS attacker, r.outcome, r.loot, r.defender_delta, r.finished_at,
             r.seen_by_defender, r.replay IS NOT NULL AS replayable
           FROM raids r JOIN accounts a ON a.id = r.attacker_id
           WHERE r.defender_id = ? AND r.status = 'finished'
           ORDER BY r.finished_at DESC, r.id LIMIT ?`,
        )
        .all(accountId, limit) as {
        id: string
        attacker: string
        outcome: ReceivedRaid['outcome']
        loot: number
        defender_delta: number
        finished_at: string
        seen_by_defender: number
        replayable: number
      }[]
      // Tous, y compris ceux au-delà de la limite : ils ne seront jamais affichés.
      this.db.prepare("UPDATE raids SET seen_by_defender = 1 WHERE defender_id = ? AND status = 'finished' AND seen_by_defender = 0").run(accountId)
      return rows.map((r) => ({
        id: r.id,
        attacker: r.attacker,
        outcome: r.outcome,
        loot: r.loot,
        trophies: r.defender_delta,
        at: r.finished_at,
        unread: r.seen_by_defender === 0,
        replayable: r.replayable === 1,
      }))
    })
  }

  // Nombre de raids subis pas encore vus dans le journal.
  unreadCount(accountId: string): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS n FROM raids WHERE defender_id = ? AND status = 'finished' AND seen_by_defender = 0")
      .get(accountId) as { n: number }
    return row.n
  }

  // Journal : mes raids terminés ou abandonnés (un raid encore ouvert n'y figure pas). Les raids expirés sont d'abord constatés.
  sent(accountId: string, limit = 20): SentRaid[] {
    inTransaction(this.db, () => {
      this.sweepExpired()
      this.purgeOldReplays()
    })
    const rows = this.db
      .prepare(
        `SELECT r.id, d.username AS target, r.status, r.outcome, r.loot, r.attacker_delta, r.finished_at,
           r.replay IS NOT NULL AS replayable
         FROM raids r JOIN accounts d ON d.id = r.defender_id
         WHERE r.attacker_id = ? AND r.status != 'started'
         ORDER BY r.finished_at DESC, r.id LIMIT ?`,
      )
      .all(accountId, limit) as {
      id: string
      target: string
      status: SentRaid['status']
      outcome: SentRaid['outcome']
      loot: number
      attacker_delta: number
      finished_at: string
      replayable: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      target: r.target,
      status: r.status,
      outcome: r.outcome,
      loot: r.loot,
      trophies: r.attacker_delta,
      at: r.finished_at,
      replayable: r.replayable === 1,
    }))
  }

  replayOf(accountId: string, raidId: string): ReplayOutcome {
    inTransaction(this.db, () => this.purgeOldReplays())
    const row = this.db
      .prepare(
        `SELECT r.attacker_id, r.plan, r.outcome, r.ticks, r.hp, r.hash, r.replay, r.finished_at,
           a.username AS attacker, d.username AS target
         FROM raids r JOIN accounts a ON a.id = r.attacker_id JOIN accounts d ON d.id = r.defender_id
         WHERE r.id = ? AND r.status = 'finished' AND (r.attacker_id = ? OR r.defender_id = ?)`,
      )
      .get(raidId, accountId, accountId) as
      | {
          attacker_id: string
          plan: string
          outcome: RaidResult['status']
          ticks: number
          hp: number
          hash: number
          replay: string | null
          finished_at: string
          attacker: string
          target: string
        }
      | undefined
    if (!row) return { ok: false, reason: 'not-found' }
    if (row.replay === null) return { ok: false, reason: 'replay-deleted' }

    const plan = JSON.parse(row.plan) as CastlePlan
    const replay = JSON.parse(row.replay) as Replay
    const result: RaidResult = { status: row.outcome, ticks: row.ticks, hp: row.hp, hash: row.hash }
    if (!stillReplays(plan, replay, result)) return { ok: false, reason: 'outdated-rules' }
    return {
      ok: true,
      replay: {
        raidId,
        role: row.attacker_id === accountId ? 'attacker' : 'defender',
        attacker: row.attacker,
        target: row.target,
        plan,
        replay,
        result,
        at: row.finished_at,
      },
    }
  }

  private purgeOldReplays(): void {
    const limit = new Date(this.now().getTime() - REPLAY_RETENTION_DAYS * DAY).toISOString()
    this.db.prepare('UPDATE raids SET replay = NULL WHERE replay IS NOT NULL AND finished_at <= ?').run(limit)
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

  private trophiesAndGold(accountId: string): AccountState {
    const row = this.db.prepare('SELECT gold, trophies, level FROM accounts WHERE id = ?').get(accountId) as
      | { gold: number; trophies: number; level: number }
      | undefined
    if (!row) throw new Error(`compte ${accountId} introuvable`)
    return { gold: row.gold, trophies: row.trophies, level: row.level }
  }
}
