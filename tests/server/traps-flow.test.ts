import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { FREE_CASTLE_VERSION, HERO_IDS, TRAPS, TRAP_KINDS, castleCost, emptyCastle, playBot, runRaid, validateCastle } from '@castle-raid/sim'
import type { CastlePlan, HeroId } from '@castle-raid/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, diagonalProof, maxOutLevels, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient } from './client-play.ts'

let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const clock = Date.UTC(2026, 5, 1, 12, 0, 0)

beforeEach(async () => {
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
  for (const name of [ALICE, BOB]) tokens[name] = await registerAccount(app, name)
  maxOutLevels(db)
})
afterEach(() => app.close())

const call = (who: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: bearer(tokens[who] as string), payload: payload as object })

// Un château par type de piège posé au milieu d'une salle libre.
const withTrap = (char: string, version = FREE_CASTLE_VERSION): CastlePlan => ({
  version,
  rows: emptyCastle().rows.map((r, y) => (y === 4 ? r.slice(0, 7) + char + r.slice(8) : r)),
})

// Un château avec cinq types à la fois : brasier 15 + lame 15 + toile 5 + herse 10 + mine 10 = 55 points (budget 60).
const mixed = (): CastlePlan => ({
  version: 2,
  rows: [
    '###############',
    '#S............#',
    '#..F.......W..#',
    '#.....G.......#',
    '#.....H....X..#',
    '#.............#',
    '#.............#',
    '#............T#',
    '###############',
  ],
})

describe('publier des châteaux avec les nouveaux pièges', () => {
  test.each(TRAP_KINDS)('%s : un château est publié avec le bon coût et la preuve du robot', async (kind) => {
    const plan = withTrap(TRAPS[kind].char)
    const validation = validateCastle(plan)
    if (!validation.ok) throw new Error('plan de test invalide')
    const proof = playBot(validation.room, 1).replay
    const res = await call(ALICE, 'POST', '/api/castles', { plan, proof })
    expect(res.statusCode).toBe(201)
    expect(json(res).cost).toBe(TRAPS[kind].cost)
    const stored = json(await call(ALICE, 'GET', '/api/castles/mine'))
    expect(stored.plan.version).toBe(FREE_CASTLE_VERSION)
    expect(stored.plan.rows).toEqual(plan.rows)
  })

  test('un plan de la version 1 reste publiable tel quel', async () => {
    const plan = withTrap('^', 1)
    const res = await call(ALICE, 'POST', '/api/castles', { plan, proof: diagonalProof() })
    expect(res.statusCode).toBe(201)
    expect(json(res).cost).toBe(10)
    expect(json(await call(ALICE, 'GET', '/api/castles/mine')).plan.version).toBe(1)
  })

  test('une version inconnue, un caractère inconnu et un budget dépassé sont refusés avec leur motif', async () => {
    const version = await call(ALICE, 'POST', '/api/castles', { plan: { ...withTrap('F'), version: 6 }, proof: diagonalProof() })
    expect(version.statusCode).toBe(400)
    expect(json(version).errors[0].code).toBe('version')
    const unknown = await call(ALICE, 'POST', '/api/castles', { plan: withTrap('Z'), proof: diagonalProof() })
    expect(json(unknown).errors.map((e: { code: string }) => e.code)).toContain('unknown-tile')
    const rows = emptyCastle().rows.map((r, y) => (y === 4 ? '#' + 'F'.repeat(13) + '#' : r))
    db.prepare('UPDATE accounts SET level = 1').run()
    const budget = await call(ALICE, 'POST', '/api/castles', { plan: { version: 2, rows }, proof: diagonalProof() })
    expect(json(budget).errors.map((e: { code: string }) => e.code)).toContain('budget')
  })

  test('la preuve est rejouée avec les nouveaux pièges : une preuve qui ne gagne pas le château est refusée', async () => {
    const plan = mixed()
    expect(castleCost(plan.rows)).toBe(55)
    const res = await call(ALICE, 'POST', '/api/castles', { plan, proof: { version: 2, hero: 'sword', seed: 1, inputs: [] } })
    expect(res.statusCode).toBe(400)
    expect(json(res).error).toContain('gagner')
  })
})

describe('raids sur un château avec cinq types de pièges', () => {
  test.each(HERO_IDS)('avec %s : le client joue, le serveur rejoue exactement et règle le raid', async (hero: HeroId) => {
    const plan = mixed()
    const validation = validateCastle(plan)
    if (!validation.ok) throw new Error(`plan invalide : ${validation.errors[0]?.message}`)
    const proof = playBot(validation.room, 1).replay
    expect((await call(ALICE, 'POST', '/api/castles', { plan, proof })).statusCode).toBe(201)

    await call(BOB, 'PUT', '/api/profile/hero', { hero })
    const castleId = json(await call(BOB, 'GET', '/api/castles')).castles[0].id
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId }))
    expect(started.hero).toBe(hero)
    expect(started.plan.version).toBe(2)

    const bot = playBot(roomOf(started.plan), started.seed, hero)
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: bot.replay, claimed: bot.result })
    expect(done.statusCode).toBe(200)
    expect(json(done).match).toBe(true)
    expect(json(done).result).toEqual(bot.result)
    expect(json(done).result).toEqual(runRaid(roomOf(started.plan), bot.replay))
  })

  test('un client qui jouerait avec d’autres règles de pièges serait démasqué : l’empreinte annoncée est refusée', async () => {
    const plan = mixed()
    const validation = validateCastle(plan)
    if (!validation.ok) throw new Error('plan invalide')
    await call(ALICE, 'POST', '/api/castles', { plan, proof: playBot(validation.room, 1).replay })
    const castleId = json(await call(BOB, 'GET', '/api/castles')).castles[0].id
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId }))
    const played = playLikeClient(roomOf(started.plan), started.seed, () => ({ mx: 127, my: 127, attack: false }), 'sword')
    const forged = { ...played.claimed, hash: (played.claimed.hash + 1) >>> 0 }
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay, claimed: forged })
    expect(json(done).match).toBe(false)
    expect(json(done).result).toEqual(played.claimed)
  })
})
