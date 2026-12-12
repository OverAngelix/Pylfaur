import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createRng, demoRoom, nextU32 } from '@burgle-burg/sim'
import { RaidSession } from '../../client/src/game/session.ts'
import { buildApp } from '../../server/src/app.ts'
import { randomPlayer } from './client-play.ts'

const app = buildApp()
beforeAll(() => app.ready())
afterAll(() => app.close())

describe('le vrai code du client face à la vraie route du serveur', () => {
  test('100 raids joués par RaidSession sont confirmés par le serveur', async () => {
    const seeds = createRng(77)
    for (let i = 0; i < 100; i++) {
      const seed = nextU32(seeds)
      const session = new RaidSession(demoRoom(), seed)
      const player = randomPlayer(seed)
      while (!session.finished) session.tick(player(session.state.tick))

      const res = await app.inject({
        method: 'POST',
        url: '/api/raids/verify',
        payload: { replay: session.replay(), claimed: session.claimedResult() } as object,
      })
      expect(res.statusCode, `raid ${i}`).toBe(200)
      expect(res.json().match, `raid ${i}`).toBe(true)
    }
  })
})
