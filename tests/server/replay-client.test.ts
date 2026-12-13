import { afterAll, beforeAll, expect, test } from 'vitest'
import { PLAYABLE_LIMITS, validateCastle } from '@pylfaur/sim'
import { ReplayPlayback } from '../../client/src/game/replay-playback.ts'
import { RaidSession } from '../../client/src/game/session.ts'
import { fetchReplay } from '../../client/src/replay-api.ts'
import { buildApp } from '../../server/src/app.ts'
import { ALICE, BOB, bearer, castleWithObstacles, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'
import { randomPlayer } from './client-play.ts'

const app = buildApp()
beforeAll(() => app.ready())
afterAll(() => app.close())

// Le `fetch` du client branché directement sur l'application.
const fetchImpl = (async (url: string, init?: RequestInit) => {
  const res = await app.inject({ method: 'GET', url, headers: init?.headers as Record<string, string> })
  return new Response(res.body, { status: res.statusCode })
}) as unknown as typeof fetch

test('un raid joué par le client se regarde ensuite à l’identique chez le défenseur', async () => {
  const alice = await registerAccount(app, ALICE)
  const bob = await registerAccount(app, BOB)
  const published = await app.inject({ method: 'POST', url: '/api/castles', headers: bearer(alice), payload: { plan: castleWithObstacles(), proof: diagonalProof() } })
  const started = (await app.inject({ method: 'POST', url: '/api/raids/start', headers: bearer(bob), payload: { castleId: published.json().id } })).json()

  const session = new RaidSession(roomOf(started.plan), started.seed, started.hero)
  const player = randomPlayer(5)
  while (!session.finished) session.tick(player(session.state.tick))
  await app.inject({ method: 'POST', url: `/api/raids/${started.raidId}/finish`, headers: bearer(bob), payload: { replay: session.replay() } as object })

  const raid = await fetchReplay(alice, started.raidId, fetchImpl)
  const validation = validateCastle(raid.plan, PLAYABLE_LIMITS)
  if (!validation.ok) throw new Error('plan illisible')
  const playback = new ReplayPlayback(validation.room, raid.replay, raid.result.ticks)
  playback.seek(raid.result.ticks)
  expect(playback.hash).toBe(session.claimedResult()?.hash)
  expect(playback.state.status).toBe(session.state.status)
})
