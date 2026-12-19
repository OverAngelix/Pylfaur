import { DEFAULT_BUILD, checkBuildShape, isHeroId } from '@pylfaur/sim'
import type { CastlePlan, HeroBuild, HeroId, RaidResult, Replay } from '@pylfaur/sim'
import { ApiError, callApi } from './api.ts'
import type { VerifyResponse } from './api.ts'
import { bearer } from './auth-api.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

export interface StartedRaid {
  raidId: string
  // Graine tirée par le serveur : le raid doit se jouer avec elle.
  seed: number
  // Héros du raid, fixé par le serveur.
  hero: HeroId
  // Compétences et talents du héros pour ce raid, fixés par le serveur ; ceux de base si le serveur n'en annonce pas.
  build: HeroBuild
  castleId: string
  plan: CastlePlan
  expiresAt: string
}

const unexpected = (status?: number) => new ApiError('Réponse inattendue du serveur', status)

// Lance un raid sur un château. Refus possibles (message du serveur) : château protégé, quota atteint, son propre château.
export async function startRaid(token: string, castleId: string, fetchImpl: FetchFn = defaultFetch, hero?: HeroId): Promise<StartedRaid> {
  const { status, body } = await callApi(fetchImpl, '/api/raids/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...bearer(token) },
    body: JSON.stringify({ castleId, hero }),
  })
  const raid = (body ?? {}) as Partial<StartedRaid>
  if (
    typeof raid.raidId !== 'string' ||
    typeof raid.seed !== 'number' ||
    !isHeroId(raid.hero) ||
    typeof raid.castleId !== 'string' ||
    typeof raid.plan !== 'object' ||
    raid.plan === null ||
    typeof raid.expiresAt !== 'string'
  ) {
    throw unexpected(status)
  }
  const build = raid.build === undefined ? DEFAULT_BUILD : raid.build
  if (!checkBuildShape(raid.hero, build).ok) throw unexpected(status)
  return { raidId: raid.raidId, seed: raid.seed, hero: raid.hero, build, castleId: raid.castleId, plan: raid.plan, expiresAt: raid.expiresAt }
}

export async function canStartRaid(token: string, castleId: string, fetchImpl: FetchFn = defaultFetch): Promise<boolean> {
  const { status, body } = await callApi(fetchImpl, `/api/raids/availability/${encodeURIComponent(castleId)}`, { headers: bearer(token) })
  const available = (body as { available?: unknown } | null)?.available
  if (typeof available !== 'boolean') throw unexpected(status)
  return available
}

// Termine le raid : le serveur le rejoue avec sa graine, puis règle butin et trophées.
export async function finishRaid(
  token: string,
  raidId: string,
  replay: Replay,
  claimed: RaidResult,
  fetchImpl: FetchFn = defaultFetch,
): Promise<VerifyResponse> {
  const { status, body } = await callApi(fetchImpl, `/api/raids/${encodeURIComponent(raidId)}/finish`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...bearer(token) },
    body: JSON.stringify({ replay, claimed }),
  })
  const answer = (body ?? {}) as Partial<VerifyResponse>
  if (typeof answer.result !== 'object' || answer.result === null || !('match' in answer)) throw unexpected(status)
  return answer as VerifyResponse
}
