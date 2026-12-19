import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { runRaid } from '@pylfaur/sim'
import type { CastlePlan, RaidInput, Replay } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { CastleStore } from '../../server/src/castle-store.ts'
import { inTransaction, openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, castleBlockingTheDiagonal, castleWithObstacles, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient } from './client-play.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const CAROL = 'carol'

type Db = ReturnType<typeof openDatabase>
let db: Db
let app: ReturnType<typeof buildApp>
let clock = Date.UTC(2026, 5, 1, 12, 0, 0)
const tokens: Record<string, string> = {}

const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const winningInput = (): RaidInput => ({ mx: 127, my: 127, attack: false })
const idleInput = (): RaidInput => ({ mx: 0, my: 0, attack: false })

beforeEach(async () => {
  clock = Date.UTC(2026, 5, 1, 12, 0, 0)
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
  for (const name of [ALICE, BOB, CAROL]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const post = (who: string | null, url: string, payload: unknown) =>
  app.inject({ method: 'POST', url, headers: who ? bearer(tokens[who] as string) : {}, payload: payload as object })

async function publish(who: string, plan: CastlePlan = castleWithObstacles()): Promise<string> {
  const res = await post(who, '/api/castles', { plan, proof: diagonalProof() })
  expect([200, 201]).toContain(res.statusCode)
  return json(res).id
}

const start = (who: string, castleId: string) => post(who, '/api/raids/start', { castleId })
const finish = (who: string, raidId: string, body: unknown) => post(who, `/api/raids/${raidId}/finish`, body)

// Lance un raid, le joue comme le client (avec la graine du serveur) et renvoie ce qu'il faut pour le terminer.
async function startAndPlay(who: string, castleId: string, input: (tick: number) => RaidInput = winningInput) {
  const res = await start(who, castleId)
  expect(res.statusCode).toBe(201)
  const { raidId, seed, plan } = json(res)
  return { raidId: raidId as string, seed: seed as number, plan: plan as CastlePlan, ...playLikeClient(roomOf(plan), seed, input) }
}

const accountOf = (name: string) => db.prepare('SELECT gold, trophies FROM accounts WHERE username = ?').get(name) as { gold: number; trophies: number }
const castleRow = (id: string) => db.prepare('SELECT treasure, treasure_at, shield_until FROM castles WHERE id = ?').get(id) as { treasure: number; treasure_at: string; shield_until: string | null }
const raidRow = (id: string) => db.prepare('SELECT * FROM raids WHERE id = ?').get(id) as Record<string, any>

describe('POST /api/raids/start', () => {
  test('exige un compte (401)', async () => {
    const id = await publish(ALICE)
    expect((await start(null as never, id)).statusCode).toBe(401)
  })

  test('le serveur tire la graine, renvoie le plan du château et un délai de 5 minutes', async () => {
    const id = await publish(ALICE)
    const res = await start(BOB, id)
    expect(res.statusCode).toBe(201)
    const body = json(res)
    expect(body).toMatchObject({ castleId: id, plan: castleWithObstacles(), hero: 'sword' })
    expect(Number.isInteger(body.seed) && body.seed >= 0 && body.seed <= 0xffffffff).toBe(true)
    expect(body.raidId).toMatch(/^[A-Za-z0-9_-]{12}$/)
    expect(Date.parse(body.expiresAt)).toBe(clock + 5 * MINUTE)
  })

  test('chaque raid a sa propre graine', async () => {
    const id = await publish(ALICE)
    const seeds = new Set<number>()
    for (let i = 0; i < 3; i++) {
      seeds.add(json(await start(BOB, id)).seed)
      clock += MINUTE
    }
    expect(seeds.size).toBe(3)
  })

  test('château inconnu : 404 ; son propre château : 400 ; castleId absent : 400', async () => {
    const mine = await publish(ALICE)
    expect((await start(BOB, 'inconnu')).statusCode).toBe(404)
    const own = await start(ALICE, mine)
    expect(own.statusCode).toBe(400)
    expect(json(own).error).toContain('propre château')
    expect((await post(BOB, '/api/raids/start', {})).statusCode).toBe(400)
    expect((await post(BOB, '/api/raids/start', { castleId: 7 })).statusCode).toBe(400)
  })

  test('enregistre le raid avec le plan copié et le défenseur', async () => {
    const id = await publish(ALICE)
    const { raidId } = json(await start(BOB, id))
    expect(raidRow(raidId)).toMatchObject({ status: 'started', castle_id: id, plan: JSON.stringify(castleWithObstacles()) })
  })
})

describe('POST /api/raids/:id/finish', () => {
  test('après trois échecs, le verdict et la vérification de disponibilité bloquent une quatrième tentative', async () => {
    const id = await publish(ALICE)
    const availability = () => app.inject({
      method: 'GET',
      url: `/api/raids/availability/${id}`,
      headers: bearer(tokens[BOB] as string),
    })
    for (const canRetry of [true, true, false]) {
      const played = await startAndPlay(BOB, id, idleInput)
      const res = await finish(BOB, played.raidId, { replay: played.replay, claimed: played.claimed })
      expect(res.statusCode).toBe(200)
      expect(json(res)).toMatchObject({ result: { status: 'timeout' }, canRetry })
      expect(json(await availability())).toEqual({ available: canRetry })
    }
    const blocked = await start(BOB, id)
    expect(blocked.statusCode).toBe(429)
    expect(json(blocked).reason).toBe('castle-quota')
    clock += 24 * HOUR
    expect(json(await availability())).toEqual({ available: true })
  })

  test('victoire : butin de 20 % du trésor, trophées, bouclier, replay enregistré', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    expect(played.claimed.status).toBe('won')
    const res = await finish(BOB, played.raidId, { replay: played.replay, claimed: played.claimed })
    expect(res.statusCode).toBe(200)
    expect(json(res)).toMatchObject({
      result: played.claimed,
      match: true,
      canRetry: false,
      settlement: { loot: 200, attackerDelta: 25, attackerTrophies: 125, gold: 200, shielded: true },
    })
    expect(accountOf(BOB)).toEqual({ gold: 200, trophies: 125 })
    expect(accountOf(ALICE)).toEqual({ gold: 0, trophies: 85 })
    expect(castleRow(id)).toMatchObject({ treasure: 800, shield_until: new Date(clock + 10 * MINUTE).toISOString() })
    expect(raidRow(played.raidId)).toMatchObject({ status: 'finished', outcome: 'won', loot: 200, attacker_delta: 25 })
    expect(JSON.parse(raidRow(played.raidId).replay)).toEqual(played.replay)
  })

  test('échec : rien n’est volé, pas de bouclier, le défenseur gagne des trophées', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id, idleInput)
    expect(played.claimed.status).toBe('timeout')
    const res = await finish(BOB, played.raidId, { replay: played.replay, claimed: played.claimed })
    expect(json(res).settlement).toMatchObject({ loot: 0, attackerDelta: -10, attackerTrophies: 90, gold: 0, shielded: false })
    expect(accountOf(ALICE).trophies).toBe(110)
    expect(accountOf(BOB)).toEqual({ gold: 0, trophies: 90 })
    expect(castleRow(id)).toMatchObject({ treasure: 1000, shield_until: null })
  })

  test('le revenu passif reprend après le pillage', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    await finish(BOB, played.raidId, { replay: played.replay })
    clock += HOUR
    expect(new CastleStore(db, () => new Date(clock)).economyOf(id)?.treasure).toBe(900)
  })

  test('le résultat du serveur fait foi : un résultat annoncé falsifié est signalé et ne rapporte rien', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id, idleInput)
    const res = await finish(BOB, played.raidId, { replay: played.replay, claimed: { ...played.claimed, status: 'won' } })
    expect(json(res)).toMatchObject({ match: false, result: { status: 'timeout' }, settlement: { loot: 0 } })
    expect(accountOf(BOB).gold).toBe(0)
  })

  test('sans résultat annoncé, match vaut null', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    expect(json(await finish(BOB, played.raidId, { replay: played.replay })).match).toBeNull()
  })

  test('une graine différente de celle émise est refusée (400), le raid reste ouvert', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    const forged: Replay = { ...played.replay, seed: (played.seed + 1) >>> 0 }
    const res = await finish(BOB, played.raidId, { replay: forged })
    expect(res.statusCode).toBe(400)
    expect(json(res).reason).toBe('seed-mismatch')
    expect(accountOf(BOB).gold).toBe(0)
    expect((await finish(BOB, played.raidId, { replay: played.replay })).statusCode).toBe(200)
  })

  test('le serveur fixe le héros du raid et l’enregistre ; le replay doit l’annoncer', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    expect(raidRow(played.raidId).hero).toBe('sword')
    expect(played.replay.hero).toBe('sword')
  })

  test('un replay v1 (sans héros) reste accepté : il vaut le héros par défaut', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    const { hero: _hero, ...rest } = played.replay
    const res = await finish(BOB, played.raidId, { replay: { ...rest, version: 1 }, claimed: played.claimed })
    expect(res.statusCode).toBe(200)
    expect(json(res).match).toBe(true)
  })

  test('un héros inconnu dans le replay est refusé (400) et le raid reste ouvert', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    const res = await finish(BOB, played.raidId, { replay: { ...played.replay, hero: 'dragon' } })
    expect(res.statusCode).toBe(400)
    expect(json(res).error).toContain('héros')
    expect((await finish(BOB, played.raidId, { replay: played.replay })).statusCode).toBe(200)
  })

  test('un replay mal formé est refusé (400)', async () => {
    const id = await publish(ALICE)
    const { raidId } = await startAndPlay(BOB, id)
    expect((await finish(BOB, raidId, { replay: { version: 9, seed: 1, inputs: [] } })).statusCode).toBe(400)
    expect((await finish(BOB, raidId, null)).statusCode).toBe(400)
  })

  test('un raid ne se termine qu’une fois : le second envoi est refusé et ne rapporte rien de plus', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    await finish(BOB, played.raidId, { replay: played.replay })
    const again = await finish(BOB, played.raidId, { replay: played.replay })
    expect(again.statusCode).toBe(409)
    expect(accountOf(BOB)).toEqual({ gold: 200, trophies: 125 })
    expect(castleRow(id).treasure).toBe(800)
  })

  test('le raid d’un autre joueur est introuvable (404), comme un raid inconnu', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    expect((await finish(CAROL, played.raidId, { replay: played.replay })).statusCode).toBe(404)
    expect((await finish(BOB, 'inconnu', { replay: played.replay })).statusCode).toBe(404)
    expect((await finish(null as never, played.raidId, { replay: played.replay })).statusCode).toBe(401)
  })

  test('après 5 minutes le raid est abandonné (410) : échec pour l’attaquant, rien pour le défenseur', async () => {
    const id = await publish(ALICE)
    const first = await startAndPlay(BOB, id)
    await finish(BOB, first.raidId, { replay: first.replay }) // Bob : 125 trophées
    clock += 11 * MINUTE // bouclier levé
    const second = await startAndPlay(BOB, id)
    clock += 5 * MINUTE
    const res = await finish(BOB, second.raidId, { replay: second.replay })
    expect(res.statusCode).toBe(410)
    expect(json(res).error).toContain('expiré')
    expect(accountOf(BOB).trophies).toBe(115)
    expect(accountOf(ALICE).trophies).toBe(85)
    expect(raidRow(second.raidId).status).toBe('expired')
    expect(castleRow(id).treasure).toBeLessThanOrEqual(1000)
  })

  test('juste avant l’expiration, le raid est encore accepté', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    clock += 5 * MINUTE - 1
    expect((await finish(BOB, played.raidId, { replay: played.replay })).statusCode).toBe(200)
  })

  test('lancer un autre raid abandonne le précédent (une seule graine à la fois)', async () => {
    const a = await publish(ALICE)
    const c = await publish(CAROL)
    const first = await startAndPlay(BOB, a)
    const second = await startAndPlay(BOB, c)
    expect(raidRow(first.raidId).status).toBe('abandoned')
    expect((await finish(BOB, first.raidId, { replay: first.replay })).statusCode).toBe(410)
    expect((await finish(BOB, second.raidId, { replay: second.replay })).statusCode).toBe(200)
  })

  test('le plan joué est celui du lancement, même si le défenseur republie pendant le raid', async () => {
    const id = await publish(ALICE)
    clock += 20 * MINUTE // délai de republication écoulé
    const played = await startAndPlay(BOB, id)
    // Alice remplace son château par un autre, que la même course ne peut plus gagner.
    const blocking = castleBlockingTheDiagonal()
    expect(runRaid(roomOf(blocking), played.replay).status).not.toBe('won')
    expect((await post(ALICE, '/api/castles', { plan: blocking, proof: played.replay })).statusCode).toBe(400)
    const other = castleWithObstacles().rows.map((row, y) => (y === 6 ? row.replace('B', '.') : row))
    const republished = await post(ALICE, '/api/castles', { plan: { version: 1, rows: other }, proof: diagonalProof() })
    expect(republished.statusCode).toBe(200)
    const res = await finish(BOB, played.raidId, { replay: played.replay, claimed: played.claimed })
    expect(json(res)).toMatchObject({ match: true, result: { status: 'won' } })
    expect(raidRow(played.raidId).plan).toBe(JSON.stringify(castleWithObstacles()))
  })

  test('deux raids ouverts sur le même château : le second ne prend que 20 % de ce qui reste', async () => {
    const id = await publish(ALICE)
    const bob = await startAndPlay(BOB, id)
    const carol = await startAndPlay(CAROL, id)
    expect(json(await finish(BOB, bob.raidId, { replay: bob.replay })).settlement.loot).toBe(200)
    const second = await finish(CAROL, carol.raidId, { replay: carol.replay })
    expect(json(second).settlement.loot).toBe(160)
    expect(castleRow(id).treasure).toBe(640)
    // L'or est conservé : ce que les attaquants ont gagné est ce que le château a perdu.
    expect(accountOf(BOB).gold + accountOf(CAROL).gold).toBe(1000 - 640)
  })

  test('piller encore et encore ne rend jamais le trésor négatif', async () => {
    const id = await publish(ALICE)
    for (let i = 0; i < 6; i++) {
      const played = await startAndPlay(BOB, id)
      await finish(BOB, played.raidId, { replay: played.replay })
      clock += 25 * HOUR // bouclier levé et fenêtre des quotas écoulée
    }
    expect(castleRow(id).treasure).toBeGreaterThanOrEqual(0)
    expect(accountOf(BOB).gold + castleRow(id).treasure).toBeLessThanOrEqual(1000 + 6 * 24 * 25 * 4)
  })
})

describe('bouclier et quotas au lancement', () => {
  test('un château pillé est protégé 10 minutes (409 avec le temps restant), puis de nouveau ouvert', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    await finish(BOB, played.raidId, { replay: played.replay })
    clock += 4 * MINUTE
    const refused = await start(CAROL, id)
    expect(refused.statusCode).toBe(409)
    expect(json(refused)).toMatchObject({ reason: 'shielded', retryAfterMs: 6 * MINUTE })
    expect(json(refused).error).toBe('Ce château est protégé encore 6 min.')
    clock += 6 * MINUTE
    expect((await start(CAROL, id)).statusCode).toBe(201)
  })

  test('un raid raté ne protège pas le château', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id, idleInput)
    await finish(BOB, played.raidId, { replay: played.replay })
    expect((await start(CAROL, id)).statusCode).toBe(201)
  })

  test('3 raids par château sur 24 h : le 4e est refusé (429), puis possible quand le plus ancien sort de la fenêtre', async () => {
    const id = await publish(ALICE)
    for (let i = 0; i < 3; i++) {
      expect((await start(BOB, id)).statusCode, `raid ${i + 1}`).toBe(201)
      clock += MINUTE
    }
    const refused = await start(BOB, id)
    expect(refused.statusCode).toBe(429)
    expect(json(refused)).toMatchObject({ reason: 'castle-quota' })
    expect(json(refused).error).toContain('3 fois')
    // un autre attaquant n'est pas concerné
    expect((await start(CAROL, id)).statusCode).toBe(201)
    clock += 24 * HOUR - 2 * MINUTE
    expect((await start(BOB, id)).statusCode).toBe(201)
  })

  test('un raid abandonné compte dans le quota : lancer sans terminer ne rapporte rien', async () => {
    const id = await publish(ALICE)
    for (let i = 0; i < 3; i++) await start(BOB, id)
    expect((await start(BOB, id)).statusCode).toBe(429)
  })

  test('15 raids par 24 h au total : le 16e est refusé (429)', async () => {
    const defenders: string[] = []
    for (let i = 0; i < 5; i++) {
      const name = `defender${i}`
      tokens[name] = await registerAccount(app, name)
      defenders.push(await publish(name))
    }
    let launched = 0
    for (const id of defenders) {
      for (let i = 0; i < 3; i++) {
        expect((await start(BOB, id)).statusCode, `raid ${launched + 1}`).toBe(201)
        launched++
      }
    }
    expect(launched).toBe(15)
    tokens.extra = await registerAccount(app, 'extra')
    const sixteenth = await start(BOB, await publish('extra'))
    expect(sixteenth.statusCode).toBe(429)
    expect(json(sixteenth)).toMatchObject({ reason: 'daily-quota' })
  })

  test('le bouclier est annoncé avant les quotas', async () => {
    const id = await publish(ALICE)
    const played = await startAndPlay(BOB, id)
    await finish(BOB, played.raidId, { replay: played.replay })
    await start(CAROL, id)
    expect(json(await start(BOB, id)).reason).toBe('shielded')
  })
})

describe('le raid joué est bien celui que le serveur rejoue', () => {
  test('le résultat annoncé par le client et celui du serveur coïncident sur 20 raids différents', async () => {
    const id = await publish(ALICE)
    for (let i = 0; i < 20; i++) {
      const played = await startAndPlay(BOB, id, (tick) => ({ mx: ((tick * 7 + i * 13) % 255) - 127, my: ((tick * 11 + i) % 255) - 127, attack: tick % 5 === 0 }))
      const res = await finish(BOB, played.raidId, { replay: played.replay, claimed: played.claimed })
      expect(json(res).match, `raid ${i}`).toBe(true)
      expect(json(res).result).toEqual(runRaid(roomOf(played.plan), played.replay))
      clock += 25 * HOUR
    }
  })
})

describe('inTransaction', () => {
  test('annule tout si la fonction échoue', () => {
    const local = openDatabase(':memory:')
    expect(() =>
      inTransaction(local, () => {
        local.prepare("INSERT INTO accounts (id, username, password_hash, created_at) VALUES ('x', 'xavier', 'h', 't')").run()
        throw new Error('panne au milieu')
      }),
    ).toThrow('panne au milieu')
    expect(local.prepare('SELECT COUNT(*) AS n FROM accounts').get()).toEqual({ n: 0 })
    local.close()
  })

  test('valide quand tout va bien, et n’imbrique pas', () => {
    const local = openDatabase(':memory:')
    inTransaction(local, () => inTransaction(local, () => local.prepare("INSERT INTO accounts (id, username, password_hash, created_at) VALUES ('x', 'xavier', 'h', 't')").run()))
    expect(local.prepare('SELECT COUNT(*) AS n FROM accounts').get()).toEqual({ n: 1 })
    local.close()
  })
})
