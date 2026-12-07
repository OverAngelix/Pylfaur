import type { FastifyInstance } from 'fastify'
import { InvalidReplayError, assertValidReplay, demoRoom, runRaid } from '@castle-raid/sim'
import type { RaidResult } from '@castle-raid/sim'

// Un replay maximal (une entrée par tick pendant tout le raid) pèse environ 94 Ko.
const BODY_LIMIT = 128 * 1024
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

export function registerRaidRoutes(app: FastifyInstance): void {
  // Étape 1 : une seule salle. L'éditeur de château la remplacera par un plan enregistré.
  const room = demoRoom()

  app.post('/api/raids/verify', { bodyLimit: BODY_LIMIT }, async (request, reply) => {
    try {
      const body = request.body
      if (typeof body !== 'object' || body === null) throw new InvalidReplayError('corps invalide')
      const { replay, claimed: rawClaimed } = body as Record<string, unknown>
      const claimed = parseClaimed(rawClaimed)
      assertValidReplay(replay)
      const result = runRaid(room, replay)
      return { result, match: claimed ? sameResult(result, claimed) : null }
    } catch (error) {
      if (error instanceof InvalidReplayError) return reply.code(400).send({ error: error.message })
      throw error
    }
  })
}
