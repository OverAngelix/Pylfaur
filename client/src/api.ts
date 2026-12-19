import type { HeroId, RaidResult } from '@pylfaur/sim'

// Ce que le serveur a réglé à la fin d'un raid sur un château.
export interface Settlement {
  loot: number
  attackerDelta: number
  attackerTrophies: number
  gold: number
  // Bois et pierre gagnés par ce raid.
  wood: number
  stone: number
  shielded: boolean
  // Expérience du héros joué : gagnée par ce raid, total, et niveau avant et après (plafonné par le château).
  xp?: { hero: HeroId; gained: number; total: number; levelBefore: number; level: number }
}

export interface VerifyResponse {
  result: RaidResult
  match: boolean | null
  settlement?: Settlement
  canRetry?: boolean
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

// Appel JSON commun : transforme réseau coupé, réponse illisible et erreurs HTTP en ApiError au message lisible.
// Les statuts listés dans `allow` ne sont pas des erreurs (ex. 404 = « pas de château » pour certains appels).
export async function callApi(
  fetchImpl: FetchFn,
  url: string,
  init: RequestInit,
  allow: number[] = [],
): Promise<{ status: number; body: unknown }> {
  let response: Response
  try {
    response = await fetchImpl(url, init)
  } catch {
    throw new ApiError('Serveur injoignable')
  }

  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    if (!allow.includes(response.status)) throw new ApiError(`Réponse illisible (HTTP ${response.status})`, response.status)
  }
  if (!response.ok && !allow.includes(response.status)) {
    const reason = (body as { error?: unknown } | null)?.error
    throw new ApiError(typeof reason === 'string' ? reason : `HTTP ${response.status}`, response.status)
  }
  return { status: response.status, body }
}
