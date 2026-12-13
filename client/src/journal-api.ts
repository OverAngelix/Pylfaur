import { ApiError, callApi } from './api.ts'
import { bearer } from './auth-api.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

type Outcome = 'won' | 'dead' | 'timeout'

// Un raid subi par mon château.
export interface ReceivedRaid {
  id: string
  attacker: string
  outcome: Outcome
  loot: number
  trophies: number
  at: string
  // Pas encore vu dans le journal avant cette consultation.
  unread: boolean
  // Faux quand le replay a été effacé.
  replayable: boolean
}

// Un raid que j'ai lancé, terminé ou abandonné.
export interface SentRaid {
  id: string
  target: string
  status: 'finished' | 'expired' | 'abandoned'
  outcome: Outcome | null
  loot: number
  trophies: number
  at: string
  replayable: boolean
}

const OUTCOMES = ['won', 'dead', 'timeout']
const STATUSES = ['finished', 'expired', 'abandoned']
const unexpected = (status?: number) => new ApiError('Réponse inattendue du serveur', status)

async function fetchList<T>(path: string, token: string, parse: (raw: Record<string, unknown>) => T | null, fetchImpl: FetchFn): Promise<T[]> {
  const { status, body } = await callApi(fetchImpl, path, { headers: bearer(token) })
  const raids = (body as { raids?: unknown } | null)?.raids
  if (!Array.isArray(raids)) throw unexpected(status)
  return raids.map((raw) => {
    const entry = parse((raw ?? {}) as Record<string, unknown>)
    if (!entry) throw unexpected(status)
    return entry
  })
}

export const fetchReceivedRaids = (token: string, fetchImpl: FetchFn = defaultFetch) =>
  fetchList<ReceivedRaid>(
    '/api/raids/received',
    token,
    (r) =>
      typeof r.id === 'string' && typeof r.attacker === 'string' && OUTCOMES.includes(r.outcome as string) && typeof r.loot === 'number' && typeof r.trophies === 'number' && typeof r.at === 'string' && typeof r.unread === 'boolean' && typeof r.replayable === 'boolean'
        ? (r as unknown as ReceivedRaid)
        : null,
    fetchImpl,
  )

export const fetchSentRaids = (token: string, fetchImpl: FetchFn = defaultFetch) =>
  fetchList<SentRaid>(
    '/api/raids/sent',
    token,
    (r) =>
      typeof r.id === 'string' &&
      typeof r.target === 'string' &&
      STATUSES.includes(r.status as string) &&
      (r.outcome === null || OUTCOMES.includes(r.outcome as string)) &&
      typeof r.loot === 'number' &&
      typeof r.trophies === 'number' &&
      typeof r.at === 'string' &&
      typeof r.replayable === 'boolean'
        ? (r as unknown as SentRaid)
        : null,
    fetchImpl,
  )
