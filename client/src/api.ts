import type { RaidResult, Replay } from '@castle-raid/sim'

export interface VerifyResponse {
  result: RaidResult
  match: boolean | null
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

export async function verifyRaid(
  replay: Replay,
  claimed: RaidResult,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): Promise<VerifyResponse> {
  let response: Response
  try {
    response = await fetchImpl('/api/raids/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ replay, claimed }),
    })
  } catch {
    throw new ApiError('Serveur injoignable')
  }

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
  return body as VerifyResponse
}
