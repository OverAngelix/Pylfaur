import { randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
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

export interface CastleSummary {
  id: string
  cost: number
  updatedAt: string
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
    private readonly now: () => Date = () => new Date(),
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

    for (let attempt = 0; attempt < 5; attempt++) {
      const id = randomBytes(6).toString('base64url')
      try {
        this.db
          .prepare('INSERT INTO castles (id, owner_id, plan, cost, proof, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(id, ownerId, planJson, cost, proofJson, timestamp, timestamp)
        return { id, created: true }
      } catch (error) {
        const collision = error instanceof Error && /UNIQUE constraint failed: castles\.id/.test(error.message)
        if (!collision) throw error
      }
    }
    throw new Error('Impossible de générer un identifiant de château unique')
  }

  get(id: string): StoredCastle | null {
    const row = this.db.prepare('SELECT * FROM castles WHERE id = ?').get(id) as CastleRow | undefined
    return row ? toStored(row) : null
  }

  getByOwner(ownerId: string): StoredCastle | null {
    const row = this.db.prepare('SELECT * FROM castles WHERE owner_id = ?').get(ownerId) as CastleRow | undefined
    return row ? toStored(row) : null
  }

  // Châteaux des autres joueurs, les plus récemment publiés d'abord.
  listOthers(ownerId: string, limit = 20): CastleSummary[] {
    const rows = this.db
      .prepare('SELECT id, cost, updated_at FROM castles WHERE owner_id != ? ORDER BY updated_at DESC, id LIMIT ?')
      .all(ownerId, limit) as Pick<CastleRow, 'id' | 'cost' | 'updated_at'>[]
    return rows.map((r) => ({ id: r.id, cost: r.cost, updatedAt: r.updated_at }))
  }
}
