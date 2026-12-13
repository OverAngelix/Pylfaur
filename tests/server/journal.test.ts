import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { CastlePlan, RaidInput } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, castleWithObstacles, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient } from './client-play.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const CAROL = 'carol'

let app: ReturnType<typeof buildApp>
let clock = Date.UTC(2026, 5, 1, 12, 0, 0)
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const win = (): RaidInput => ({ mx: 127, my: 127, attack: false })
const idle = (): RaidInput => ({ mx: 0, my: 0, attack: false })

beforeEach(async () => {
  clock = Date.UTC(2026, 5, 1, 12, 0, 0)
  app = buildApp({ db: openDatabase(':memory:'), now: () => new Date(clock) })
  for (const name of [ALICE, BOB, CAROL]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const call = (who: string | null, method: 'GET' | 'POST', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: who ? bearer(tokens[who] as string) : {}, payload: payload as object })

async function publish(who: string): Promise<string> {
  const res = await call(who, 'POST', '/api/castles', { plan: castleWithObstacles(), proof: diagonalProof() })
  expect(res.statusCode).toBe(201)
  return json(res).id
}

async function raid(who: string, castleId: string, input: (t: number) => RaidInput) {
  const started = json(await call(who, 'POST', '/api/raids/start', { castleId }))
  const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, input)
  const done = await call(who, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay })
  expect(done.statusCode).toBe(200)
  return started.raidId as string
}

const received = async (who: string) => json(await call(who, 'GET', '/api/raids/received')).raids as Record<string, any>[]
const sent = async (who: string) => json(await call(who, 'GET', '/api/raids/sent')).raids as Record<string, any>[]

describe('journal des raids', () => {
  test('exige un compte (401)', async () => {
    expect((await call(null, 'GET', '/api/raids/received')).statusCode).toBe(401)
    expect((await call(null, 'GET', '/api/raids/sent')).statusCode).toBe(401)
  })

  test('vide au départ', async () => {
    expect(await received(ALICE)).toEqual([])
    expect(await sent(ALICE)).toEqual([])
  })

  test('un pillage réussi : le défenseur voit qui, combien d’or perdu et les trophées perdus ; l’attaquant son butin', async () => {
    const alice = await publish(ALICE)
    const id = await raid(BOB, alice, win)
    expect(await received(ALICE)).toEqual([{ id, attacker: BOB, outcome: 'won', loot: 200, trophies: -15, at: new Date(clock).toISOString(), unread: true, replayable: true }])
    expect(await sent(BOB)).toEqual([{ id, target: ALICE, status: 'finished', outcome: 'won', loot: 200, trophies: 25, at: new Date(clock).toISOString(), replayable: true }])
  })

  test('une attaque repoussée : le défenseur gagne des trophées, l’attaquant en perd', async () => {
    const alice = await publish(ALICE)
    await raid(BOB, alice, idle)
    expect(await received(ALICE)).toMatchObject([{ attacker: BOB, outcome: 'timeout', loot: 0, trophies: 10 }])
    expect(await sent(BOB)).toMatchObject([{ target: ALICE, status: 'finished', outcome: 'timeout', loot: 0, trophies: -10 }])
  })

  test('chacun ne voit que son journal : ni les raids des autres, ni leur plan, ni leurs identifiants', async () => {
    const alice = await publish(ALICE)
    await raid(BOB, alice, win)
    expect(await received(BOB)).toEqual([])
    expect(await sent(ALICE)).toEqual([])
    expect(await received(CAROL)).toEqual([])
    expect(await sent(CAROL)).toEqual([])
    const text = JSON.stringify([await received(ALICE), await sent(BOB)])
    for (const secret of ['plan', '"replay"', 'inputs', 'seed', 'rows', tokens[BOB] as string]) expect(text).not.toContain(secret)
  })

  test('les raids les plus récents d’abord, limités à 20', async () => {
    const alice = await publish(ALICE)
    const ids: string[] = []
    for (let i = 0; i < 25; i++) {
      ids.push(await raid(BOB, alice, idle)) // un raid raté ne pose pas de bouclier
      clock += 25 * HOUR // la fenêtre des quotas se vide
    }
    const list = await received(ALICE)
    expect(list).toHaveLength(20)
    expect(list.map((r) => r.id)).toEqual(ids.slice(5).reverse())
    expect((await sent(BOB)).map((r) => r.id)).toEqual(ids.slice(5).reverse())
  })

  test('un raid abandonné figure dans les raids envoyés, jamais chez le défenseur', async () => {
    const alice = await publish(ALICE)
    const carol = await publish(CAROL)
    const first = json(await call(BOB, 'POST', '/api/raids/start', { castleId: alice })).raidId
    clock += MINUTE
    await call(BOB, 'POST', '/api/raids/start', { castleId: carol }) // abandonne le premier
    const list = await sent(BOB)
    expect(list).toEqual([{ id: first, target: ALICE, status: 'abandoned', outcome: null, loot: 0, trophies: -10, at: new Date(clock).toISOString(), replayable: false }])
    expect(await received(ALICE)).toEqual([])
  })

  test('un raid expiré apparaît dès la consultation du journal, sans autre action', async () => {
    const alice = await publish(ALICE)
    const id = json(await call(BOB, 'POST', '/api/raids/start', { castleId: alice })).raidId
    expect(await sent(BOB)).toEqual([]) // encore ouvert
    clock += 6 * MINUTE
    expect(await sent(BOB)).toMatchObject([{ id, status: 'expired', trophies: -10 }])
  })
})

describe('scénario : deux joueurs s’attaquent mutuellement', () => {
  test('chacun publie, pille l’autre, et le journal, les trophées, l’or et les boucliers racontent la même histoire', async () => {
    const alice = await publish(ALICE)
    const bob = await publish(BOB)

    // Bob pille Alice, puis Alice pille Bob : deux châteaux frais, aucun bouclier au départ.
    const bobRaid = await raid(BOB, alice, win)
    clock += 2 * MINUTE
    const aliceRaid = await raid(ALICE, bob, win)

    const profile = async (who: string) => json(await call(who, 'GET', '/api/profile'))
    const a = await profile(ALICE)
    const b = await profile(BOB)
    // Chacun : +25 (a gagné) −15 (a été pillé) sur 100 trophées, +200 or de butin.
    expect(a).toMatchObject({ gold: 200, trophies: 110, castle: { treasure: expect.any(Number) } })
    expect(b).toMatchObject({ gold: 200, trophies: 110 })
    // Trésors réduits de 20 % chacun (le petit revenu passif des 2 min comprises) et boucliers posés.
    for (const p of [a, b]) {
      expect(p.castle.treasure).toBeGreaterThanOrEqual(800)
      expect(p.castle.treasure).toBeLessThan(810)
      expect(Date.parse(p.castle.shieldUntil)).toBeGreaterThan(clock)
    }

    // Le journal de chacun : un raid subi, un raid envoyé.
    expect((await received(ALICE)).map((r) => r.id)).toEqual([bobRaid])
    expect((await sent(ALICE)).map((r) => r.id)).toEqual([aliceRaid])
    expect((await received(BOB)).map((r) => r.id)).toEqual([aliceRaid])
    expect((await sent(BOB)).map((r) => r.id)).toEqual([bobRaid])

    // Ils sont protégés : ni l'un ni l'autre ne peut être repillé tout de suite, et la liste le montre.
    const list = async (who: string) => json(await call(who, 'GET', '/api/castles')).castles as Record<string, any>[]
    expect(await list(ALICE)).toMatchObject([{ owner: { username: BOB }, available: false, reason: 'shielded' }])
    expect(await list(BOB)).toMatchObject([{ owner: { username: ALICE }, available: false, reason: 'shielded' }])
    expect((await call(ALICE, 'POST', '/api/raids/start', { castleId: bob })).statusCode).toBe(409)

    // Le bouclier de 10 min levé, la boucle recommence sans intervention.
    clock += 11 * MINUTE
    expect(await list(ALICE)).toMatchObject([{ available: true }])
    expect(await list(BOB)).toMatchObject([{ available: true }])
  })
})
