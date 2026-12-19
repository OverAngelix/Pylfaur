import type { FastifyInstance } from 'fastify'
import {
  MAX_RAIDS_PER_CASTLE_PER_WINDOW,
  MAX_RAIDS_PER_WINDOW,
  QUOTA_WINDOW_HOURS,
  RAID_VALIDITY_MINUTES,
  REPLAY_RETENTION_DAYS,
  InvalidReplayError,
  assertValidReplay,
  demoRoom,
  isHeroId,
  runRaid,
} from '@pylfaur/sim'
import type { RaidResult } from '@pylfaur/sim'
import type { AccountStore } from './accounts.ts'
import { requireAccount } from './auth.ts'
import { BODY_LIMIT } from './limits.ts'
import type { RaidStore } from './raid-store.ts'

const STATUSES = ['won', 'dead', 'timeout']

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

function parseClaimed(value: unknown): RaidResult | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'object' || value === null) throw new InvalidReplayError('résultat annoncé invalide')
  const c = value as Record<string, unknown>
  if (typeof c.status !== 'string' || !STATUSES.includes(c.status) || !isInt(c.ticks) || !isInt(c.hp) || !isInt(c.hash)) {
    throw new InvalidReplayError('résultat annoncé invalide')
  }
  return { status: c.status as RaidResult['status'], ticks: c.ticks, hp: c.hp, hash: c.hash }
}

function sameResult(a: RaidResult, b: RaidResult): boolean {
  return a.status === b.status && a.ticks === b.ticks && a.hp === b.hp && a.hash === b.hash
}

const minutesLeft = (ms: number) => Math.max(1, Math.ceil(ms / 60_000))

export function registerRaidRoutes(app: FastifyInstance, raids: RaidStore, accounts: AccountStore): void {
  const demo = demoRoom()

  // Raid sur la salle de démonstration : rejouée pour comparer, sans aucun effet (ni butin ni trophées).
  app.post('/api/raids/verify', { bodyLimit: BODY_LIMIT }, async (request, reply) => {
    try {
      const body = request.body
      if (typeof body !== 'object' || body === null) throw new InvalidReplayError('corps invalide')
      const { replay, claimed: rawClaimed } = body as Record<string, unknown>
      const claimed = parseClaimed(rawClaimed)
      assertValidReplay(replay)
      const result = runRaid(demo, replay)
      return { result, match: claimed ? sameResult(result, claimed) : null }
    } catch (error) {
      if (error instanceof InvalidReplayError) return reply.code(400).send({ error: error.message })
      throw error
    }
  })

  // Journal : raids subis par mon château, et raids que j'ai lancés.
  app.get('/api/raids/received', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    return account ? { raids: raids.received(account.id) } : reply
  })

  app.get('/api/raids/sent', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    return account ? { raids: raids.sent(account.id) } : reply
  })

  // Revoir un raid terminé : réservé à celui qui l'a lancé et à celui qui l'a subi.
  app.get<{ Params: { id: string } }>('/api/raids/:id/replay', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const outcome = raids.replayOf(account.id, request.params.id)
    if (outcome.ok) return outcome.replay
    switch (outcome.reason) {
      case 'not-found':
        return reply.code(404).send({ error: 'Raid introuvable.' })
      case 'replay-deleted':
        return reply.code(410).send({ error: `Ce replay a été effacé (il est gardé ${REPLAY_RETENTION_DAYS} jours).`, reason: outcome.reason })
      case 'outdated-rules':
        return reply.code(409).send({ error: 'Ce replay date d’une ancienne version des règles.', reason: outcome.reason })
    }
  })

  app.get<{ Params: { castleId: string } }>('/api/raids/availability/:castleId', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    return { available: raids.canStart(account.id, request.params.castleId) }
  })

  // Lancement d'un raid sur un château : le serveur tire la graine et la verrouille.
  app.post('/api/raids/start', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const { castleId, hero } = (request.body ?? {}) as { castleId?: unknown; hero?: unknown }
    if (typeof castleId !== 'string') return reply.code(400).send({ error: 'castleId manquant.' })

    if (hero !== undefined && !isHeroId(hero)) return reply.code(400).send({ error: 'Héros inconnu.' })

    const outcome = raids.start(account.id, castleId, hero)
    if (outcome.ok) {
      const { id, seed, hero, build, plan, expiresAt } = outcome.raid
      return reply.code(201).send({ raidId: id, seed, hero, build, castleId, plan, expiresAt })
    }
    switch (outcome.reason) {
      case 'castle-not-found':
        return reply.code(404).send({ error: 'Château introuvable.' })
      case 'own-castle':
        return reply.code(400).send({ error: 'Tu ne peux pas piller ton propre château.', reason: outcome.reason })
      case 'unreadable-castle':
        return reply.code(409).send({ error: 'Ce château est illisible.', reason: outcome.reason })
      case 'shielded': {
        const minutes = minutesLeft(outcome.retryAfterMs ?? 0)
        return reply.code(409).send({ error: `Ce château est protégé encore ${minutes} min.`, reason: outcome.reason, retryAfterMs: outcome.retryAfterMs })
      }
      case 'castle-quota':
        return reply.code(429).send({
          error: `Tu as déjà pillé ce château ${MAX_RAIDS_PER_CASTLE_PER_WINDOW} fois ces dernières ${QUOTA_WINDOW_HOURS} h.`,
          reason: outcome.reason,
        })
      case 'daily-quota':
        return reply.code(429).send({
          error: `Limite de ${MAX_RAIDS_PER_WINDOW} raids atteinte sur les dernières ${QUOTA_WINDOW_HOURS} h.`,
          reason: outcome.reason,
        })
    }
  })

  // Fin d'un raid : le serveur rejoue avec la graine qu'il a émise et règle butin, trophées et bouclier.
  app.post<{ Params: { id: string } }>('/api/raids/:id/finish', { bodyLimit: BODY_LIMIT }, async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    try {
      const body = request.body
      if (typeof body !== 'object' || body === null) throw new InvalidReplayError('corps invalide')
      const { replay, claimed: rawClaimed } = body as Record<string, unknown>
      const claimed = parseClaimed(rawClaimed)
      assertValidReplay(replay)

      const outcome = raids.finish(account.id, request.params.id, replay, claimed)
      if (outcome.ok) return { result: outcome.result, match: outcome.match, settlement: outcome.settlement, canRetry: outcome.canRetry }
      switch (outcome.reason) {
        case 'not-found':
          return reply.code(404).send({ error: 'Raid introuvable.' })
        case 'already-finished':
          return reply.code(409).send({ error: 'Ce raid est déjà terminé.', reason: outcome.reason })
        case 'expired':
          return reply.code(410).send({
            error: `Ce raid a expiré : il fallait le terminer dans les ${RAID_VALIDITY_MINUTES} minutes.`,
            reason: outcome.reason,
          })
        case 'seed-mismatch':
          return reply.code(400).send({ error: 'La graine du replay n’est pas celle du raid.', reason: outcome.reason })
        case 'hero-mismatch':
          return reply.code(400).send({ error: 'Le héros du replay n’est pas celui du raid.', reason: outcome.reason })
        case 'build-mismatch':
          return reply.code(400).send({ error: 'Les compétences du replay ne sont pas celles du raid.', reason: outcome.reason })
      }
    } catch (error) {
      if (error instanceof InvalidReplayError) return reply.code(400).send({ error: error.message })
      throw error
    }
  })
}
