import { expect, test } from 'vitest'
import { ACHIEVEMENTS } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, registerAccount } from './castle-helpers.ts'

test('un palier acquis se récupère une seule fois, uniquement par le compte qui le remplit', async () => {
  const db = openDatabase(':memory:')
  const app = buildApp({ db })
  try {
    const alice = await registerAccount(app, ALICE)
    const bob = await registerAccount(app, BOB)
    db.prepare('UPDATE accounts SET level=4 WHERE username=?').run(ALICE)
    const profile = async (token: string) => (await app.inject({ url: '/api/profile', headers: bearer(token) })).json()
    const claim = (token: string) => app.inject({ method: 'POST', url: '/api/achievements/castle-4/claim', headers: bearer(token) })
    const before = await profile(alice)
    expect(Object.keys(before.achievements)).toHaveLength(ACHIEVEMENTS.length)
    expect(before.achievements['castle-7']).toEqual({ value: 4, claimed: false })
    expect((await claim(bob)).statusCode).toBe(409)
    const results = await Promise.all([claim(alice), claim(alice)])
    expect(results.map(r => r.statusCode)).toEqual([200, 200])
    const after = await profile(alice)
    expect(after.gold).toBe(before.gold + 100)
    expect(after.achievements['castle-4']).toEqual({ value: 4, claimed: true })
    expect(after.achievements['castle-2'].claimed).toBe(false)
  } finally { await app.close() }
})
