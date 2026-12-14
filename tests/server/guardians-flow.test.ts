import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { FREE_CASTLE_VERSION, GUARDIANS, GUARDIAN_KINDS, HERO_IDS, castleCost, emptyCastle, playBot, runRaid, validateCastle } from '@pylfaur/sim'
import type { CastlePlan, HeroId } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, diagonalProof, maxOutLevels, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient } from './client-play.ts'

let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>

beforeEach(async () => {
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(Date.UTC(2026, 5, 1, 12)) })
  for (const name of [ALICE, BOB]) tokens[name] = await registerAccount(app, name)
  maxOutLevels(db)
})
afterEach(() => app.close())

const call = (who: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: bearer(tokens[who] as string), payload: payload as object })

const withGuardian = (char: string, x = 8, y = 4): CastlePlan => ({
  version: FREE_CASTLE_VERSION,
  rows: emptyCastle().rows.map((r, yy) => (yy === y ? r.slice(0, x) + char + r.slice(x + 1) : r)),
})

// Soldat + archer + mage blanc + deux barricades (10 + 12 + 10 + 6 = 38 points) : tout le budget.
const garrison = (): CastlePlan => ({
  version: FREE_CASTLE_VERSION,
  rows: [
    '###############',
    '#S............#',
    '#.............#',
    '#.....1...B...#',
    '#.............#',
    '#.....2....3..#',
    '#.........B...#',
    '#............T#',
    '###############',
  ],
})

describe('publier un château gardé', () => {
  test.each(GUARDIAN_KINDS)('%s : publié en version 3 avec le bon coût et la preuve du robot', async (kind) => {
    const plan = withGuardian(GUARDIANS[kind].char)
    const validation = validateCastle(plan)
    if (!validation.ok) throw new Error('plan de test invalide')
    const proof = playBot(validation.room, 1).replay
    const res = await call(ALICE, 'POST', '/api/castles', { plan, proof })
    expect(res.statusCode).toBe(201)
    expect(json(res).cost).toBe(GUARDIANS[kind].cost)
    const stored = json(await call(ALICE, 'GET', '/api/castles/mine'))
    expect(stored.plan.version).toBe(3)
    expect(stored.plan.rows).toEqual(plan.rows)
  })

  test('un gardien trop près du départ, ou un budget dépassé, sont refusés avec leur motif', async () => {
    const near = await call(ALICE, 'POST', '/api/castles', { plan: withGuardian('1', 2, 2), proof: diagonalProof() })
    expect(near.statusCode).toBe(400)
    expect(json(near).errors.map((e: { code: string }) => e.code)).toEqual(['guardian-near-start'])
    const rows = emptyCastle().rows.map((r, y) => (y >= 2 && y <= 6 ? '#' + '5'.repeat(13) + '#' : r))
    const budget = await call(ALICE, 'POST', '/api/castles', { plan: { version: 3, rows }, proof: diagonalProof() })
    expect(json(budget).errors.map((e: { code: string }) => e.code)).toContain('budget')
  })

  test('une preuve qui ne gagne pas le château gardé est refusée', async () => {
    expect(castleCost(garrison().rows)).toBe(38)
    const res = await call(ALICE, 'POST', '/api/castles', { plan: garrison(), proof: { version: 2, hero: 'sword', seed: 1, inputs: [] } })
    expect(res.statusCode).toBe(400)
  })
})

describe('raids sur un château gardé', () => {
  test.each(HERO_IDS)('avec %s : le serveur rejoue exactement le raid et le règle', async (hero: HeroId) => {
    const plan = garrison()
    const validation = validateCastle(plan)
    if (!validation.ok) throw new Error(`plan invalide : ${validation.errors[0]?.message}`)
    expect((await call(ALICE, 'POST', '/api/castles', { plan, proof: playBot(validation.room, 1).replay })).statusCode).toBe(201)

    await call(BOB, 'PUT', '/api/profile/hero', { hero })
    const castleId = json(await call(BOB, 'GET', '/api/castles')).castles[0].id
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId }))
    const bot = playBot(roomOf(started.plan), started.seed, hero)
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: bot.replay, claimed: bot.result })
    expect(done.statusCode).toBe(200)
    expect(json(done).match).toBe(true)
    expect(json(done).result).toEqual(bot.result)
    expect(json(done).result).toEqual(runRaid(roomOf(started.plan), bot.replay))
  })

  test('un client dont les gardiens ne se comportent pas comme ceux du serveur est démasqué', async () => {
    const plan = garrison()
    const validation = validateCastle(plan)
    if (!validation.ok) throw new Error('plan invalide')
    await call(ALICE, 'POST', '/api/castles', { plan, proof: playBot(validation.room, 1).replay })
    const castleId = json(await call(BOB, 'GET', '/api/castles')).castles[0].id
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId }))
    const played = playLikeClient(roomOf(started.plan), started.seed, () => ({ mx: 127, my: 127, attack: true }), 'sword')
    const forged = { ...played.claimed, hp: played.claimed.hp + 50 }
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay, claimed: forged })
    expect(json(done).match).toBe(false)
    expect(json(done).result).toEqual(played.claimed)
  })
})
