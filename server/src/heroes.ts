import type { FastifyInstance } from 'fastify'
import { isHeroId } from '@pylfaur/sim'
import type { BuyRefusal, HeroId, RefundRefusal } from '@pylfaur/sim'
import type { AccountStore } from './accounts.ts'
import { requireAccount } from './auth.ts'

const BUY_REFUSALS: Record<BuyRefusal, { code: number; error: string }> = {
  unknown: { code: 404, error: 'Ce talent n’existe pas.' },
  owned: { code: 409, error: 'Tu as déjà ce talent.' },
  sealed: { code: 409, error: 'Cette compétence n’existe pas encore.' },
  'not-linked': { code: 409, error: 'Ce talent doit toucher un talent que tu as déjà : trace ton chemin depuis le centre.' },
  'not-enough-points': { code: 409, error: 'Pas assez de points : monte ton héros de niveau.' },
}

const REFUND_REFUSALS: Record<RefundRefusal, { code: number; error: string }> = {
  unknown: { code: 404, error: 'Ce talent n’existe pas.' },
  'not-owned': { code: 409, error: 'Tu n’as pas ce talent.' },
  needed: { code: 409, error: 'D’autres talents en dépendent : rembourse-les d’abord.' },
}

// Arbre de talents d'un héros : acheter un nœud, choisir ses compétences, tout remettre à zéro. Chaque route répond par le profil à jour.
export function registerHeroRoutes(app: FastifyInstance, accounts: AccountStore, respond: (account: { id: string; username: string }) => unknown): void {
  const heroOf = (hero: string): HeroId | null => (isHeroId(hero) ? hero : null)

  app.post<{ Params: { hero: string } }>('/api/heroes/:hero/talents', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const hero = heroOf(request.params.hero)
    if (!hero) return reply.code(404).send({ error: 'Héros inconnu.' })
    const id = (request.body as { id?: unknown } | null)?.id
    if (typeof id !== 'string') return reply.code(400).send({ error: 'Il faut dire quel talent acheter.' })
    const outcome = accounts.heroes.buy(account.id, hero, id)
    if (!outcome.ok) {
      const refusal = BUY_REFUSALS[outcome.reason]
      return reply.code(refusal.code).send({ error: refusal.error, code: outcome.reason })
    }
    return respond(account)
  })

  app.post<{ Params: { hero: string } }>('/api/heroes/:hero/refund', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const hero = heroOf(request.params.hero)
    if (!hero) return reply.code(404).send({ error: 'Héros inconnu.' })
    const id = (request.body as { id?: unknown } | null)?.id
    if (typeof id !== 'string') return reply.code(400).send({ error: 'Il faut dire quel talent rembourser.' })
    const outcome = accounts.heroes.refund(account.id, hero, id)
    if (!outcome.ok) {
      if (outcome.reason === 'not-enough-gold') {
        return reply.code(409).send({ error: `Pas assez d’or : il en faut ${outcome.needed ?? 0}.`, code: outcome.reason, needed: outcome.needed })
      }
      const refusal = REFUND_REFUSALS[outcome.reason]
      return reply.code(refusal.code).send({ error: refusal.error, code: outcome.reason })
    }
    return respond(account)
  })

  app.put<{ Params: { hero: string } }>('/api/heroes/:hero/slots', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const hero = heroOf(request.params.hero)
    if (!hero) return reply.code(404).send({ error: 'Héros inconnu.' })
    const outcome = accounts.heroes.setSlots(account.id, hero, (request.body as { slots?: unknown } | null)?.slots)
    if (!outcome.ok) return reply.code(409).send({ error: `Choix impossible : ${outcome.error}.`, code: 'invalid-slots' })
    return respond(account)
  })

  app.post<{ Params: { hero: string } }>('/api/heroes/:hero/reset', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const hero = heroOf(request.params.hero)
    if (!hero) return reply.code(404).send({ error: 'Héros inconnu.' })
    const outcome = accounts.heroes.reset(account.id, hero)
    if (!outcome.ok) {
      const error =
        outcome.reason === 'nothing-to-reset' ? 'Il n’y a rien à remettre à zéro.' : `Pas assez d’or : il en faut ${outcome.needed ?? 0}.`
      return reply.code(409).send({ error, code: outcome.reason, ...(outcome.needed === undefined ? {} : { needed: outcome.needed }) })
    }
    return respond(account)
  })
}
