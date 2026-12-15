import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { Account, AccountStore } from './accounts.ts'
import { requireAccount } from './auth.ts'
import { FEEDBACK_CATEGORIES, isFeedbackCategory } from './feedback-store.ts'
import type { FeedbackStatus, FeedbackStore } from './feedback-store.ts'
import { FEEDBACK_DAILY_QUOTA, FEEDBACK_MESSAGE_MAX, FEEDBACK_MESSAGE_MIN } from './limits.ts'

// Les pseudos admin viennent de l'environnement (`ADMIN_USERNAMES`, séparés par des virgules), sans tenir compte de la casse.
export function parseAdmins(raw: string | undefined): string[] {
  return (raw ?? '').split(',').map((name) => name.trim().toLowerCase()).filter((name) => name.length > 0)
}

export interface AdminPolicy {
  isAdmin(username: string): boolean
}

export const adminPolicy = (usernames: readonly string[]): AdminPolicy => {
  const admins = new Set(usernames.map((name) => name.toLowerCase()))
  return { isAdmin: (username) => admins.has(username.toLowerCase()) }
}

// Réservé aux admins : 401 sans compte, 403 pour un joueur simple. La vérification est toujours ici, jamais seulement dans l'interface.
function requireAdmin(request: FastifyRequest, reply: FastifyReply, accounts: AccountStore, admins: AdminPolicy): Account | null {
  const account = requireAccount(request, reply, accounts)
  if (!account) return null
  if (!admins.isAdmin(account.username)) {
    void reply.code(403).send({ error: 'Réservé à l’administrateur.' })
    return null
  }
  return account
}

const isStatus = (value: unknown): value is FeedbackStatus => value === 'new' || value === 'validated'
const number = (value: unknown): number | undefined => {
  const n = typeof value === 'string' ? Number(value) : NaN
  return Number.isInteger(n) ? n : undefined
}

export function registerFeedbackRoutes(app: FastifyInstance, accounts: AccountStore, feedback: FeedbackStore, admins: AdminPolicy): void {
  app.post('/api/feedback', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    if (!account) return reply
    const body = (typeof request.body === 'object' && request.body !== null ? request.body : {}) as Record<string, unknown>
    if (!isFeedbackCategory(body.category)) return reply.code(400).send({ error: `Catégorie inconnue (${FEEDBACK_CATEGORIES.join(', ')}).` })
    if (typeof body.message !== 'string') return reply.code(400).send({ error: 'Il manque ton message.' })
    const outcome = feedback.create(account.id, { category: body.category, message: body.message, context: body.context })
    if (outcome.ok) return reply.code(201).send({ id: outcome.id })
    const refusal = {
      'too-short': { code: 400, error: `Ton message est trop court : ${FEEDBACK_MESSAGE_MIN} caractères au moins.` },
      'too-long': { code: 400, error: `Ton message est trop long : ${FEEDBACK_MESSAGE_MAX} caractères au plus.` },
      quota: { code: 429, error: `Déjà ${FEEDBACK_DAILY_QUOTA} retours aujourd’hui : reviens demain, merci !` },
      duplicate: { code: 409, error: 'Tu viens d’envoyer exactement ce message.' },
    }[outcome.reason]
    return reply.code(refusal.code).send({ error: refusal.error, code: outcome.reason })
  })

  app.get('/api/admin/feedback', async (request, reply) => {
    if (!requireAdmin(request, reply, accounts, admins)) return reply
    const query = request.query as Record<string, unknown>
    if (query.status !== undefined && !isStatus(query.status)) return reply.code(400).send({ error: 'Statut inconnu.' })
    if (query.category !== undefined && !isFeedbackCategory(query.category)) return reply.code(400).send({ error: 'Catégorie inconnue.' })
    const { items, total } = feedback.list({
      status: query.status as FeedbackStatus | undefined,
      category: query.category,
      limit: number(query.limit),
      offset: number(query.offset),
    })
    return { items, total, pending: feedback.pendingCount() }
  })

  app.patch<{ Params: { id: string } }>('/api/admin/feedback/:id', async (request, reply) => {
    if (!requireAdmin(request, reply, accounts, admins)) return reply
    const status = (request.body as { status?: unknown } | null)?.status
    if (status !== 'validated') return reply.code(400).send({ error: 'Seul le statut « validé » existe.' })
    const item = feedback.validate(request.params.id)
    return item ?? reply.code(404).send({ error: 'Retour introuvable.' })
  })

  app.delete<{ Params: { id: string } }>('/api/admin/feedback/:id', async (request, reply) => {
    if (!requireAdmin(request, reply, accounts, admins)) return reply
    return feedback.remove(request.params.id) ? reply.code(204).send() : reply.code(404).send({ error: 'Retour introuvable.' })
  })
}

// Pour le profil : seul l'admin voit la pastille, et la vérification reste faite par le serveur sur chaque route.
export function adminProfile(account: { username: string } | null, admins: AdminPolicy, feedback: FeedbackStore): { isAdmin: boolean; pendingFeedback?: number } {
  if (!account || !admins.isAdmin(account.username)) return { isAdmin: false }
  return { isAdmin: true, pendingFeedback: feedback.pendingCount() }
}
