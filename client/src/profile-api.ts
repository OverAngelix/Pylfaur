import { isHeroId, isValidLevel } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import { ApiError, callApi } from './api.ts'
import { bearer } from './auth-api.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

export interface Profile {
  username: string
  // Héros choisi pour les prochains raids.
  hero: HeroId
  // Raids subis pas encore vus dans le journal.
  newRaids: number
  // Faux tant que le tutoriel d'accueil n'a pas été fermé une fois.
  tutorialSeen: boolean
  gold: number
  // Matériaux (revenu passif compris) et plafond du revenu passif à ce niveau.
  materials: number
  materialsCap: number
  trophies: number
  // Niveau du château (1 à 10) : ce qu'il permet se lit dans le sim (`limitsForLevel`, `nextUpgrade`).
  level: number
  // Mon château publié : trésor, plafond du trésor et fin du bouclier (une date passée = plus protégé).
  castle: { id: string; treasure: number; treasureCap: number; shieldUntil: string | null } | null
}

const unexpected = (status?: number) => new ApiError('Réponse inattendue du serveur', status)

export function parseProfile(body: unknown, status?: number): Profile {
  const p = (body ?? {}) as Partial<Profile>
  if (
    typeof p.username !== 'string' || !isHeroId(p.hero) || typeof p.gold !== 'number' || typeof p.trophies !== 'number' ||
    typeof p.materials !== 'number' || typeof p.materialsCap !== 'number' || typeof p.newRaids !== 'number' || !isValidLevel(p.level)
  ) {
    throw unexpected(status)
  }
  // Champ absent (serveur d'avant) : on n'impose pas le tutoriel.
  const base = { username: p.username, hero: p.hero, tutorialSeen: p.tutorialSeen !== false, newRaids: p.newRaids, gold: p.gold, materials: p.materials, materialsCap: p.materialsCap, trophies: p.trophies, level: p.level }
  const c = p.castle
  if (c === null || c === undefined) return { ...base, castle: null }
  if (typeof c.id !== 'string' || typeof c.treasure !== 'number' || typeof c.treasureCap !== 'number' || (c.shieldUntil !== null && typeof c.shieldUntil !== 'string')) {
    throw unexpected(status)
  }
  return { ...base, castle: { id: c.id, treasure: c.treasure, treasureCap: c.treasureCap, shieldUntil: c.shieldUntil } }
}

export async function fetchProfile(token: string, fetchImpl: FetchFn = defaultFetch): Promise<Profile> {
  const { status, body } = await callApi(fetchImpl, '/api/profile', { headers: bearer(token) })
  return parseProfile(body, status)
}

// Monte le château d'un niveau (or et matériaux débités) ; renvoie le profil à jour. Un refus (pas assez d'or, de matériaux, niveau maximum)
// est une ApiError (409) dont le message dit quoi faire.
export async function upgradeCastle(token: string, fetchImpl: FetchFn = defaultFetch): Promise<Profile> {
  const { status, body } = await callApi(fetchImpl, '/api/castle/upgrade', { method: 'POST', headers: bearer(token) })
  return parseProfile(body, status)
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

export async function markTutorialSeen(token: string, fetchImpl: FetchFn = defaultFetch): Promise<void> {
  await callApi(fetchImpl, '/api/profile/tutorial', { method: 'PUT', headers: bearer(token) })
}
