import Fastify from 'fastify'
import { TICK_RATE } from '@castle-raid/sim'
import { registerRaidRoutes } from './raids.ts'

export function buildApp() {
  const app = Fastify()

  app.get('/api/health', async () => ({ ok: true, tickRate: TICK_RATE }))

  registerRaidRoutes(app)

  return app
}
