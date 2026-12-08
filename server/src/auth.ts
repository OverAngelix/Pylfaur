import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { type Account, type AccountStore, UsernameTakenError } from './accounts.ts'
import { LOCK_MINUTES, MAX_LOGIN_FAILURES, PASSWORD_MAX, PASSWORD_MIN, USERNAME_PATTERN } from './limits.ts'
import { hashPassword, verifyAgainstDummy, verifyPassword } from './passwords.ts'

export function bearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization
  const match = typeof header === 'string' ? /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(header) : null
  return match?.[1] ?? null
}

// Compte de l'appelant s'il présente un jeton valide, sinon null (sans répondre).
export function accountOf(request: FastifyRequest, accounts: AccountStore): Account | null {
  const token = bearerToken(request)
  return token ? accounts.accountOfToken(token) : null
}

// Pour les routes réservées aux comptes : répond 401 et renvoie null si le jeton manque ou n'est plus valable.
export function requireAccount(request: FastifyRequest, reply: FastifyReply, accounts: AccountStore): Account | null {
  const account = accountOf(request, accounts)
  if (!account) void reply.code(401).send({ error: 'Connexion requise ou session expirée.' })
  return account
}

function credentials(body: unknown): { username: string; password: string } | null {
  if (typeof body !== 'object' || body === null) return null
  const { username, password } = body as Record<string, unknown>
  return typeof username === 'string' && typeof password === 'string' ? { username, password } : null
}

export function registerAuthRoutes(app: FastifyInstance, accounts: AccountStore): void {
  const open = (account: Account) => {
    const { token, expiresAt } = accounts.createSession(account.id)
    return { token, expiresAt, username: account.username }
  }

  app.post('/api/auth/register', async (request, reply) => {
    const given = credentials(request.body)
    if (!given) return reply.code(400).send({ error: 'Pseudo et mot de passe requis.' })
    if (!USERNAME_PATTERN.test(given.username)) {
      return reply.code(400).send({ error: 'Pseudo de 3 à 20 caractères : lettres, chiffres, _ et -.' })
    }
    if (given.password.length < PASSWORD_MIN || given.password.length > PASSWORD_MAX) {
      return reply.code(400).send({ error: `Mot de passe de ${PASSWORD_MIN} à ${PASSWORD_MAX} caractères.` })
    }
    try {
      const account = accounts.create(given.username, await hashPassword(given.password))
      return reply.code(201).send(open(account))
    } catch (error) {
      if (error instanceof UsernameTakenError) return reply.code(409).send({ error: 'Ce pseudo est déjà pris.' })
      throw error
    }
  })

  app.post('/api/auth/login', async (request, reply) => {
    const given = credentials(request.body)
    if (!given || given.username.length > 64 || given.password.length > PASSWORD_MAX) {
      return reply.code(400).send({ error: 'Pseudo et mot de passe requis.' })
    }

    const locked = accounts.lockedMinutes(given.username)
    if (locked > 0) {
      return reply.code(429).send({ error: `Trop d’échecs : réessaie dans ${locked} min.`, retryAfterMinutes: locked })
    }

    const account = accounts.findByUsername(given.username)
    const ok = account ? await verifyPassword(given.password, account.passwordHash) : await verifyAgainstDummy(given.password)
    if (!account || !ok) {
      const remaining = accounts.recordFailure(given.username)
      if (remaining === 0) {
        return reply.code(429).send({ error: `Trop d’échecs : compte bloqué ${LOCK_MINUTES} min.`, retryAfterMinutes: LOCK_MINUTES })
      }
      const plural = remaining > 1 ? 's' : ''
      return reply.code(401).send({
        error: `Pseudo ou mot de passe incorrect (${remaining} tentative${plural} restante${plural} sur ${MAX_LOGIN_FAILURES}).`,
        remaining,
      })
    }
    accounts.clearFailures(given.username)
    return open(account)
  })

  app.get('/api/auth/me', async (request, reply) => {
    const account = requireAccount(request, reply, accounts)
    return account ? { username: account.username } : reply
  })

  app.post('/api/auth/logout', async (request, reply) => {
    const token = bearerToken(request)
    if (token) accounts.deleteSession(token)
    return reply.code(204).send()
  })
}
