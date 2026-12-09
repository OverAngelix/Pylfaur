import { ApiError, callApi } from './api.ts'
import { bearer } from './auth-api.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

export interface Profile {
  username: string
  gold: number
  trophies: number
  // Mon château publié : trésor et fin du bouclier (une date passée = plus protégé).
  castle: { id: string; treasure: number; shieldUntil: string | null } | null
}

export async function fetchProfile(token: string, fetchImpl: FetchFn = defaultFetch): Promise<Profile> {
  const { status, body } = await callApi(fetchImpl, '/api/profile', { headers: bearer(token) })
  const p = (body ?? {}) as Partial<Profile>
  if (typeof p.username !== 'string' || typeof p.gold !== 'number' || typeof p.trophies !== 'number') {
    throw new ApiError('Réponse inattendue du serveur', status)
  }
  const c = p.castle
  if (c === null || c === undefined) return { username: p.username, gold: p.gold, trophies: p.trophies, castle: null }
  if (typeof c.id !== 'string' || typeof c.treasure !== 'number' || (c.shieldUntil !== null && typeof c.shieldUntil !== 'string')) {
    throw new ApiError('Réponse inattendue du serveur', status)
  }
  return { username: p.username, gold: p.gold, trophies: p.trophies, castle: { id: c.id, treasure: c.treasure, shieldUntil: c.shieldUntil } }
}
