import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { DEFAULT_BUILD, HERO_IDS, HEROES, runRaid } from '@pylfaur/sim'
import type { CastlePlan, HeroBuild, RaidInput } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { HeroStore } from '../../server/src/hero-store.ts'
import { ALICE, BOB, bearer, castleWithObstacles, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient } from './client-play.ts'

let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
let store: HeroStore
const clock = Date.UTC(2026, 5, 1, 12, 0, 0)
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const go = (): RaidInput => ({ mx: 127, my: 127, attack: false })
const build = (talents: string[], slots: [number, number, number] = [0, 0, 0]): HeroBuild => ({ slots, talents })
const idOf = (name: string) => (db.prepare('SELECT id FROM accounts WHERE username = ?').get(name) as { id: string }).id

beforeEach(async () => {
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
  store = new HeroStore(db)
  for (const name of [ALICE, BOB]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const call = (who: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: bearer(tokens[who] as string), payload: payload as object })

async function publishAlice(): Promise<string> {
  const res = await call(ALICE, 'POST', '/api/castles', { plan: castleWithObstacles(), proof: diagonalProof() })
  expect(res.statusCode).toBe(201)
  return json(res).id
}

describe('HeroStore : builds', () => {
  test('sans ligne : le build de base, pour chaque héros', () => {
    for (const hero of HERO_IDS) expect(store.get(idOf(BOB), hero)).toEqual(DEFAULT_BUILD)
  })

  test('un build permis est enregistré en forme canonique et relu', () => {
    expect(store.set(idOf(BOB), 'mage', build(['g0L0']))).toEqual({ ok: true })
    expect(store.get(idOf(BOB), 'mage')).toEqual(build(['g0L0']))
    expect(store.set(idOf(BOB), 'mage', build([]))).toEqual({ ok: true })
    expect(store.get(idOf(BOB), 'mage')).toEqual(DEFAULT_BUILD)
    expect(db.prepare('SELECT COUNT(*) AS n FROM hero_builds').get()).toEqual({ n: 1 })
  })

  test('chaque héros et chaque compte ont leur build', () => {
    store.set(idOf(BOB), 'archer', build(['g0L0']))
    expect(store.get(idOf(BOB), 'sword')).toEqual(DEFAULT_BUILD)
    expect(store.get(idOf(ALICE), 'archer')).toEqual(DEFAULT_BUILD)
  })

  test('au niveau 1 : 4 points seulement, un notable de plus est refusé et rien n’est écrit', () => {
    const refused = store.set(idOf(BOB), 'sword', build(['g0R0', 'g0R1', 'g0R2']))
    expect(refused).toMatchObject({ ok: false })
    expect((refused as { error: string }).error).toContain('7 points dépensés pour 4')
    expect(store.get(idOf(BOB), 'sword')).toEqual(DEFAULT_BUILD)
    expect(db.prepare('SELECT COUNT(*) AS n FROM hero_builds').get()).toEqual({ n: 0 })
  })

  test('un talent inconnu ou sans son prérequis est refusé', () => {
    expect(store.set(idOf(BOB), 'sword', build(['nope'])).ok).toBe(false)
    expect(store.set(idOf(BOB), 'sword', build(['g0R1'])).ok).toBe(false)
  })

  test('une ligne devenue invalide (arbre retouché, JSON abîmé, trop de points) redonne le build de base : un raid n’est jamais bloqué', () => {
    const id = idOf(BOB)
    const write = (slots: string, talents: string) =>
      db.prepare('INSERT OR REPLACE INTO hero_builds (account_id, hero, slots, talents) VALUES (?, ?, ?, ?)').run(id, 'sword', slots, talents)
    write('[0,0,0]', '["g0R0","g0R1","g0R2"]')
    expect(store.get(id, 'sword')).toEqual(DEFAULT_BUILD)
    write('[0,0,0]', '["disparu"]')
    expect(store.get(id, 'sword')).toEqual(DEFAULT_BUILD)
    write('pas du json', '[]')
    expect(store.get(id, 'sword')).toEqual(DEFAULT_BUILD)
    write('[0,0,0]', '{"a":1}')
    expect(store.get(id, 'sword')).toEqual(DEFAULT_BUILD)
  })
})

describe('le build pilote le raid', () => {
  test('par défaut, le serveur annonce le build de base et ne le range pas sur le raid', async () => {
    const castle = await publishAlice()
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    expect(started.build).toEqual(DEFAULT_BUILD)
    expect(db.prepare('SELECT build FROM raids WHERE id = ?').get(started.raidId)).toEqual({ build: null })
  })

  test('un build enregistré est fixé au lancement du raid, annoncé au client et rangé sur le raid', async () => {
    const castle = await publishAlice()
    store.set(idOf(BOB), 'sword', build(['g0R0']))
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    expect(started.build).toEqual(build(['g0R0']))
    expect(JSON.parse((db.prepare('SELECT build FROM raids WHERE id = ?').get(started.raidId) as { build: string }).build)).toEqual(build(['g0R0']))
  })

  test('le serveur rejoue avec le build : les points de vie en plus se retrouvent dans le résultat', async () => {
    const castle = await publishAlice()
    store.set(idOf(BOB), 'sword', build(['g0R0']))
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    const room = roomOf(started.plan as CastlePlan)
    const played = playLikeClient(room, started.seed, go, 'sword', started.build)
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay, claimed: played.claimed })
    expect(done.statusCode).toBe(200)
    expect(json(done)).toMatchObject({ match: true })
    expect(json(done).result).toEqual(runRaid(room, played.replay))
    const base = playLikeClient(room, started.seed, go, 'sword')
    expect(played.claimed.hash).not.toBe(base.claimed.hash)
    expect(HEROES.sword.maxHp).toBe(120)
  })

  test('changer de build en plein raid ne change pas le raid commencé', async () => {
    const castle = await publishAlice()
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    store.set(idOf(BOB), 'sword', build(['g0R0']))
    expect(started.build).toEqual(DEFAULT_BUILD)
    const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, go, 'sword')
    expect((await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay })).statusCode).toBe(200)
  })

  test('jouer avec un autre build que celui du raid est refusé, dans les deux sens', async () => {
    const castle = await publishAlice()
    const room = (plan: unknown) => roomOf(plan as CastlePlan)

    const plain = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    const boosted = playLikeClient(room(plain.plan), plain.seed, go, 'sword', build(['g0R0']))
    const tooMuch = await call(BOB, 'POST', `/api/raids/${plain.raidId}/finish`, { replay: boosted.replay })
    expect(tooMuch.statusCode).toBe(400)
    expect(json(tooMuch).reason).toBe('build-mismatch')

    store.set(idOf(BOB), 'sword', build(['g0R0']))
    const withBuild = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    const forgot = playLikeClient(room(withBuild.plan), withBuild.seed, go, 'sword')
    const tooLittle = await call(BOB, 'POST', `/api/raids/${withBuild.raidId}/finish`, { replay: forgot.replay })
    expect(tooLittle.statusCode).toBe(400)
    expect(json(tooLittle).reason).toBe('build-mismatch')
    const right = playLikeClient(room(withBuild.plan), withBuild.seed, go, 'sword', build(['g0R0']))
    expect((await call(BOB, 'POST', `/api/raids/${withBuild.raidId}/finish`, { replay: right.replay })).statusCode).toBe(200)
  })

  test('un replay dont le build est invalide est refusé (400), sans toucher au raid', async () => {
    const castle = await publishAlice()
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, go, 'sword')
    for (const bad of [{ slots: [0, 0, 0], talents: ['inconnu'] }, { slots: [5, 0, 0], talents: [] }, 'build', null]) {
      const res = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: { ...played.replay, build: bad } })
      expect(res.statusCode, JSON.stringify(bad)).toBe(400)
    }
    expect((await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay })).statusCode).toBe(200)
  })

  test('un ancien client qui joue en version 2 sur un raid de base passe toujours', async () => {
    const castle = await publishAlice()
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, go, 'sword')
    const res = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: { ...played.replay, version: 2 } })
    expect(res.statusCode).toBe(200)
  })

  test('le replay du journal annonce le build joué', async () => {
    const castle = await publishAlice()
    store.set(idOf(BOB), 'sword', build(['g0R0']))
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, go, 'sword', started.build)
    await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay })
    const replay = json(await call(BOB, 'GET', `/api/raids/${started.raidId}/replay`))
    expect(replay.replay.build).toEqual(build(['g0R0']))
    expect(replay.result).toEqual(runRaid(roomOf(started.plan as CastlePlan), played.replay))
  })
})
