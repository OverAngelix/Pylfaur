import { expect, test } from 'vitest'
import { TICK_RATE } from '@burgle-burg/sim'
import { buildApp } from '../../server/src/app.ts'

test('GET /api/health répond avec la cadence du paquet sim partagé', async () => {
  const app = buildApp()
  const res = await app.inject({ method: 'GET', url: '/api/health' })
  expect(res.statusCode).toBe(200)
  expect(res.json()).toEqual({ ok: true, tickRate: TICK_RATE })
  await app.close()
})
