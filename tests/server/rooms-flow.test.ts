import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { HERO_IDS, ROOM_CASTLE_VERSION, MODULAR_CASTLE_VERSION, emptyModularCastle, emptyRoomCastle, planCost, playBot, runRaid, validateCastle } from '@pylfaur/sim'
import type { CastlePlan, HeroId, RoomTemplateId } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, diagonalProof, maxOutLevels, registerAccount, roomOf } from './castle-helpers.ts'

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

function build(cells: [number, number, string][], rooms: readonly RoomTemplateId[] = ['pillars', 'chicane', 'nave', 'alcoves']): CastlePlan {
  const base = emptyRoomCastle([...rooms])
  const rows = base.rows.map((r) => r.split(''))
  for (const [x, y, t] of cells) (rows[y] as string[])[x] = t
  return { ...base, rows: rows.map((r) => r.join('')) }
}

// Une pointe, un soldat dans la chicane, une mine, un mur ajouté et la porte du haut fermée : 6 + 10 + 6 + 1 + 10 = 33 points.
const castle = () => build([[4, 2, '^'], [12, 3, '1'], [6, 8, 'X'], [3, 3, '#'], [8, 3, '#']])

describe('publier un château en salles', () => {
  test('publié en version 4 avec son coût (contenus, murs et porte fermée), plan et salles conservés', async () => {
    const plan = castle()
    expect(planCost(plan)).toBe(33)
    const v = validateCastle(plan)
    if (!v.ok) throw new Error(JSON.stringify(v.errors))
    const res = await call(ALICE, 'POST', '/api/castles', { plan, proof: playBot(v.room, 1).replay })
    expect(res.statusCode).toBe(201)
    expect(json(res).cost).toBe(33)
    const stored = json(await call(ALICE, 'GET', '/api/castles/mine'))
    expect(stored.plan.version).toBe(ROOM_CASTLE_VERSION)
    expect(stored.plan.rooms).toEqual(['pillars', 'chicane', 'nave', 'alcoves'])
    expect(stored.plan.rows).toEqual(plan.rows)
  })

  test('un plan qui triche sur les salles est refusé avec son motif', async () => {
    const proof = diagonalProof()
    const wallRemoved = build([[2, 2, '.']]) // un pilier retiré
    expect(json(await call(ALICE, 'POST', '/api/castles', { plan: wallRemoved, proof })).errors.map((e: { code: string }) => e.code)).toContain('layout')
    const onDoor = build([[8, 3, 'B']]) // une barricade sur une porte
    expect(json(await call(ALICE, 'POST', '/api/castles', { plan: onDoor, proof })).errors.map((e: { code: string }) => e.code)).toContain('floor')
    const unknown = { ...build([]), rooms: ['pillars', 'chicane', 'nave', 'donjon'] }
    expect(json(await call(ALICE, 'POST', '/api/castles', { plan: unknown, proof })).errors.map((e: { code: string }) => e.code)).toEqual(['rooms'])
    const noRooms = { version: ROOM_CASTLE_VERSION, rows: build([]).rows }
    expect(json(await call(ALICE, 'POST', '/api/castles', { plan: noRooms, proof })).errors[0].code).toBe('rooms')
    expect((await call(ALICE, 'GET', '/api/castles/mine')).statusCode).toBe(404)
  })

  test('trop de murs payants : budget dépassé', async () => {
    db.prepare('UPDATE accounts SET level = 1').run()
    const walls = [...[1, 2, 10, 11].flatMap((y) => [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15].map((x): [number, number] => [x, y])), ...[9, 10, 11, 12, 13, 14, 15].map((x): [number, number] => [x, 4])].map(([x, y]): [number, number, string] => [x, y, '#'])
    // 62 murs (62 points) et 35 pointes (210 points) : au-delà des 250 points du niveau 1.
    const spikes = [7, 8, 9].flatMap((y) => [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15].map((x): [number, number, string] => [x, y, '^'])).slice(0, 35)
    const res = await call(ALICE, 'POST', '/api/castles', { plan: build([...walls.slice(0, 62), ...spikes], ['square', 'square', 'square', 'square']), proof: diagonalProof() })
    expect(json(res).errors.map((e: { code: string }) => e.code)).toContain('budget')
  })

  test('une preuve qui ne gagne pas ce château est refusée', async () => {
    const res = await call(ALICE, 'POST', '/api/castles', { plan: castle(), proof: { version: 2, hero: 'sword', seed: 1, inputs: [] } })
    expect(res.statusCode).toBe(400)
  })
})

describe('raids sur un château en salles', () => {
  test.each(HERO_IDS)('avec %s : le serveur rejoue exactement le raid et le règle', async (hero: HeroId) => {
    const plan = castle()
    const v = validateCastle(plan)
    if (!v.ok) throw new Error('plan invalide')
    expect((await call(ALICE, 'POST', '/api/castles', { plan, proof: playBot(v.room, 1).replay })).statusCode).toBe(201)

    await call(BOB, 'PUT', '/api/profile/hero', { hero })
    const castleId = json(await call(BOB, 'GET', '/api/castles')).castles[0].id
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId }))
    expect(started.plan.version).toBe(ROOM_CASTLE_VERSION)
    expect(started.plan.rooms).toHaveLength(4)
    const bot = playBot(roomOf(started.plan), started.seed, hero)
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: bot.replay, claimed: bot.result })
    expect(done.statusCode).toBe(200)
    expect(json(done).match).toBe(true)
    expect(json(done).result).toEqual(runRaid(roomOf(started.plan), bot.replay))
  })
})

// Château modulable (version 5) : croix de cinq salles, trésor dans le bras droit.
const N = null
const CROSS = [N, 'pillars', N, N, 'chicane', 'cross', 'nave', N, N, 'alcoves', N, N] as const
function modular(cells: [number, number, string][], rooms: readonly (string | null)[] = CROSS): CastlePlan {
  const base = emptyModularCastle(rooms as never)
  const rows = base.rows.map((r) => r.split(''))
  for (const [x, y, t] of cells) (rows[y] as string[])[x] = t
  return { ...base, rows: rows.map((r) => r.join('')) }
}
const crossCastle = () => modular([[15, 15, '.'], [20, 9, 'T'], [12, 5, '^'], [12, 9, '1']])

describe('château modulable (version 5)', () => {
  test('publié avec ses salles vides, son plan et son coût', async () => {
    const plan = crossCastle()
    const v = validateCastle(plan)
    if (!v.ok) throw new Error(JSON.stringify(v.errors))
    const res = await call(ALICE, 'POST', '/api/castles', { plan, proof: playBot(v.room, 1).replay })
    expect(res.statusCode).toBe(201)
    expect(json(res).cost).toBe(16)
    const stored = json(await call(ALICE, 'GET', '/api/castles/mine'))
    expect(stored.plan.version).toBe(MODULAR_CASTLE_VERSION)
    expect(stored.plan.rooms).toEqual([...CROSS])
    expect(stored.plan.rows).toEqual(plan.rows)
  })

  test('un plan qui triche est refusé avec son motif', async () => {
    const proof = diagonalProof()
    const post = async (plan: unknown) => json(await call(ALICE, 'POST', '/api/castles', { plan, proof })).errors.map((e: { code: string }) => e.code)
    expect(await post({ ...crossCastle(), rooms: [...CROSS].slice(0, 11) })).toEqual(['rooms'])
    expect(await post({ ...crossCastle(), rooms: ['square', N, N, 'square', ...Array(8).fill(N)] })).toEqual(['rooms']) // salles séparées
    expect(await post({ ...crossCastle(), rooms: [N, N, N, N, ...Array(8).fill(N)] })).toEqual(['rooms']) // aucune salle
    expect(await post(modular([[20, 3, '^']]))).toContain('layout') // un piège dans une case de salle vide
    expect(await post(modular([[12, 6, 'B']]))).toContain('floor') // une barricade sur une porte
    expect((await call(ALICE, 'GET', '/api/castles/mine')).statusCode).toBe(404)
  })
})

describe('raids sur un château modulable', () => {
  test.each(HERO_IDS)('avec %s : le serveur rejoue exactement le raid et le règle', async (hero: HeroId) => {
    const plan = crossCastle()
    const v = validateCastle(plan)
    if (!v.ok) throw new Error('plan invalide')
    expect((await call(ALICE, 'POST', '/api/castles', { plan, proof: playBot(v.room, 1).replay })).statusCode).toBe(201)

    await call(BOB, 'PUT', '/api/profile/hero', { hero })
    const castleId = json(await call(BOB, 'GET', '/api/castles')).castles[0].id
    const started = json(await call(BOB, 'POST', '/api/raids/start', { castleId }))
    expect(started.plan.version).toBe(MODULAR_CASTLE_VERSION)
    const room = roomOf(started.plan)
    expect([room.width, room.height]).toEqual([33, 19])
    const bot = playBot(room, started.seed, hero)
    const done = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: bot.replay, claimed: bot.result })
    expect(done.statusCode).toBe(200)
    expect(json(done).match).toBe(true)
    expect(json(done).result).toEqual(runRaid(room, bot.replay))
  })
})
