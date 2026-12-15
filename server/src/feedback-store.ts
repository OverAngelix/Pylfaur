import { randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { inTransaction } from './db.ts'
import { FEEDBACK_DAILY_QUOTA, FEEDBACK_MESSAGE_MAX, FEEDBACK_MESSAGE_MIN, FEEDBACK_RETENTION_DAYS } from './limits.ts'

export const FEEDBACK_CATEGORIES = ['bug', 'idea', 'balance', 'other'] as const
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]
export type FeedbackStatus = 'new' | 'validated'

export const isFeedbackCategory = (value: unknown): value is FeedbackCategory => FEEDBACK_CATEGORIES.includes(value as FeedbackCategory)

// Ce qui sert à reproduire un bug, rien de plus : écran, type d'entrée, taille de l'écran, version du client, niveau et héros.
// Tout autre champ envoyé est ignoré, et chaque valeur est bornée.
export interface FeedbackContext {
  screen?: string
  input?: 'touch' | 'mouse'
  width?: number
  height?: number
  version?: string
  level?: number
  hero?: string
}

const text = (value: unknown, max: number): string | undefined => (typeof value === 'string' && value.length > 0 ? value.slice(0, max) : undefined)
const count = (value: unknown, max: number): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(Math.round(value), max) : undefined

export function cleanContext(raw: unknown): FeedbackContext | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const context: FeedbackContext = {}
  const screen = text(r.screen, 30)
  if (screen) context.screen = screen
  if (r.input === 'touch' || r.input === 'mouse') context.input = r.input
  const width = count(r.width, 20_000)
  if (width !== undefined) context.width = width
  const height = count(r.height, 20_000)
  if (height !== undefined) context.height = height
  const version = text(r.version, 30)
  if (version) context.version = version
  const level = count(r.level, 100)
  if (level !== undefined) context.level = level
  const hero = text(r.hero, 20)
  if (hero) context.hero = hero
  return Object.keys(context).length > 0 ? context : null
}

export interface FeedbackItem {
  id: string
  username: string
  category: FeedbackCategory
  message: string
  context: FeedbackContext | null
  status: FeedbackStatus
  createdAt: string
  handledAt: string | null
}

export type CreateOutcome =
  | { ok: true; id: string }
  | { ok: false; reason: 'too-short' | 'too-long' | 'quota' | 'duplicate' }

interface FeedbackRow {
  id: string
  username: string
  category: FeedbackCategory
  message: string
  context: string | null
  status: FeedbackStatus
  created_at: string
  handled_at: string | null
}

const DAY = 24 * 60 * 60_000

// Retours des joueurs. L'horloge est injectée pour que les tests n'attendent jamais en vrai. Les retours de plus d'un an sont effacés au fil
// des appels de l'admin (pas de tâche planifiée, comme pour les replays).
export class FeedbackStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => Date = () => new Date(),
  ) {}

  create(accountId: string, input: { category: FeedbackCategory; message: string; context?: unknown }): CreateOutcome {
    const message = input.message.trim()
    if (message.length < FEEDBACK_MESSAGE_MIN) return { ok: false, reason: 'too-short' }
    if (message.length > FEEDBACK_MESSAGE_MAX) return { ok: false, reason: 'too-long' }
    return inTransaction(this.db, () => {
      const since = new Date(this.now().getTime() - DAY).toISOString()
      const recent = this.db.prepare('SELECT COUNT(*) AS n FROM feedback WHERE account_id = ? AND created_at > ?').get(accountId, since) as { n: number }
      if (recent.n >= FEEDBACK_DAILY_QUOTA) return { ok: false, reason: 'quota' }
      const last = this.db.prepare('SELECT message FROM feedback WHERE account_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(accountId) as
        | { message: string }
        | undefined
      if (last?.message === message) return { ok: false, reason: 'duplicate' }
      const id = randomBytes(9).toString('base64url')
      const context = cleanContext(input.context)
      this.db
        .prepare('INSERT INTO feedback (id, account_id, category, message, context, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, accountId, input.category, message, context ? JSON.stringify(context) : null, this.now().toISOString())
      return { ok: true, id }
    })
  }

  private purgeOld(): void {
    const limit = new Date(this.now().getTime() - FEEDBACK_RETENTION_DAYS * DAY).toISOString()
    this.db.prepare('DELETE FROM feedback WHERE created_at < ?').run(limit)
  }

  // Retours pas encore traités (la pastille du menu de l'admin).
  pendingCount(): number {
    this.purgeOld()
    return (this.db.prepare("SELECT COUNT(*) AS n FROM feedback WHERE status = 'new'").get() as { n: number }).n
  }

  // Les plus récents d'abord ; `total` compte tous les retours de ce filtre, pas seulement la page.
  list(filter: { status?: FeedbackStatus; category?: FeedbackCategory; limit?: number; offset?: number } = {}): { items: FeedbackItem[]; total: number } {
    this.purgeOld()
    const where: string[] = []
    const params: string[] = []
    if (filter.status) {
      where.push('f.status = ?')
      params.push(filter.status)
    }
    if (filter.category) {
      where.push('f.category = ?')
      params.push(filter.category)
    }
    const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
    const limit = Math.min(Math.max(filter.limit ?? 50, 1), 100)
    const offset = Math.max(filter.offset ?? 0, 0)
    const rows = this.db
      .prepare(
        `SELECT f.id, a.username, f.category, f.message, f.context, f.status, f.created_at, f.handled_at
         FROM feedback f JOIN accounts a ON a.id = f.account_id ${clause}
         ORDER BY f.created_at DESC, f.rowid DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset) as unknown as FeedbackRow[]
    const total = (this.db.prepare(`SELECT COUNT(*) AS n FROM feedback f ${clause}`).get(...params) as { n: number }).n
    return { items: rows.map(toItem), total }
  }

  // Marque « lu et pris en compte » ; faux si le retour n'existe pas.
  validate(id: string): FeedbackItem | null {
    const changed = this.db.prepare("UPDATE feedback SET status = 'validated', handled_at = ? WHERE id = ?").run(this.now().toISOString(), id).changes
    return changed > 0 ? this.get(id) : null
  }

  remove(id: string): boolean {
    return this.db.prepare('DELETE FROM feedback WHERE id = ?').run(id).changes > 0
  }

  private get(id: string): FeedbackItem | null {
    const row = this.db
      .prepare(
        `SELECT f.id, a.username, f.category, f.message, f.context, f.status, f.created_at, f.handled_at
         FROM feedback f JOIN accounts a ON a.id = f.account_id WHERE f.id = ?`,
      )
      .get(id) as unknown as FeedbackRow | undefined
    return row ? toItem(row) : null
  }
}

function toItem(row: FeedbackRow): FeedbackItem {
  return {
    id: row.id,
    username: row.username,
    category: row.category,
    message: row.message,
    context: row.context ? (JSON.parse(row.context) as FeedbackContext) : null,
    status: row.status,
    createdAt: row.created_at,
    handledAt: row.handled_at,
  }
}
