import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { InvalidReplayError, assertValidReplay, runRaid, validateCastle } from '@castle-raid/sim'
import type { CastleStore } from './castle-store.ts'
import { BODY_LIMIT } from './limits.ts'

// Identifiant anonyme du navigateur, en attendant les comptes (étape 3). Il sert à reconnaître
// le propriétaire d'un château : ce n'est pas une authentification.
const PLAYER_ID = /^[A-Za-z0-9_-]{16,64}$/

export function playerIdOf(request: FastifyRequest, reply: FastifyReply): string | null {
  const header = request.headers['x-player-id']
  if (typeof header === 'string' && PLAYER_ID.test(header)) return header
  void reply.code(400).send({ error: 'Identifiant de joueur absent ou invalide (en-tête x-player-id).' })
  return null
}

export function registerCastleRoutes(app: FastifyInstance, store: CastleStore): void {
  // Publication : le plan doit être valide ET le propriétaire doit avoir réussi son propre château.
  // La preuve est rejouée ici, sur le plan reçu : une victoire obtenue sur un autre plan ne vaut rien.
  app.post('/api/castles', { bodyLimit: BODY_LIMIT }, async (request, reply) => {
    const ownerId = playerIdOf(request, reply)
    if (!ownerId) return reply

    const body = request.body
    if (typeof body !== 'object' || body === null) return reply.code(400).send({ error: 'Corps invalide.' })
    const { plan, proof } = body as Record<string, unknown>

    const validation = validateCastle(plan)
    if (!validation.ok) {
      return reply.code(400).send({ error: validation.errors[0]?.message ?? 'Château invalide.', errors: validation.errors })
    }

    try {
      assertValidReplay(proof)
      const result = runRaid(validation.room, proof)
      if (result.status !== 'won') {
        return reply.code(400).send({ error: 'La preuve ne réussit pas ce château : il faut le gagner avant de le publier.', result })
      }
      const { id, created } = store.publish(ownerId, plan as never, validation.cost, proof)
      return reply.code(created ? 201 : 200).send({ id, cost: validation.cost, result })
    } catch (error) {
      if (error instanceof InvalidReplayError) return reply.code(400).send({ error: `Preuve invalide : ${error.message}` })
      throw error
    }
  })

  app.get('/api/castles/mine', async (request, reply) => {
    const ownerId = playerIdOf(request, reply)
    if (!ownerId) return reply
    const castle = store.getByOwner(ownerId)
    if (!castle) return reply.code(404).send({ error: 'Aucun château publié.' })
    return { id: castle.id, plan: castle.plan, cost: castle.cost, createdAt: castle.createdAt, updatedAt: castle.updatedAt }
  })

  // Un château se lit sans identifiant ; `mine` dit seulement s'il appartient à l'appelant.
  app.get<{ Params: { id: string } }>('/api/castles/:id', async (request, reply) => {
    const castle = store.get(request.params.id)
    if (!castle) return reply.code(404).send({ error: 'Château introuvable.' })
    const header = request.headers['x-player-id']
    return {
      id: castle.id,
      plan: castle.plan,
      cost: castle.cost,
      mine: typeof header === 'string' && header === castle.ownerId,
      updatedAt: castle.updatedAt,
    }
  })

  app.get('/api/castles', async (request, reply) => {
    const ownerId = playerIdOf(request, reply)
    if (!ownerId) return reply
    return { castles: store.listOthers(ownerId) }
  })
}
