import type { FastifyInstance, FastifyReply } from 'fastify'
import {
  DEFAULT_BUILD, DEFAULT_HERO, HERO_IDS, InvalidReplayError, assertValidReplay, buildsEqual, isHeroId, levelDef, limitsForLevel, newContentAt, nextUpgrade, republishWaitMs, runRaid,
  treasureCapOf, unlockedChars, validateCastle,
} from '@pylfaur/sim'
import type { AccountStore } from './accounts.ts'
import { accountOf, requireAccount } from './auth.ts'
import type { CastleStore } from './castle-store.ts'
import { registerHeroRoutes } from './heroes.ts'
import type { WorkshopOutcome, WorkshopRefusal } from './workshop-store.ts'
import type { RaidStore } from './raid-store.ts'
import { BODY_LIMIT } from './limits.ts'

// Ce que le profil dit du rôle admin : rien du tout pour un joueur simple (`isAdmin` faux), la pastille des retours à traiter pour l'admin.
export type AdminProfile = (account: { username: string }) => { isAdmin: boolean; pendingFeedback?: number }

export function registerCastleRoutes(
  app: FastifyInstance,
  store: CastleStore,
  accounts: AccountStore,
  raids: RaidStore,
  adminProfile: AdminProfile = () => ({ isAdmin: false }),
): void {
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

    // Le château doit respecter le niveau de son propriétaire (salles, budget, contenus débloqués).
    const validation = validateCastle(plan, limitsForLevel(accounts.levelOf(ownerId)))
    if (!validation.ok) {
      return reply.code(400).send({ error: validation.errors[0]?.message ?? 'Château invalide.', errors: validation.errors })
    }

    try {
      assertValidReplay(proof)
      // On prouve son château avec le héros qu'on joue, build compris : celui du compte, pas un autre qu'on se serait donné.
      const stored = accounts.heroes.get(ownerId, proof.hero ?? DEFAULT_HERO)
      if (!buildsEqual(proof.build ?? DEFAULT_BUILD, stored)) {
        return reply.code(400).send({ error: 'La preuve n’utilise pas ton build actuel : refais le test avec ton héros.', reason: 'build-mismatch' })
      }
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

  // Le joueur a fermé le tutoriel d'accueil : il ne s'ouvrira plus tout seul.
  app.put('/api/profile/tutorial', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    accounts.markTutorialSeen(account.id)
    return { tutorialSeen: true }
  })

  // Profil du joueur : bourse, bois et pierre, Atelier, trophées, niveau (avec ce qu'il permet et ce que le suivant apporte) et état de son château.
  const profileBody = (account: { id: string; username: string }) => {
    const profile = accounts.profile(account.id)
    const level = profile?.level ?? 1
    const castle = store.getByOwner(account.id)
    const economy = castle ? store.economyOf(castle.id) : null
    const def = levelDef(level)
    const next = nextUpgrade(level)
    const workshop = accounts.workshop.view(account.id, level)
    return {
      achievements: accounts.achievements.book(account.id),
      username: account.username,
      newRaids: raids.unreadCount(account.id),
      hero: accounts.hero(account.id),
      // Niveau, barre d'expérience et plafond du château de chacun des trois héros.
      heroes: Object.fromEntries(HERO_IDS.map((id) => [id, accounts.heroes.state(account.id, id)])),
      tutorialSeen: accounts.tutorialSeen(account.id),
      ...adminProfile(account),
      gold: profile?.gold ?? 0,
      wood: workshop.wood,
      stone: workshop.stone,
      workshop,
      trophies: profile?.trophies ?? 0,
      level,
      // Ce que permet le niveau actuel : de quoi limiter l'éditeur.
      limits: { rooms: def.rooms, budget: def.budget, treasureCap: treasureCapOf(level), unlocked: [...unlockedChars(level)].sort() },
      // Le niveau suivant : son prix et ce qu'il apporte ; null au niveau maximum.
      next: next
        ? { ...next, rooms: levelDef(next.level).rooms, budget: levelDef(next.level).budget, treasureCap: treasureCapOf(next.level), newContent: newContentAt(next.level) }
        : null,
      castle: castle && economy ? { id: castle.id, treasure: economy.treasure, treasureCap: economy.treasureCap, shieldUntil: economy.shieldUntil } : null,
    }
  }

  app.post<{ Params: { id: string } }>('/api/achievements/:id/claim', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    if (!accounts.achievements.claim(account.id, request.params.id)) return reply.code(409).send({ error: 'Ce succès est encore en cours.' })
    return profileBody(account)
  })
  app.post<{ Params: { id: string } }>('/api/raids/:id/watched', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    if (!accounts.achievements.watched(account.id, request.params.id)) return reply.code(404).send({ error: 'Replay indisponible.' })
    return profileBody(account)
  })

  app.get('/api/profile', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    return profileBody(account)
  })

  // Améliorer le château d'un niveau : or et matériaux débités, refus expliqués (409).
  app.post('/api/castle/upgrade', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const outcome = accounts.upgrade(account.id)
    if (!outcome.ok) {
      const error = {
        'max-level': 'Ton château est déjà au niveau maximum.',
        'not-enough-gold': `Pas assez d’or : il en faut ${'needed' in outcome ? outcome.needed : 0}.`,
        'not-enough-wood': `Pas assez de bois : il en faut ${'needed' in outcome ? outcome.needed : 0}.`,
        'not-enough-stone': `Pas assez de pierre : il en faut ${'needed' in outcome ? outcome.needed : 0}.`,
      }[outcome.reason]
      return reply.code(409).send({ error, code: outcome.reason, ...('needed' in outcome ? { needed: outcome.needed } : {}) })
    }
    return profileBody(account)
  })

  registerHeroRoutes(app, accounts, profileBody)

  // Atelier : embaucher, descendre d'une grille, agrandir l'entrepôt. Chaque refus est expliqué (409) ; le profil à jour répond au succès.
  const refusals: Record<WorkshopRefusal, (needed?: number) => string> = {
    'not-enough-gold': (needed) => `Pas assez d’or : il en faut ${needed ?? 0}.`,
    'max-workers': () => 'Tu as déjà autant de travailleurs que ton niveau de château le permet.',
    'mine-not-finished': () => 'La grille en cours n’est pas finie : les mineurs creusent encore.',
    'max-depth': () => 'Les mineurs ont atteint le fond de la mine.',
    'max-warehouse': () => 'Ton entrepôt est déjà au niveau maximum.',
  }
  const answer = (outcome: WorkshopOutcome, account: { id: string; username: string }, reply: FastifyReply) => {
    if (outcome.ok) return profileBody(account)
    return reply.code(409).send({ error: refusals[outcome.reason](outcome.needed), code: outcome.reason, ...(outcome.needed === undefined ? {} : { needed: outcome.needed }) })
  }

  app.post('/api/workshop/hire', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const kind = (request.body as { kind?: unknown } | null)?.kind
    if (kind !== 'miner' && kind !== 'lumberjack') return reply.code(400).send({ error: 'Il faut choisir un mineur ou un bûcheron.' })
    return answer(accounts.workshop.hire(account.id, kind, accounts.levelOf(account.id)), account, reply)
  })

  app.post('/api/workshop/descend', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    return answer(accounts.workshop.descend(account.id), account, reply)
  })

  app.post('/api/workshop/warehouse', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    return answer(accounts.workshop.upgradeWarehouse(account.id), account, reply)
  })
}
