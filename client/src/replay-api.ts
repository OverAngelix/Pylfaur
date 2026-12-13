import type { CastlePlan, RaidResult, Replay } from '@pylfaur/sim'
import { ApiError, callApi } from './api.ts'
import { bearer } from './auth-api.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

// Un raid terminé à regarder, vu par l'attaquant ou par le défenseur.
export interface RaidReplay {
  raidId: string
  role: 'attacker' | 'defender'
  attacker: string
  target: string
  plan: CastlePlan
  replay: Replay
  result: RaidResult
  at: string
}

const OUTCOMES = ['won', 'dead', 'timeout']

// Un refus (replay effacé, anciennes règles) est une ApiError dont le message l'explique.
export async function fetchReplay(token: string, raidId: string, fetchImpl: FetchFn = defaultFetch): Promise<RaidReplay> {
  const { status, body } = await callApi(fetchImpl, `/api/raids/${encodeURIComponent(raidId)}/replay`, { headers: bearer(token) })
  const r = (body ?? {}) as Partial<RaidReplay>
  const result = r.result as Partial<RaidResult> | undefined
  if (
    typeof r.raidId !== 'string' ||
    (r.role !== 'attacker' && r.role !== 'defender') ||
    typeof r.attacker !== 'string' ||
    typeof r.target !== 'string' ||
    typeof r.plan !== 'object' || r.plan === null ||
    typeof r.replay !== 'object' || r.replay === null ||
    typeof result !== 'object' || result === null ||
    !OUTCOMES.includes(result.status as string) || typeof result.ticks !== 'number' || typeof result.hp !== 'number' || typeof result.hash !== 'number' ||
    typeof r.at !== 'string'
  ) {
    throw new ApiError('Réponse inattendue du serveur', status)
  }
  return r as RaidReplay
}
