import type { DatabaseSync } from 'node:sqlite'
import Fastify from 'fastify'
import { TICK_RATE } from '@pylfaur/sim'
import { AccountStore } from './accounts.ts'
import { registerAuthRoutes } from './auth.ts'
import { CastleStore } from './castle-store.ts'
import { registerCastleRoutes } from './castles.ts'
import { adminPolicy, adminProfile, registerFeedbackRoutes } from './feedback.ts'
import { FeedbackStore } from './feedback-store.ts'
import { openDatabase } from './db.ts'
import { RaidStore } from './raid-store.ts'
import { registerRaidRoutes } from './raids.ts'

export interface AppOptions {
  // Sans base fournie, une base en mémoire est créée (tests). L'application la ferme à son arrêt.
  db?: DatabaseSync
  now?: () => Date
  // Pseudos des administrateurs (variable `ADMIN_USERNAMES` en production). Personne par défaut.
  adminUsernames?: readonly string[]
}

export function buildApp(options: AppOptions = {}) {
  const db = options.db ?? openDatabase(':memory:')
  const store = new CastleStore(db, options.now)
  const accounts = new AccountStore(db, options.now)
  const raids = new RaidStore(db, store, options.now)
  const feedback = new FeedbackStore(db, options.now)
  const admins = adminPolicy(options.adminUsernames ?? [])
  const app = Fastify()

  app.addHook('onClose', async () => {
    db.close()
  })

  app.get('/api/health', async () => ({ ok: true, tickRate: TICK_RATE }))

  registerAuthRoutes(app, accounts)
  registerRaidRoutes(app, raids, accounts)
  registerCastleRoutes(app, store, accounts, raids, (account) => adminProfile(account, admins, feedback))
  registerFeedbackRoutes(app, accounts, feedback, admins)

  return app
}
