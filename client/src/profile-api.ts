import { isHeroId } from '@castle-raid/sim'
import type { HeroId } from '@castle-raid/sim'
import { ApiError, callApi } from './api.ts'
import { bearer } from './auth-api.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

export interface Profile {
  username: string
  // Héros choisi pour les prochains raids.
  hero: HeroId
  gold: number
  trophies: number
  // Mon château publié : trésor et fin du bouclier (une date passée = plus protégé).
  castle: { id: string; treasure: number; shieldUntil: string | null } | null
}

export async function fetchProfile(token: string, fetchImpl: FetchFn = defaultFetch): Promise<Profile> {
  const { status, body } = await callApi(fetchImpl, '/api/profile', { headers: bearer(token) })
  const p = (body ?? {}) as Partial<Profile>
  if (typeof p.username !== 'string' || !isHeroId(p.hero) || typeof p.gold !== 'number' || typeof p.trophies !== 'number') {
    throw new ApiError('Réponse inattendue du serveur', status)
  }
  const c = p.castle
  if (c === null || c === undefined) return { username: p.username, hero: p.hero, gold: p.gold, trophies: p.trophies, castle: null }
  if (typeof c.id !== 'string' || typeof c.treasure !== 'number' || (c.shieldUntil !== null && typeof c.shieldUntil !== 'string')) {
    throw new ApiError('Réponse inattendue du serveur', status)
  }
  return { username: p.username, hero: p.hero, gold: p.gold, trophies: p.trophies, castle: { id: c.id, treasure: c.treasure, shieldUntil: c.shieldUntil } }
}

// Choisit le héros des prochains raids ; renvoie celui que le serveur a retenu.
export async function setHero(token: string, hero: HeroId, fetchImpl: FetchFn = defaultFetch): Promise<HeroId> {
  const { status, body } = await callApi(fetchImpl, '/api/profile/hero', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...bearer(token) },
    body: JSON.stringify({ hero }),
  })
  const saved = (body as { hero?: unknown } | null)?.hero
  if (!isHeroId(saved)) throw new ApiError('Réponse inattendue du serveur', status)
  return saved
}
