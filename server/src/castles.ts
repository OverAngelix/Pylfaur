import type { FastifyInstance } from 'fastify'
import { InvalidReplayError, assertValidReplay, isHeroId, republishWaitMs, runRaid, validateCastle } from '@castle-raid/sim'
import type { AccountStore } from './accounts.ts'
import { accountOf, requireAccount } from './auth.ts'
import type { CastleStore } from './castle-store.ts'
import type { RaidStore } from './raid-store.ts'
import { BODY_LIMIT } from './limits.ts'

export function registerCastleRoutes(app: FastifyInstance, store: CastleStore, accounts: AccountStore, raids: RaidStore): void {
  // Publication : le plan doit être valide ET le propriétaire doit avoir réussi son propre château.
  // La preuve est rejouée ici, sur le plan reçu : une victoire obtenue sur un autre plan ne vaut rien.
  app.post('/api/castles', { bodyLimit: BODY_LIMIT }, async (request, reply) => {
    const ownerId = requireAccount(request, reply, accounts)?.id
    if (!ownerId) return reply

    // Republier garde l'or et le bouclier : le délai empêche d'en abuser pour changer de défense en pleine attaque.
    const existing = store.getByOwner(ownerId)
    const waitMs = existing ? republishWaitMs(Date.parse(existing.updatedAt), store.now().getTime()) : 0
    if (waitMs > 0) {
      const minutes = Math.ceil(waitMs / 60_000)
      return reply.code(429).send({ error: `Tu as publié il y a peu : réessaie dans ${minutes} min.`, retryAfterMinutes: minutes })
    }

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
    const ownerId = requireAccount(request, reply, accounts)?.id
    if (!ownerId) return reply
    const castle = store.getByOwner(ownerId)
    if (!castle) return reply.code(404).send({ error: 'Aucun château publié.' })
    return { id: castle.id, plan: castle.plan, cost: castle.cost, createdAt: castle.createdAt, updatedAt: castle.updatedAt }
  })

  // Un château se lit sans identifiant ; `mine` dit seulement s'il appartient à l'appelant.
  app.get<{ Params: { id: string } }>('/api/castles/:id', async (request, reply) => {
    const castle = store.get(request.params.id)
    if (!castle) return reply.code(404).send({ error: 'Château introuvable.' })
    const caller = accountOf(request, accounts)
    return {
      id: castle.id,
      plan: castle.plan,
      cost: castle.cost,
      mine: caller?.id === castle.ownerId,
      updatedAt: castle.updatedAt,
    }
  })

  app.get('/api/castles', async (request, reply) => {
    const ownerId = requireAccount(request, reply, accounts)?.id
    if (!ownerId) return reply
    return { castles: raids.listTargets(ownerId) }
  })

  // Choix du héros pour les prochains raids (un raid déjà lancé garde le sien).
  app.put('/api/profile/hero', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const hero = (request.body as { hero?: unknown } | null)?.hero
    if (!isHeroId(hero)) return reply.code(400).send({ error: 'Héros inconnu.' })
    accounts.setHero(account.id, hero)
    return { hero }
  })

  // Profil du joueur : bourse, trophées et état de son château (trésor, bouclier).
  app.get('/api/profile', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const profile = accounts.profile(account.id)
    const castle = store.getByOwner(account.id)
    const economy = castle ? store.economyOf(castle.id) : null
    return {
      username: account.username,
      hero: accounts.hero(account.id),
      gold: profile?.gold ?? 0,
      trophies: profile?.trophies ?? 0,
      castle: castle && economy ? { id: castle.id, treasure: economy.treasure, shieldUntil: economy.shieldUntil } : null,
    }
  })
}
