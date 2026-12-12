import type { RaidResult, Replay } from '@castle-raid/sim'

// Ce que le serveur a réglé à la fin d'un raid sur un château (absent pour la démo).
export interface Settlement {
  loot: number
  attackerDelta: number
  attackerTrophies: number
  gold: number
  // Matériaux gagnés par ce raid et total après le raid.
  materials: number
  materialsTotal: number
  shielded: boolean
}

export interface VerifyResponse {
  result: RaidResult
  match: boolean | null
  settlement?: Settlement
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

function postVerify(payload: object, fetchImpl: FetchFn): Promise<VerifyResponse> {
  return callApi(fetchImpl, '/api/raids/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  }).then(({ body }) => body as VerifyResponse)
}

// Raid sur la salle de démonstration : rejoué par le serveur pour comparer, sans butin.
export function verifyRaid(replay: Replay, claimed: RaidResult, fetchImpl: FetchFn = defaultFetch): Promise<VerifyResponse> {
  return postVerify({ replay, claimed }, fetchImpl)
}
