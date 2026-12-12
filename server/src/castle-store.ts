import { randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { regenerateTreasure, treasureCapOf } from '@castle-raid/sim'
import type { CastlePlan, Replay } from '@castle-raid/sim'

export interface StoredCastle {
  id: string
  ownerId: string
  plan: CastlePlan
  cost: number
  proof: Replay
  createdAt: string
  updatedAt: string
}

export interface CastleEconomy {
  treasure: number
  // Plafond du trésor, selon le niveau du propriétaire.
  treasureCap: number
  // Fin du bouclier (ISO), ou null s'il n'y en a jamais eu ; une date passée veut dire « plus protégé ».
  shieldUntil: string | null
}

interface CastleRow {
  id: string
  owner_id: string
  plan: string
  cost: number
  proof: string
  created_at: string
  updated_at: string
}

function toStored(row: CastleRow): StoredCastle {
  return {
    id: row.id,
    ownerId: row.owner_id,
    plan: JSON.parse(row.plan) as CastlePlan,
    cost: row.cost,
    proof: JSON.parse(row.proof) as Replay,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// Un château par propriétaire : publier à nouveau remplace le plan et garde l'identifiant (le lien de partage reste valable).
export class CastleStore {
  constructor(
    private readonly db: DatabaseSync,
    readonly now: () => Date = () => new Date(),
  ) {}

  publish(ownerId: string, plan: CastlePlan, cost: number, proof: Replay): { id: string; created: boolean } {
    const timestamp = this.now().toISOString()
    const planJson = JSON.stringify(plan)
    const proofJson = JSON.stringify(proof)
    const existing = this.getByOwner(ownerId)

    if (existing) {
      this.db
        .prepare('UPDATE castles SET plan = ?, cost = ?, proof = ?, updated_at = ? WHERE owner_id = ?')
        .run(planJson, cost, proofJson, timestamp, ownerId)
      return { id: existing.id, created: false }
    }

    // Un château neuf commence avec un trésor plein pour le niveau de son propriétaire.
    const level = (this.db.prepare('SELECT level FROM accounts WHERE id = ?').get(ownerId) as { level: number } | undefined)?.level ?? 1
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = randomBytes(6).toString('base64url')
      try {
        this.db
          .prepare(
            'INSERT INTO castles (id, owner_id, plan, cost, proof, created_at, updated_at, treasure, treasure_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .run(id, ownerId, planJson, cost, proofJson, timestamp, timestamp, treasureCapOf(level), timestamp)
        return { id, created: true }
      } catch (error) {
        const collision = error instanceof Error && /UNIQUE constraint failed: castles\.id/.test(error.message)
        if (!collision) throw error
      }
    }
    throw new Error('Impossible de générer un identifiant de château unique')
  }

  // Trésor (revenu passif compris, calculé à la lecture) et fin du bouclier d'un château ; rien n'est écrit.
  economyOf(id: string): CastleEconomy | null {
    const row = this.db
      .prepare('SELECT c.treasure, c.treasure_at, c.shield_until, COALESCE(a.level, 1) AS level FROM castles c LEFT JOIN accounts a ON a.id = c.owner_id WHERE c.id = ?')
      .get(id) as { treasure: number; treasure_at: string; shield_until: string | null; level: number } | undefined
    if (!row) return null
    const treasureCap = treasureCapOf(row.level)
    const { amount } = regenerateTreasure(row.treasure, Date.parse(row.treasure_at), this.now().getTime(), treasureCap)
    return { treasure: amount, treasureCap, shieldUntil: row.shield_until }
  }

  get(id: string): StoredCastle | null {
    const row = this.db.prepare('SELECT * FROM castles WHERE id = ?').get(id) as CastleRow | undefined
    return row ? toStored(row) : null
  }

  getByOwner(ownerId: string): StoredCastle | null {
    const row = this.db.prepare('SELECT * FROM castles WHERE owner_id = ?').get(ownerId) as CastleRow | undefined
    return row ? toStored(row) : null
  }
}
