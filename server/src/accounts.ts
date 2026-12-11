import { createHash, randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { DEFAULT_HERO, START_TROPHIES, isHeroId } from '@castle-raid/sim'
import type { HeroId } from '@castle-raid/sim'
import { LOCK_MINUTES, MAX_LOGIN_FAILURES, SESSION_DAYS } from './limits.ts'

export interface Account {
  id: string
  username: string
}

interface AccountRow extends Account {
  password_hash: string
}

export class UsernameTakenError extends Error {}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

// Comptes, sessions et blocage des connexions. L'horloge est injectée pour que les tests n'attendent jamais en vrai.
export class AccountStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => Date = () => new Date(),
  ) {}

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
    return { id, username }
  }

  findByUsername(username: string): (Account & { passwordHash: string }) | null {
    const row = this.db.prepare('SELECT id, username, password_hash FROM accounts WHERE username = ?').get(username) as AccountRow | undefined
    return row ? { id: row.id, username: row.username, passwordHash: row.password_hash } : null
  }

  profile(accountId: string): { gold: number; trophies: number } | null {
    const row = this.db.prepare('SELECT gold, trophies FROM accounts WHERE id = ?').get(accountId) as { gold: number; trophies: number } | undefined
    return row ?? null
  }

  // Héros choisi par le joueur ; l'épéiste si la valeur enregistrée n'est plus connue.
  hero(accountId: string): HeroId {
    const row = this.db.prepare('SELECT hero FROM accounts WHERE id = ?').get(accountId) as { hero: string } | undefined
    return row && isHeroId(row.hero) ? row.hero : DEFAULT_HERO
  }

  setHero(accountId: string, hero: HeroId): void {
    this.db.prepare('UPDATE accounts SET hero = ? WHERE id = ?').run(hero, accountId)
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
