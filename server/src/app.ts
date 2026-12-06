import Fastify from 'fastify'
import { TICK_RATE } from '@castle-raid/sim'

export function buildApp() {
  const app = Fastify()

  app.get('/api/health', async () => ({ ok: true, tickRate: TICK_RATE }))

  return app
}
