import type { CastlePlan, Replay } from '@castle-raid/sim'
import { ApiError, callApi } from './api.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

const asId = (playerId: string) => ({ 'x-player-id': playerId })

export interface MyCastle {
  id: string
  plan: CastlePlan
}

export interface CastleSummary {
  id: string
  cost: number
  updatedAt: string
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
export async function fetchMyCastle(playerId: string, fetchImpl: FetchFn = defaultFetch): Promise<MyCastle | null> {
  const { status, body } = await callApi(fetchImpl, '/api/castles/mine', { headers: asId(playerId) }, [404])
  if (status === 404) return null
  const { id, plan } = (body ?? {}) as Partial<MyCastle>
  if (typeof id !== 'string' || typeof plan !== 'object' || plan === null) throw unexpected(status)
  return { id, plan }
}

// Publie (ou remplace) mon château. Le serveur rejoue la preuve de victoire sur ce plan avant de l'accepter.
export async function publishCastle(playerId: string, plan: CastlePlan, proof: Replay, fetchImpl: FetchFn = defaultFetch): Promise<PublishResult> {
  const { status, body } = await callApi(fetchImpl, '/api/castles', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...asId(playerId) },
    body: JSON.stringify({ plan, proof }),
  })
  const { id, cost } = (body ?? {}) as { id?: unknown; cost?: unknown }
  if (typeof id !== 'string' || typeof cost !== 'number') throw unexpected(status)
  return { id, cost, created: status === 201 }
}

// Châteaux publiés par les autres joueurs, les plus récents d'abord.
export async function listOtherCastles(playerId: string, fetchImpl: FetchFn = defaultFetch): Promise<CastleSummary[]> {
  const { status, body } = await callApi(fetchImpl, '/api/castles', { headers: asId(playerId) })
  const castles = (body as { castles?: unknown } | null)?.castles
  if (!Array.isArray(castles)) throw unexpected(status)
  return castles.map((c: unknown) => {
    const { id, cost, updatedAt } = (c ?? {}) as Partial<CastleSummary>
    if (typeof id !== 'string' || typeof cost !== 'number' || typeof updatedAt !== 'string') throw unexpected(status)
    return { id, cost, updatedAt }
  })
}

// Un château par son identifiant, ou null s'il n'existe plus.
export async function fetchCastle(id: string, playerId: string, fetchImpl: FetchFn = defaultFetch): Promise<PublicCastle | null> {
  const { status, body } = await callApi(fetchImpl, `/api/castles/${encodeURIComponent(id)}`, { headers: asId(playerId) }, [404])
  if (status === 404) return null
  const castle = (body ?? {}) as Partial<PublicCastle>
  if (typeof castle.id !== 'string' || typeof castle.plan !== 'object' || castle.plan === null || typeof castle.cost !== 'number') {
    throw unexpected(status)
  }
  return { id: castle.id, plan: castle.plan, cost: castle.cost, mine: castle.mine === true, updatedAt: String(castle.updatedAt ?? '') }
}
