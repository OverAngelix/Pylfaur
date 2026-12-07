import type { FastifyInstance } from 'fastify'
import { InvalidReplayError, assertValidReplay, demoRoom, runRaid, validateCastle } from '@castle-raid/sim'
import type { RaidResult, Room } from '@castle-raid/sim'
import type { CastleStore } from './castle-store.ts'
import { BODY_LIMIT } from './limits.ts'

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

// Le raid se joue sur la salle de démonstration, ou sur un château publié si `castleId` est donné.
function roomOfCastle(store: CastleStore, castleId: unknown): Room | null {
  if (typeof castleId !== 'string') throw new InvalidReplayError('castleId invalide')
  const castle = store.get(castleId)
  if (!castle) return null
  const validation = validateCastle(castle.plan)
  return validation.ok ? validation.room : null
}

export function registerRaidRoutes(app: FastifyInstance, store: CastleStore): void {
  const demo = demoRoom()

  app.post('/api/raids/verify', { bodyLimit: BODY_LIMIT }, async (request, reply) => {
    try {
      const body = request.body
      if (typeof body !== 'object' || body === null) throw new InvalidReplayError('corps invalide')
      const { replay, claimed: rawClaimed, castleId } = body as Record<string, unknown>
      const claimed = parseClaimed(rawClaimed)
      const room = castleId === undefined ? demo : roomOfCastle(store, castleId)
      if (!room) return reply.code(404).send({ error: 'Château introuvable.' })
      assertValidReplay(replay)
      const result = runRaid(room, replay)
      return { result, match: claimed ? sameResult(result, claimed) : null }
    } catch (error) {
      if (error instanceof InvalidReplayError) return reply.code(400).send({ error: error.message })
      throw error
    }
  })
}
