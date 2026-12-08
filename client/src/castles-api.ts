import type { CastlePlan } from '@castle-raid/sim'
import { ApiError } from './api.ts'

export interface MyCastle {
  id: string
  plan: CastlePlan
}

// Mon château publié, ou null si je n'en ai pas encore.
export async function fetchMyCastle(playerId: string, fetchImpl: typeof fetch = (...args) => fetch(...args)): Promise<MyCastle | null> {
  let response: Response
  try {
    response = await fetchImpl('/api/castles/mine', { headers: { 'x-player-id': playerId } })
  } catch {
    throw new ApiError('Serveur injoignable')
  }
  if (response.status === 404) return null

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new ApiError(`Réponse illisible (HTTP ${response.status})`, response.status)
  }
  if (!response.ok) {
    const reason = (body as { error?: unknown } | null)?.error
    throw new ApiError(typeof reason === 'string' ? reason : `HTTP ${response.status}`, response.status)
  }
  const { id, plan } = body as Partial<MyCastle>
  if (typeof id !== 'string' || typeof plan !== 'object' || plan === null) throw new ApiError('Réponse inattendue du serveur', response.status)
  return { id, plan }
}
