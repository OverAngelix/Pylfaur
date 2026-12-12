import { MATCH_LIST_SIZE } from '@burgle-burg/sim'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { START_TROPHIES } from '@burgle-burg/sim'
import type { CastlePlan, RaidInput } from '@burgle-burg/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, castleWithObstacles, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient } from './client-play.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
let clock = Date.UTC(2026, 5, 1, 12, 0, 0)
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>

beforeEach(() => {
  clock = Date.UTC(2026, 5, 1, 12, 0, 0)
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
})
afterEach(() => app.close())

async function player(name: string, { publish = true, trophies }: { publish?: boolean; trophies?: number } = {}): Promise<string> {
  tokens[name] = await registerAccount(app, name)
  if (trophies !== undefined) db.prepare('UPDATE accounts SET trophies = ? WHERE username = ?').run(trophies, name)
  if (!publish) return ''
  const res = await app.inject({ method: 'POST', url: '/api/castles', headers: bearer(tokens[name] as string), payload: { plan: castleWithObstacles(), proof: diagonalProof() } })
  expect(res.statusCode).toBe(201)
  return json(res).id
}

const list = async (who: string) => {
  const res = await app.inject({ method: 'GET', url: '/api/castles', headers: bearer(tokens[who] as string) })
  expect(res.statusCode).toBe(200)
  return json(res).castles as Record<string, any>[]
}
const start = (who: string, castleId: string) => app.inject({ method: 'POST', url: '/api/raids/start', headers: bearer(tokens[who] as string), payload: { castleId } })

async function win(who: string, castleId: string) {
  const res = await start(who, castleId)
  const { raidId, seed, plan } = json(res)
  const played = playLikeClient(roomOf(plan as CastlePlan), seed, (): RaidInput => ({ mx: 127, my: 127, attack: false }))
  const done = await app.inject({ method: 'POST', url: `/api/raids/${raidId}/finish`, headers: bearer(tokens[who] as string), payload: { replay: played.replay } })
  expect(done.statusCode).toBe(200)
}

describe('GET /api/castles : liste des adversaires', () => {
  test('jamais mon propre château, avec pseudo, trophées, défense et butin estimé', async () => {
    const alice = await player(ALICE)
    const bob = await player(BOB)
    expect((await list(ALICE)).map((c) => c.id)).toEqual([bob])
    expect((await list(BOB)).map((c) => c.id)).toEqual([alice])
    expect((await list(ALICE))[0]).toEqual({
      id: bob,
      cost: 24,
      updatedAt: new Date(clock).toISOString(),
      owner: { username: BOB, trophies: START_TROPHIES, level: 1 },
      loot: 200,
      available: true,
    })
  })

  test('exige un compte (401) et ne révèle ni plan, ni identifiant de compte', async () => {
    await player(ALICE)
    expect((await app.inject({ method: 'GET', url: '/api/castles' })).statusCode).toBe(401)
    await player(BOB)
    const text = JSON.stringify(await list(ALICE))
    expect(text).not.toContain('plan')
    expect(text).not.toContain('"rows"')
    expect(text).not.toContain(tokens[BOB] as string)
    const accountId = (db.prepare('SELECT id FROM accounts WHERE username = ?').get(BOB) as { id: string }).id
    expect(text).not.toContain(accountId)
  })

  test('un château sous bouclier est indisponible avec le temps restant, puis redevient disponible', async () => {
    const alice = await player(ALICE)
    await player(BOB, { publish: false })
    await win(BOB, alice)
    clock += 4 * MINUTE
    await player('carol', { publish: false })
    const [seen] = await list('carol')
    expect(seen).toMatchObject({ id: alice, available: false, reason: 'shielded', retryAfterMs: 6 * MINUTE, loot: 161 })
    clock += 6 * MINUTE
    expect((await list('carol'))[0]).toMatchObject({ id: alice, available: true })
  })

  test('le butin estimé suit le trésor : un château pillé rapporte moins, puis regagne avec le temps', async () => {
    const alice = await player(ALICE)
    await player(BOB, { publish: false })
    await player('carol', { publish: false })
    await win(BOB, alice)
    expect((await list('carol'))[0]?.loot).toBe(160) // 20 % de 800
    clock += HOUR
    expect((await list('carol'))[0]?.loot).toBe(180) // 20 % de 900
    clock += 5 * HOUR
    expect((await list('carol'))[0]?.loot).toBe(200) // trésor plein, butin plafonné
  })

  test('quota de 3 raids sur un château : indisponible pour cet attaquant seulement', async () => {
    const alice = await player(ALICE)
    await player(BOB, { publish: false })
    await player('carol', { publish: false })
    for (let i = 0; i < 3; i++) {
      expect((await start(BOB, alice)).statusCode).toBe(201)
      clock += MINUTE
    }
    expect((await list(BOB))[0]).toMatchObject({ id: alice, available: false, reason: 'castle-quota' })
    expect((await list('carol'))[0]).toMatchObject({ id: alice, available: true })
    clock += 24 * HOUR
    expect((await list(BOB))[0]).toMatchObject({ available: true })
  })

  test('limite de 15 raids sur 24 h : tous les châteaux deviennent indisponibles', async () => {
    await player(BOB, { publish: false })
    const ids: string[] = []
    for (let i = 0; i < 6; i++) ids.push(await player(`defender${i}`))
    for (const id of ids.slice(0, 5)) for (let i = 0; i < 3; i++) await start(BOB, id)
    const seen = await list(BOB)
    expect(seen).toHaveLength(6)
    expect(seen.every((c) => !c.available)).toBe(true)
    expect(seen.find((c) => c.id === ids[5])).toMatchObject({ reason: 'daily-quota' })
  })

  test('les disponibles passent avant les indisponibles, puis les trophées les plus proches des miens', async () => {
    await player(BOB, { publish: false, trophies: 200 })
    const far = await player('far', { trophies: 900 })
    const near = await player('near', { trophies: 210 })
    const shield = await player('shield', { trophies: 200 })
    const middle = await player('middle', { trophies: 300 })
    // bouclier posé à la main sur « shield », le plus proche des trophées de Bob : il doit finir derrière les disponibles
    db.prepare("UPDATE castles SET shield_until = ? WHERE id = ?").run(new Date(clock + HOUR).toISOString(), shield)
    expect((await list(BOB)).map((c) => c.id)).toEqual([near, middle, far, shield])
  })

  test('à trophées égaux, le château publié le plus récemment passe en premier', async () => {
    await player(BOB, { publish: false })
    const older = await player('older')
    clock += MINUTE
    const newer = await player('newer')
    expect((await list(BOB)).map((c) => c.id)).toEqual([newer, older])
  })

  test('la liste est limitée à MATCH_LIST_SIZE châteaux', async () => {
    await player(BOB, { publish: false })
    for (let i = 0; i < MATCH_LIST_SIZE + 2; i++) await player(`defender${i}`)
    expect(await list(BOB)).toHaveLength(MATCH_LIST_SIZE)
  })

  test('aucun autre château : liste vide', async () => {
    await player(ALICE)
    expect(await list(ALICE)).toEqual([])
  })
})

describe('GET /api/profile', () => {
  const profile = async (who: string) => app.inject({ method: 'GET', url: '/api/profile', headers: bearer(tokens[who] as string) })

  test('exige un compte (401)', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/profile' })).statusCode).toBe(401)
  })

  test('nouveau compte sans château : 0 or, 100 trophées, pas de château', async () => {
    await player(ALICE, { publish: false })
    expect(json(await profile(ALICE))).toMatchObject({ username: ALICE, hero: 'sword', gold: 0, trophies: 100, level: 1, materials: 0, castle: null })
  })

  test('avec un château publié : trésor plein et pas de bouclier', async () => {
    const id = await player(ALICE)
    expect(json(await profile(ALICE))).toMatchObject({
      username: ALICE, hero: 'sword', gold: 0, trophies: 100, level: 1, castle: { id, treasure: 1000, treasureCap: 1000, shieldUntil: null },
    })
  })

  test('après un pillage réussi : butin chez l’attaquant, trésor et bouclier chez le défenseur', async () => {
    const alice = await player(ALICE)
    await player(BOB, { publish: false })
    await win(BOB, alice)
    expect(json(await profile(BOB))).toMatchObject({ gold: 200, trophies: 125, castle: null })
    expect(json(await profile(ALICE))).toMatchObject({
      trophies: 85,
      castle: { id: alice, treasure: 800, shieldUntil: new Date(clock + 10 * MINUTE).toISOString() },
    })
  })
})
