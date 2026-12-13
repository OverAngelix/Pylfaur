import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { HERO_IDS, REPLAY_RETENTION_DAYS, runRaid } from '@pylfaur/sim'
import type { CastlePlan, HeroId, RaidInput, RaidResult, Replay } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, castleBlockingTheDiagonal, castleWithObstacles, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient, randomPlayer } from './client-play.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const CAROL = 'carol'

let db: DatabaseSync
let app: ReturnType<typeof buildApp>
let clock = Date.UTC(2026, 5, 1, 12, 0, 0)
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const win = (): RaidInput => ({ mx: 127, my: 127, attack: false })
const idle = (): RaidInput => ({ mx: 0, my: 0, attack: false })

beforeEach(async () => {
  clock = Date.UTC(2026, 5, 1, 12, 0, 0)
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
  for (const name of [ALICE, BOB, CAROL]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const call = (who: string | null, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: who ? bearer(tokens[who] as string) : {}, payload: payload as object })

async function publish(who: string, plan: CastlePlan = castleWithObstacles()): Promise<string> {
  const res = await call(who, 'POST', '/api/castles', { plan, proof: diagonalProof() })
  expect(res.statusCode).toBeLessThan(300)
  return json(res).id
}

async function raid(who: string, castleId: string, input: (t: number) => RaidInput, hero?: HeroId) {
  if (hero) await call(who, 'PUT', '/api/profile/hero', { hero })
  const started = json(await call(who, 'POST', '/api/raids/start', { castleId }))
  const played = playLikeClient(roomOf(started.plan as CastlePlan), started.seed, input, started.hero)
  const done = await call(who, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay })
  expect(done.statusCode).toBe(200)
  return { id: started.raidId as string, plan: started.plan as CastlePlan, played }
}

const watch = (who: string | null, id: string) => call(who, 'GET', `/api/raids/${id}/replay`)
const newRaids = async (who: string) => json(await call(who, 'GET', '/api/profile')).newRaids as number
const received = async (who: string) => json(await call(who, 'GET', '/api/raids/received')).raids as Record<string, any>[]
const sent = async (who: string) => json(await call(who, 'GET', '/api/raids/sent')).raids as Record<string, any>[]

describe('GET /api/raids/:id/replay', () => {
  test('l’attaquant et le défenseur reçoivent de quoi rejouer le même raid', async () => {
    const castle = await publish(ALICE)
    const { id, plan, played } = await raid(BOB, castle, win)
    for (const [who, role] of [[BOB, 'attacker'], [ALICE, 'defender']] as const) {
      const res = await watch(who, id)
      expect(res.statusCode).toBe(200)
      const body = json(res)
      expect(body).toMatchObject({ raidId: id, role, attacker: BOB, target: ALICE, plan, result: played.claimed, at: new Date(clock).toISOString() })
      expect(runRaid(roomOf(body.plan as CastlePlan), body.replay as Replay)).toEqual(played.claimed as RaidResult)
    }
  })

  test('raids au hasard avec chaque héros : le replay servi redonne le résultat réglé', async () => {
    const castle = await publish(ALICE)
    let seed = 1
    for (const hero of HERO_IDS) {
      const { id, played } = await raid(BOB, castle, randomPlayer(seed++), hero)
      const body = json(await watch(ALICE, id))
      expect(body.replay.hero).toBe(hero)
      expect(runRaid(roomOf(body.plan as CastlePlan), body.replay as Replay)).toEqual(played.claimed)
      clock += 25 * HOUR
    }
  })

  test('le plan est celui du raid, même si le château a changé depuis', async () => {
    const castle = await publish(ALICE)
    const { id, plan } = await raid(BOB, castle, idle)
    db.prepare('UPDATE castles SET plan = ? WHERE id = ?').run(JSON.stringify(castleBlockingTheDiagonal()), castle)
    expect(json(await watch(ALICE, id)).plan).toEqual(plan)
  })

  test('sans compte (401), un autre joueur ou un raid inconnu (404)', async () => {
    const castle = await publish(ALICE)
    const { id } = await raid(BOB, castle, win)
    expect((await watch(null, id)).statusCode).toBe(401)
    expect((await watch(CAROL, id)).statusCode).toBe(404)
    expect((await watch(BOB, 'inconnu')).statusCode).toBe(404)
  })

  test('un raid encore ouvert ou abandonné n’a pas de replay (404)', async () => {
    const castle = await publish(ALICE)
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))
    expect((await watch(BOB, started.raidId)).statusCode).toBe(404)
    clock += 6 * MINUTE
    await sent(BOB)
    expect((await watch(BOB, started.raidId)).statusCode).toBe(404)
  })

  test('règles changées depuis : le résultat enregistré n’est plus retrouvé (409)', async () => {
    const castle = await publish(ALICE)
    const { id } = await raid(BOB, castle, win)
    db.prepare('UPDATE raids SET hash = hash + 1 WHERE id = ?').run(id)
    const res = await watch(BOB, id)
    expect(res.statusCode).toBe(409)
    expect(json(res).reason).toBe('outdated-rules')
  })

  test('une version de replay qui n’est plus lue est aussi « ancienne » (409)', async () => {
    const castle = await publish(ALICE)
    const { id } = await raid(BOB, castle, win)
    db.prepare("UPDATE raids SET replay = json_set(replay, '$.version', 99) WHERE id = ?").run(id)
    expect((await watch(BOB, id)).statusCode).toBe(409)
  })
})

describe('conservation des replays', () => {
  test(`gardé ${REPLAY_RETENTION_DAYS} jours, puis effacé : la ligne du journal reste`, async () => {
    const castle = await publish(ALICE)
    const { id } = await raid(BOB, castle, win)
    clock += REPLAY_RETENTION_DAYS * DAY - 1
    expect((await watch(BOB, id)).statusCode).toBe(200)

    clock += 1
    const res = await watch(BOB, id)
    expect(res.statusCode).toBe(410)
    expect(json(res).reason).toBe('replay-deleted')
    expect(db.prepare('SELECT replay FROM raids WHERE id = ?').get(id)).toEqual({ replay: null })
    expect(await received(ALICE)).toMatchObject([{ id, loot: 200, replayable: false }])
    expect(await sent(BOB)).toMatchObject([{ id, loot: 200, replayable: false }])
  })

  test('les vieux replays sont effacés même si personne ne les demande', async () => {
    const castle = await publish(ALICE)
    const { id } = await raid(BOB, castle, idle)
    clock += REPLAY_RETENTION_DAYS * DAY
    await raid(CAROL, castle, idle)
    expect(db.prepare('SELECT replay FROM raids WHERE id = ?').get(id)).toEqual({ replay: null })
  })
})

describe('nouveaux raids subis (pastille)', () => {
  test('comptés jusqu’à la consultation du journal', async () => {
    const castle = await publish(ALICE)
    expect(await newRaids(ALICE)).toBe(0)
    await raid(BOB, castle, idle)
    await raid(CAROL, castle, idle)
    expect(await newRaids(ALICE)).toBe(2)
    expect(await newRaids(BOB)).toBe(0)

    expect((await received(ALICE)).map((r) => r.unread)).toEqual([true, true])
    expect(await newRaids(ALICE)).toBe(0)
    expect((await received(ALICE)).map((r) => r.unread)).toEqual([false, false])

    await raid(BOB, castle, idle)
    expect(await newRaids(ALICE)).toBe(1)
  })

  test('consulter ses raids lancés, ou un raid abandonné chez soi, ne change pas le compte', async () => {
    const castle = await publish(ALICE)
    await raid(BOB, castle, idle)
    await sent(ALICE)
    await received(BOB)
    expect(await newRaids(ALICE)).toBe(1)
    await call(CAROL, 'POST', '/api/raids/start', { castleId: castle })
    clock += 6 * MINUTE
    await sent(CAROL)
    expect(await newRaids(ALICE)).toBe(1)
  })

  test('au-delà des 20 lignes affichées, tout est marqué comme vu', async () => {
    const castle = await publish(ALICE)
    for (let i = 0; i < 22; i++) {
      await raid(BOB, castle, idle)
      clock += 25 * HOUR
    }
    expect(await newRaids(ALICE)).toBe(22)
    expect(await received(ALICE)).toHaveLength(20)
    expect(await newRaids(ALICE)).toBe(0)
  })
})
