import { createHash, randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { DEFAULT_HERO, START_TROPHIES, isHeroId, nextUpgrade, regenerateTreasure, treasureCapOf } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import { inTransaction } from './db.ts'
import { LOCK_MINUTES, MAX_LOGIN_FAILURES, SESSION_DAYS } from './limits.ts'
import { AchievementStore } from './achievements.ts'
import { HeroStore } from './hero-store.ts'
import { WorkshopStore } from './workshop-store.ts'

export interface Account {
  id: string
  username: string
}

interface AccountRow extends Account {
  password_hash: string
}

export class UsernameTakenError extends Error {}

export interface Progress {
  gold: number
  trophies: number
  level: number
  wood: number
  stone: number
}

interface ProgressRow {
  gold: number
  trophies: number
  level: number
}

export type UpgradeOutcome =
  | { ok: true; level: number }
  | { ok: false; reason: 'max-level' }
  | { ok: false; reason: 'not-enough-gold' | 'not-enough-wood' | 'not-enough-stone'; needed: number }

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

// Comptes, sessions et blocage des connexions. L'horloge est injectée pour que les tests n'attendent jamais en vrai.
export class AccountStore {
  // L'Atelier du compte (mine, clairière, entrepôt) : les routes s'en servent directement.
  readonly workshop: WorkshopStore
  // Expérience et builds des héros du compte.
  readonly achievements: AchievementStore
  readonly heroes: HeroStore

  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.workshop = new WorkshopStore(db, now)
    this.heroes = new HeroStore(db)
    this.achievements = new AchievementStore(db, this.heroes)
  }

  create(username: string, passwordHash: string): Account {
    const id = randomBytes(9).toString('base64url')
    try {
      this.db
        .prepare('INSERT INTO accounts (id, username, password_hash, created_at, trophies) VALUES (?, ?, ?, ?, ?)')
        .run(id, username, passwordHash, this.now().toISOString(), START_TROPHIES)
    } catch (error) {
      if (error instanceof Error && /UNIQUE constraint failed: accounts\.username/.test(error.message)) throw new UsernameTakenError()
      throw error
    }
    this.workshop.ensure(id)
    return { id, username }
  }

  findByUsername(username: string): (Account & { passwordHash: string }) | null {
    const row = this.db.prepare('SELECT id, username, password_hash FROM accounts WHERE username = ?').get(username) as AccountRow | undefined
    return row ? { id: row.id, username: row.username, passwordHash: row.password_hash } : null
  }

  // Or, trophées, niveau du château, bois et pierre (production de l'Atelier comprise, calculée à la lecture ; rien n'est écrit).
  profile(accountId: string): Progress | null {
    const row = this.db.prepare('SELECT gold, trophies, level FROM accounts WHERE id = ?').get(accountId) as ProgressRow | undefined
    return row ? this.progressOf(accountId, row) : null
  }

  levelOf(accountId: string): number {
    const row = this.db.prepare('SELECT level FROM accounts WHERE id = ?').get(accountId) as { level: number } | undefined
    return row?.level ?? 1
  }

  // Monte le château d'un niveau : or, bois et pierre débités, trésor remis à jour avec l'ancien plafond avant que le nouveau s'applique.
  // Une seule transaction : deux appels en même temps ne montent qu'une fois (le second voit le nouveau niveau et ses prix).
  upgrade(accountId: string): UpgradeOutcome {
    return inTransaction(this.db, () => {
      const row = this.db.prepare('SELECT gold, trophies, level FROM accounts WHERE id = ?').get(accountId) as ProgressRow | undefined
      if (!row) throw new Error(`compte ${accountId} introuvable`)
      const next = nextUpgrade(row.level)
      if (!next) return { ok: false, reason: 'max-level' }
      const nowMs = this.now().getTime()
      const stock = this.workshop.stock(accountId)
      if (row.gold < next.gold) return { ok: false, reason: 'not-enough-gold', needed: next.gold }
      if (stock.wood < next.wood) return { ok: false, reason: 'not-enough-wood', needed: next.wood }
      if (stock.stone < next.stone) return { ok: false, reason: 'not-enough-stone', needed: next.stone }

      const castle = this.db.prepare('SELECT id, treasure, treasure_at FROM castles WHERE owner_id = ?').get(accountId) as
        | { id: string; treasure: number; treasure_at: string }
        | undefined
      if (castle) {
        const treasure = regenerateTreasure(castle.treasure, Date.parse(castle.treasure_at), nowMs, treasureCapOf(row.level))
        this.db.prepare('UPDATE castles SET treasure = ?, treasure_at = ? WHERE id = ?').run(treasure.amount, new Date(treasure.atMs).toISOString(), castle.id)
      }
      this.workshop.adjust(accountId, -next.wood, -next.stone)
      this.db.prepare('UPDATE accounts SET gold = gold - ?, level = ? WHERE id = ?').run(next.gold, next.level, accountId)
      return { ok: true, level: next.level }
    })
  }

  private progressOf(accountId: string, row: ProgressRow): Progress {
    const stock = this.workshop.stock(accountId)
    return { gold: row.gold, trophies: row.trophies, level: row.level, wood: stock.wood, stone: stock.stone }
  }

  // Héros choisi par le joueur ; l'épéiste si la valeur enregistrée n'est plus connue.
  hero(accountId: string): HeroId {
    const row = this.db.prepare('SELECT hero FROM accounts WHERE id = ?').get(accountId) as { hero: string } | undefined
    return row && isHeroId(row.hero) ? row.hero : DEFAULT_HERO
  }

  setHero(accountId: string, hero: HeroId): void {
    this.db.prepare('UPDATE accounts SET hero = ? WHERE id = ?').run(hero, accountId)
  }

  tutorialSeen(accountId: string): boolean {
    const row = this.db.prepare('SELECT tutorial_seen FROM accounts WHERE id = ?').get(accountId) as { tutorial_seen: number } | undefined
    return row?.tutorial_seen === 1
  }

  markTutorialSeen(accountId: string): void {
    this.db.prepare('UPDATE accounts SET tutorial_seen = 1 WHERE id = ?').run(accountId)
  }

  createSession(accountId: string): { token: string; expiresAt: string } {
    const token = randomBytes(32).toString('base64url')
    const now = this.now()
    const expiresAt = new Date(now.getTime() + SESSION_DAYS * DAY).toISOString()
    this.db
      .prepare('INSERT INTO sessions (token_hash, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(hashToken(token), accountId, now.toISOString(), expiresAt)
    return { token, expiresAt }
  }

  accountOfToken(token: string): Account | null {
    const row = this.db
      .prepare('SELECT a.id, a.username, s.expires_at FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ?')
      .get(hashToken(token)) as (Account & { expires_at: string }) | undefined
    if (!row) return null
    if (row.expires_at <= this.now().toISOString()) {
      this.deleteSession(token)
      return null
    }
    return { id: row.id, username: row.username }
  }

  deleteSession(token: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
  }

  // Minutes restantes avant la fin du blocage, ou 0 si la connexion est permise.
  lockedMinutes(username: string): number {
    const key = username.toLowerCase()
    const row = this.db.prepare('SELECT locked_until FROM login_failures WHERE username = ?').get(key) as { locked_until: string | null } | undefined
    if (!row?.locked_until) return 0
    const remaining = new Date(row.locked_until).getTime() - this.now().getTime()
    if (remaining > 0) return Math.ceil(remaining / MINUTE)
    this.clearFailures(username)
    return 0
  }

  // Enregistre un échec ; renvoie le nombre de tentatives restantes (0 = compte bloqué).
  recordFailure(username: string): number {
    const key = username.toLowerCase()
    const now = this.now()
    const row = this.db.prepare('SELECT failures, updated_at FROM login_failures WHERE username = ?').get(key) as
      | { failures: number; updated_at: string }
      | undefined
    // Les anciens échecs ne comptent plus passé la durée du blocage.
    const recent = row && now.getTime() - new Date(row.updated_at).getTime() < LOCK_MINUTES * MINUTE
    const failures = (recent ? row.failures : 0) + 1
    const lockedUntil = failures >= MAX_LOGIN_FAILURES ? new Date(now.getTime() + LOCK_MINUTES * MINUTE).toISOString() : null
    this.db
      .prepare(
        `INSERT INTO login_failures (username, failures, locked_until, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (username) DO UPDATE SET failures = excluded.failures, locked_until = excluded.locked_until, updated_at = excluded.updated_at`,
      )
      .run(key, failures, lockedUntil, now.toISOString())
    return Math.max(0, MAX_LOGIN_FAILURES - failures)
  }

  clearFailures(username: string): void {
    this.db.prepare('DELETE FROM login_failures WHERE username = ?').run(username.toLowerCase())
  }
}
