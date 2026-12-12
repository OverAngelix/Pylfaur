import { isValidLevel } from '@burgle-burg/sim'
import type { CastlePlan, Replay } from '@burgle-burg/sim'
import { ApiError, callApi } from './api.ts'
import { bearer } from './auth-api.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

export interface MyCastle {
  id: string
  plan: CastlePlan
}

export type Unavailability = 'shielded' | 'castle-quota' | 'daily-quota'

// Un château de la liste des adversaires, tel que le voit le joueur : disponible, ou indisponible avec la raison.
export interface CastleSummary {
  id: string
  cost: number
  updatedAt: string
  owner: { username: string; trophies: number; level: number }
  // Butin qu'un raid réussi rapporterait maintenant.
  loot: number
  available: boolean
  reason?: Unavailability
  // Pour un château sous bouclier : temps restant en millisecondes.
  retryAfterMs?: number
}

export interface PublicCastle {
  id: string
  plan: CastlePlan
  cost: number
  mine: boolean
  updatedAt: string
}

export interface PublishResult {
  id: string
  cost: number
  // vrai à la première publication, faux quand le château a été remplacé
  created: boolean
}

const unexpected = (status?: number) => new ApiError('Réponse inattendue du serveur', status)

// Mon château publié, ou null si je n'en ai pas encore.
export async function fetchMyCastle(token: string, fetchImpl: FetchFn = defaultFetch): Promise<MyCastle | null> {
  const { status, body } = await callApi(fetchImpl, '/api/castles/mine', { headers: bearer(token) }, [404])
  if (status === 404) return null
  const { id, plan } = (body ?? {}) as Partial<MyCastle>
  if (typeof id !== 'string' || typeof plan !== 'object' || plan === null) throw unexpected(status)
  return { id, plan }
}

// Publie (ou remplace) mon château. Le serveur rejoue la preuve de victoire sur ce plan avant de l'accepter.
export async function publishCastle(token: string, plan: CastlePlan, proof: Replay, fetchImpl: FetchFn = defaultFetch): Promise<PublishResult> {
  const { status, body } = await callApi(fetchImpl, '/api/castles', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...bearer(token) },
    body: JSON.stringify({ plan, proof }),
  })
  const { id, cost } = (body ?? {}) as { id?: unknown; cost?: unknown }
  if (typeof id !== 'string' || typeof cost !== 'number') throw unexpected(status)
  return { id, cost, created: status === 201 }
}

// Châteaux publiés par les autres joueurs, les plus récents d'abord.
export async function listOtherCastles(token: string, fetchImpl: FetchFn = defaultFetch): Promise<CastleSummary[]> {
  const { status, body } = await callApi(fetchImpl, '/api/castles', { headers: bearer(token) })
  const castles = (body as { castles?: unknown } | null)?.castles
  if (!Array.isArray(castles)) throw unexpected(status)
  return castles.map((c: unknown) => {
    const castle = (c ?? {}) as Partial<CastleSummary>
    const { id, cost, updatedAt, owner, loot, available, reason, retryAfterMs } = castle
    if (
      typeof id !== 'string' ||
      typeof cost !== 'number' ||
      typeof updatedAt !== 'string' ||
      typeof owner?.username !== 'string' ||
      typeof owner.trophies !== 'number' ||
      !isValidLevel(owner.level) ||
      typeof loot !== 'number' ||
      typeof available !== 'boolean'
    ) {
      throw unexpected(status)
    }
    const known: Unavailability[] = ['shielded', 'castle-quota', 'daily-quota']
    return {
      id,
      cost,
      updatedAt,
      owner: { username: owner.username, trophies: owner.trophies, level: owner.level },
      loot,
      available,
      ...(reason && known.includes(reason) ? { reason } : {}),
      ...(typeof retryAfterMs === 'number' ? { retryAfterMs } : {}),
    }
  })
}

// Un château par son identifiant, ou null s'il n'existe plus.
export async function fetchCastle(id: string, token: string, fetchImpl: FetchFn = defaultFetch): Promise<PublicCastle | null> {
  const { status, body } = await callApi(fetchImpl, `/api/castles/${encodeURIComponent(id)}`, { headers: bearer(token) }, [404])
  if (status === 404) return null
  const castle = (body ?? {}) as Partial<PublicCastle>
  if (typeof castle.id !== 'string' || typeof castle.plan !== 'object' || castle.plan === null || typeof castle.cost !== 'number') {
    throw unexpected(status)
  }
  return { id: castle.id, plan: castle.plan, cost: castle.cost, mine: castle.mine === true, updatedAt: String(castle.updatedAt ?? '') }
}
