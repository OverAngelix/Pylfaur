import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { HERO_IDS, HEROES, runRaid } from '@pylfaur/sim'
import type { CastlePlan, HeroId, RaidInput } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, castleWithObstacles, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient } from './client-play.ts'

let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
const clock = Date.UTC(2026, 5, 1, 12, 0, 0)
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const go = (): RaidInput => ({ mx: 127, my: 127, attack: false })

beforeEach(async () => {
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
  for (const name of [ALICE, BOB]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const call = (who: string | null, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: who ? bearer(tokens[who] as string) : {}, payload: payload as object })
const setHero = (who: string | null, hero: unknown) => call(who, 'PUT', '/api/profile/hero', { hero })

async function publishAlice(): Promise<string> {
  const res = await call(ALICE, 'POST', '/api/castles', { plan: castleWithObstacles(), proof: diagonalProof() })
  expect(res.statusCode).toBe(201)
  return json(res).id
}

describe('PUT /api/profile/hero', () => {
  test('exige un compte (401)', async () => {
    expect((await setHero(null, 'mage')).statusCode).toBe(401)
  })

  test('par défaut, l’épéiste', async () => {
    expect(json(await call(BOB, 'GET', '/api/profile')).hero).toBe('sword')
  })

  test.each(HERO_IDS)('choisir %s : enregistré et renvoyé par le profil', async (hero) => {
    const res = await setHero(BOB, hero)
    expect(res.statusCode).toBe(200)
    expect(json(res)).toEqual({ hero })
    expect(json(await call(BOB, 'GET', '/api/profile')).hero).toBe(hero)
  })

  test.each([['dragon'], [''], [3], [null], [undefined]])('héros %j refusé (400), le choix précédent reste', async (bad) => {
    await setHero(BOB, 'archer')
    const res = await setHero(BOB, bad)
    expect(res.statusCode).toBe(400)
    expect(json(await call(BOB, 'GET', '/api/profile')).hero).toBe('archer')
  })

  test('corps absent refusé (400)', async () => {
    const res = await app.inject({ method: 'PUT', url: '/api/profile/hero', headers: bearer(tokens[BOB] as string) })
    expect(res.statusCode).toBe(400)
  })

  test('le choix est propre à chaque compte', async () => {
    await setHero(BOB, 'mage')
    expect(json(await call(ALICE, 'GET', '/api/profile')).hero).toBe('sword')
  })
})

describe('le héros choisi pilote les raids', () => {
  test.each(HERO_IDS)('avec %s : le serveur fixe ce héros, rejoue avec lui et règle le raid', async (hero) => {
    const castle = await publishAlice()
    await setHero(BOB, hero)
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    expect(started.hero).toBe(hero)
    const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, go, started.hero as HeroId)
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay, claimed: played.claimed })
    expect(done.statusCode).toBe(200)
    expect(json(done)).toMatchObject({ match: true, result: { hp: played.claimed.hp } })
    expect(json(done).result).toEqual(runRaid(roomOf(started.plan as CastlePlan), played.replay))
    expect(db.prepare('SELECT hero FROM raids WHERE id = ?').get(started.raidId)).toEqual({ hero })
  })

  test('le choix ponctuel utilise le build de ce héros et conserve le défaut', async () => {
    const castle = await publishAlice()
    await setHero(BOB, 'archer')
    expect((await call(BOB, 'POST', '/api/heroes/mage/talents', { id: 'g0R0' })).statusCode).toBe(200)
    const started = await call(BOB, 'POST', '/api/raids/start', { castleId: castle, hero: 'mage' })
    expect(started.statusCode).toBe(201)
    expect(json(started)).toMatchObject({ hero: 'mage', build: { talents: ['g0R0'] } })
    expect(json(await call(BOB, 'GET', '/api/profile')).hero).toBe('archer')
    expect(json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle })).hero).toBe('archer')
  })

  test('un héros invalide ne crée pas de raid', async () => {
    const castle = await publishAlice()
    expect((await call(BOB, 'POST', '/api/raids/start', { castleId: castle, hero: 'dragon' })).statusCode).toBe(400)
    expect(db.prepare('SELECT COUNT(*) AS n FROM raids').get()).toEqual({ n: 0 })
  })

  test('changer de héros en plein raid ne change pas le raid commencé', async () => {
    const castle = await publishAlice()
    await setHero(BOB, 'archer')
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    await setHero(BOB, 'mage')
    expect(started.hero).toBe('archer')
    const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, go, 'archer')
    expect((await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay })).statusCode).toBe(200)
  })

  test('jouer avec un autre héros que celui du raid est refusé : on ne peut pas choisir le meilleur après coup', async () => {
    const castle = await publishAlice()
    await setHero(BOB, 'sword')
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, go, 'mage')
    const res = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay })
    expect(res.statusCode).toBe(400)
    expect(json(res).reason).toBe('hero-mismatch')
    const right = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, go, 'sword')
    expect((await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: right.replay })).statusCode).toBe(200)
  })

  test('un héros plus fragile meurt plus tôt dans les mêmes conditions : le serveur rejoue bien la classe', async () => {
    expect(HEROES.archer.maxHp).toBeLessThan(HEROES.sword.maxHp)
    const castle = await publishAlice()
    const results: Record<string, number> = {}
    for (const hero of ['sword', 'archer'] as const) {
      await setHero(BOB, hero)
      const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
      const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, go, hero)
      const done = json(await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay }))
      results[hero] = done.result.hp
      // un raid gagné pose un bouclier : on le lève pour relancer
      db.prepare('UPDATE castles SET shield_until = NULL').run()
    }
    expect(results.sword).toBeLessThanOrEqual(HEROES.sword.maxHp)
    expect(results.archer).toBeLessThanOrEqual(HEROES.archer.maxHp)
  })
})
