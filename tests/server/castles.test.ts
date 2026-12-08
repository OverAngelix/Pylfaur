import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, test } from 'vitest'
import { demoRoom, emptyCastle, runRaid } from '@castle-raid/sim'
import type { CastlePlan } from '@castle-raid/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, castleBlockingTheDiagonal, castleWithObstacles, diagonalProof, expectWins, registerAccount, roomOf } from './castle-helpers.ts'

type App = ReturnType<typeof buildApp>
let app: App
let tick = 0
const tokens: Record<string, string> = {}
beforeEach(async () => {
  tick = 0
  app = buildApp({ db: openDatabase(':memory:'), now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)) })
  tokens[ALICE] = await registerAccount(app, ALICE)
  tokens[BOB] = await registerAccount(app, BOB)
})
afterEach(() => app.close())

const asJson = (res: { json: () => unknown }) => res.json() as Record<string, any>

function publish(player: string | undefined, body: unknown, target: App = app) {
  return target.inject({ method: 'POST', url: '/api/castles', headers: player ? bearer(tokens[player] as string) : {}, payload: body as object })
}
const get = (url: string, player?: string, target: App = app) =>
  target.inject({ method: 'GET', url, headers: player ? bearer(tokens[player] as string) : {} })

describe('POST /api/castles', () => {
  test('publie un château dont le propriétaire a fait la preuve', async () => {
    const plan = castleWithObstacles()
    const proof = diagonalProof()
    expectWins(plan, proof)
    const res = await publish(ALICE, { plan, proof })
    expect(res.statusCode).toBe(201)
    expect(asJson(res)).toMatchObject({ cost: 40, result: { status: 'won' } })
    expect(asJson(res).id).toMatch(/^[A-Za-z0-9_-]{8}$/)
  })

  test('republier remplace le château (200) avec le même identifiant', async () => {
    const proof = diagonalProof()
    const first = asJson(await publish(ALICE, { plan: emptyCastle(), proof }))
    tick += 20 * 60
    const res = await publish(ALICE, { plan: castleWithObstacles(), proof })
    expect(res.statusCode).toBe(200)
    expect(asJson(res).id).toBe(first.id)
    expect(asJson(await get(`/api/castles/${first.id}`)).cost).toBe(40)
  })

  test('republier trop vite est refusé (429) avec le temps d’attente, puis accepté au bout de 10 minutes', async () => {
    const proof = diagonalProof()
    await publish(ALICE, { plan: emptyCastle(), proof })
    tick += 4 * 60
    const early = await publish(ALICE, { plan: castleWithObstacles(), proof })
    expect(early.statusCode).toBe(429)
    expect(asJson(early).retryAfterMinutes).toBe(6)
    expect(asJson(early).error).toContain('6 min')
    tick += 6 * 60
    expect((await publish(ALICE, { plan: castleWithObstacles(), proof })).statusCode).toBe(200)
  })

  test('le délai de republication ne gêne ni la première publication ni les autres joueurs', async () => {
    const proof = diagonalProof()
    expect((await publish(ALICE, { plan: emptyCastle(), proof })).statusCode).toBe(201)
    expect((await publish(BOB, { plan: emptyCastle(), proof })).statusCode).toBe(201)
  })

  test('le délai est vérifié avant de rejouer la preuve : une preuve fausse n’est pas rejouée pendant l’attente', async () => {
    await publish(ALICE, { plan: emptyCastle(), proof: diagonalProof() })
    const res = await publish(ALICE, { plan: emptyCastle(), proof: { version: 1, seed: 1, inputs: [] } })
    expect(res.statusCode).toBe(429)
  })

  test('refuse (401) sans jeton ou avec un jeton invalide', async () => {
    const payload = { plan: emptyCastle(), proof: diagonalProof() }
    expect((await publish(undefined, payload)).statusCode).toBe(401)
    for (const authorization of ['Bearer ' + 'x'.repeat(43), 'Bearer trop-court', 'Basic abc', tokens[ALICE] as string]) {
      const res = await app.inject({ method: 'POST', url: '/api/castles', headers: { authorization }, payload })
      expect(res.statusCode, authorization).toBe(401)
    }
  })

  test('refuse un plan invalide en listant toutes les erreurs', async () => {
    const rows = emptyCastle().rows.map((r, y) => (y === 1 ? r.replace('S', '.') : y === 4 ? '#' + '^'.repeat(13) + '#' : r))
    const res = await publish(ALICE, { plan: { version: 1, rows }, proof: diagonalProof() })
    expect(res.statusCode).toBe(400)
    const codes = (asJson(res).errors as { code: string }[]).map((e) => e.code)
    expect(codes).toEqual(expect.arrayContaining(['start', 'budget']))
    expect(typeof asJson(res).error).toBe('string')
  })

  test.each([
    ['plan absent', { proof: diagonalProof() }],
    ['plan illisible', { plan: 'château', proof: diagonalProof() }],
    ['corps nul', null],
  ])('400 : %s', async (_n, body) => {
    expect((await publish(ALICE, body)).statusCode).toBe(400)
  })

  test('refuse une preuve qui ne gagne pas', async () => {
    const res = await publish(ALICE, { plan: emptyCastle(), proof: { version: 1, seed: 1, inputs: [] } })
    expect(res.statusCode).toBe(400)
    expect(asJson(res).error).toContain('gagner')
    expect(asJson(res).result.status).toBe('timeout')
  })

  test.each([
    ['absente', undefined],
    ['nulle', null],
    ['mal formée', { version: 1, seed: 1, inputs: [null] }],
    ['de version inconnue', { version: 9, seed: 1, inputs: [] }],
  ])('refuse une preuve %s', async (_n, proof) => {
    const res = await publish(ALICE, { plan: emptyCastle(), proof })
    expect(res.statusCode).toBe(400)
    expect(asJson(res).error).toContain('Preuve invalide')
  })

  test('une victoire obtenue sur un autre plan ne vaut rien : la preuve est rejouée sur le plan envoyé', async () => {
    const proof = diagonalProof()
    expectWins(emptyCastle(), proof)
    const blocked = castleBlockingTheDiagonal()
    expect(runRaid(roomOf(blocked), proof).status).not.toBe('won')
    const res = await publish(ALICE, { plan: blocked, proof })
    expect(res.statusCode).toBe(400)
    expect(asJson(res).error).toContain('gagner')
  })

  test('refuse un corps trop gros (413)', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/castles', headers: { ...bearer(tokens[ALICE] as string), 'content-type': 'application/json' },
      payload: JSON.stringify({ plan: emptyCastle(), proof: diagonalProof(), padding: 'x'.repeat(200 * 1024) }),
    })
    expect(res.statusCode).toBe(413)
  })
})

describe('lecture des châteaux', () => {
  let aliceId: string
  beforeEach(async () => {
    aliceId = asJson(await publish(ALICE, { plan: castleWithObstacles(), proof: diagonalProof() })).id
  })

  test('GET /api/castles/:id renvoie le plan sans jamais révéler le propriétaire', async () => {
    const res = await get(`/api/castles/${aliceId}`, BOB)
    expect(res.statusCode).toBe(200)
    expect(asJson(res)).toMatchObject({ id: aliceId, plan: castleWithObstacles(), cost: 40, mine: false })
    expect(JSON.stringify(asJson(res))).not.toContain(ALICE)
    expect(JSON.stringify(asJson(res))).not.toContain(tokens[ALICE] as string)
    expect(Object.keys(asJson(res)).sort()).toEqual(['cost', 'id', 'mine', 'plan', 'updatedAt'])
  })

  test('mine vaut vrai pour le propriétaire, faux sans jeton', async () => {
    expect(asJson(await get(`/api/castles/${aliceId}`, ALICE)).mine).toBe(true)
    expect(asJson(await get(`/api/castles/${aliceId}`)).mine).toBe(false)
  })

  test('château inconnu : 404', async () => {
    expect((await get('/api/castles/inconnu')).statusCode).toBe(404)
  })

  test('GET /api/castles/mine : 404 tant qu’on n’a rien publié, puis le château', async () => {
    expect((await get('/api/castles/mine', BOB)).statusCode).toBe(404)
    const res = await get('/api/castles/mine', ALICE)
    expect(res.statusCode).toBe(200)
    expect(asJson(res)).toMatchObject({ id: aliceId, plan: castleWithObstacles(), cost: 40 })
    expect((await get('/api/castles/mine')).statusCode).toBe(401)
  })

  test('GET /api/castles liste les châteaux des autres, jamais le sien', async () => {
    const bobId = asJson(await publish(BOB, { plan: emptyCastle(), proof: diagonalProof() })).id
    const forAlice = asJson(await get('/api/castles', ALICE)).castles as { id: string }[]
    const forBob = asJson(await get('/api/castles', BOB)).castles as { id: string }[]
    expect(forAlice.map((c) => c.id)).toEqual([bobId])
    expect(forBob.map((c) => c.id)).toEqual([aliceId])
    expect(JSON.stringify(forAlice)).not.toContain('plan')
    expect(JSON.stringify(forAlice)).not.toContain(BOB)
  })

  test('liste vide pour un joueur seul, jeton exigé', async () => {
    expect(asJson(await get('/api/castles', ALICE)).castles).toEqual([])
    expect((await get('/api/castles')).statusCode).toBe(401)
  })
})

describe('POST /api/raids/verify sur un château publié', () => {
  let castleId: string
  beforeEach(async () => {
    castleId = asJson(await publish(ALICE, { plan: castleWithObstacles(), proof: diagonalProof() })).id
  })

  const verify = (body: unknown) => app.inject({ method: 'POST', url: '/api/raids/verify', payload: body as object })

  test('rejoue le raid sur le plan du château', async () => {
    const replay = diagonalProof(7)
    const expected = runRaid(roomOf(castleWithObstacles()), replay)
    const res = await verify({ replay, castleId, claimed: expected })
    expect(res.statusCode).toBe(200)
    expect(asJson(res)).toMatchObject({ result: expected, match: true })
  })

  test('le même replay donne un résultat différent sur la salle de démonstration', async () => {
    const replay = diagonalProof(7)
    const onCastle = asJson(await verify({ replay, castleId })).result
    const onDemo = asJson(await verify({ replay })).result
    expect(onCastle).toEqual(runRaid(roomOf(castleWithObstacles()), replay))
    expect(onDemo).toEqual(runRaid(demoRoom(), replay))
    expect(onCastle.hash).not.toBe(onDemo.hash)
  })

  test('un résultat annoncé sur une autre salle est refusé', async () => {
    const replay = diagonalProof(7)
    const claimedOnDemo = runRaid(demoRoom(), replay)
    expect(asJson(await verify({ replay, castleId, claimed: claimedOnDemo })).match).toBe(false)
  })

  test('château inconnu : 404, castleId invalide : 400', async () => {
    expect((await verify({ replay: diagonalProof(), castleId: 'inconnu' })).statusCode).toBe(404)
    expect((await verify({ replay: diagonalProof(), castleId: 42 })).statusCode).toBe(400)
  })
})

describe('persistance', () => {
  const dir = mkdtempSync(join(tmpdir(), 'castle-raid-api-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  test('un château publié survit à un redémarrage du serveur', async () => {
    const path = join(dir, 'game.db')
    const first = buildApp({ db: openDatabase(path) })
    tokens[ALICE] = await registerAccount(first, ALICE)
    const { id } = asJson(await publish(ALICE, { plan: castleWithObstacles(), proof: diagonalProof() }, first))
    await first.close()

    const second = buildApp({ db: openDatabase(path) })
    const res = await get(`/api/castles/${id}`, ALICE, second)
    expect(res.statusCode).toBe(200)
    expect(asJson(res)).toMatchObject({ plan: castleWithObstacles() satisfies CastlePlan, mine: true })
    await second.close()
  })
})

