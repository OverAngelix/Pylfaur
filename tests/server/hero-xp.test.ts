import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { FREE_CASTLE_VERSION, HERO_IDS, KILL_XP, RAID_XP_LOSS, RAID_XP_WIN, REPLAY_VERSION, XP_BOOST, heroLevelCap, playBot, raidExperience, runRaidReport, validateCastle } from '@pylfaur/sim'
import type { CastlePlan, HeroBuild, HeroId, RaidInput } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { HeroStore } from '../../server/src/hero-store.ts'
import { ALICE, BOB, bearer, castleWithObstacles, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'
import { playLikeClient } from './client-play.ts'

let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
let heroes: HeroStore
const clock = Date.UTC(2026, 5, 1, 12, 0, 0)
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const go = (): RaidInput => ({ mx: 127, my: 127, attack: false })
const WIN = RAID_XP_WIN * XP_BOOST
const LOSS = RAID_XP_LOSS * XP_BOOST
const idOf = (name: string) => (db.prepare('SELECT id FROM accounts WHERE username = ?').get(name) as { id: string }).id
const setCastleLevel = (name: string, level: number) => db.prepare('UPDATE accounts SET level = ? WHERE username = ?').run(level, name)

beforeEach(async () => {
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
  heroes = new HeroStore(db)
  for (const name of [ALICE, BOB]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const call = (who: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: bearer(tokens[who] as string), payload: payload as object })
const setHero = (who: string, hero: HeroId) => call(who, 'PUT', '/api/profile/hero', { hero })

async function publish(plan: CastlePlan = castleWithObstacles(), proof: unknown = diagonalProof()): Promise<string> {
  const res = await call(ALICE, 'POST', '/api/castles', { plan, proof })
  expect(res.statusCode).toBe(201)
  return json(res).id
}
const start = async (castle: string) => json(await call(BOB, 'POST', '/api/raids/start', { castleId: castle }))

describe('HeroStore : expérience', () => {
  test('zéro au départ, et propre à chaque héros et à chaque compte', () => {
    for (const hero of HERO_IDS) expect(heroes.xp(idOf(BOB), hero)).toBe(0)
    heroes.addXp(idOf(BOB), 'mage', 40)
    heroes.addXp(idOf(BOB), 'mage', 15)
    expect(heroes.xp(idOf(BOB), 'mage')).toBe(55)
    expect(heroes.xp(idOf(BOB), 'sword')).toBe(0)
    expect(heroes.xp(idOf(ALICE), 'mage')).toBe(0)
  })

  test('une quantité nulle ou négative n’écrit rien', () => {
    heroes.addXp(idOf(BOB), 'sword', 0)
    heroes.addXp(idOf(BOB), 'sword', -5)
    expect(db.prepare('SELECT COUNT(*) AS n FROM hero_xp').get()).toEqual({ n: 0 })
  })

  test('niveau et barre : 52 d’expérience pour le niveau 2, plafonné à 5 niveaux par niveau de château', () => {
    heroes.addXp(idOf(BOB), 'sword', 60)
    expect(heroes.progress(idOf(BOB), 'sword')).toEqual({ xp: 60, level: 2, cap: 5, xpInLevel: 8, xpForNext: 64, blocked: false })
    expect(heroes.level(idOf(BOB), 'sword')).toBe(2)
  })

  test('au-delà du plafond du château l’expérience est gardée, puis le niveau la rattrape quand le château monte', () => {
    heroes.addXp(idOf(BOB), 'archer', 1000)
    expect(heroes.progress(idOf(BOB), 'archer')).toMatchObject({ level: 5, cap: 5, blocked: true })
    setCastleLevel(BOB, 2)
    expect(heroes.progress(idOf(BOB), 'archer')).toMatchObject({ level: 10, cap: 10, blocked: false })
    heroes.addXp(idOf(BOB), 'archer', 200)
    expect(heroes.progress(idOf(BOB), 'archer')).toMatchObject({ level: 10, cap: 10, blocked: true })
    setCastleLevel(BOB, 3)
    expect(heroes.level(idOf(BOB), 'archer')).toBe(11)
    expect(heroes.xp(idOf(BOB), 'archer')).toBe(1200)
  })

  test('le niveau du héros donne ses points : 4 de plus au niveau 2, de quoi acheter un notable de plus', () => {
    const two: HeroBuild = { slots: [0, 0, 0], talents: ['g0R0', 'g0R1', 'g0R2'] }
    expect(heroes.set(idOf(BOB), 'sword', two).ok).toBe(false)
    heroes.addXp(idOf(BOB), 'sword', 52)
    expect(heroes.set(idOf(BOB), 'sword', two)).toEqual({ ok: true })
    expect(heroes.get(idOf(BOB), 'sword')).toEqual(two)
  })
})

describe('GET /api/profile : les trois héros', () => {
  test('niveau, barre et plafond de chacun', async () => {
    heroes.addXp(idOf(BOB), 'mage', 300)
    const p = json(await call(BOB, 'GET', '/api/profile'))
    expect(Object.keys(p.heroes).sort()).toEqual([...HERO_IDS].sort())
    expect(p.heroes.sword).toMatchObject({ xp: 0, level: 1, cap: 5, xpInLevel: 0, xpForNext: 52, blocked: false })
    expect(p.heroes.mage).toMatchObject({ xp: 300, level: 5, cap: 5, blocked: false })
    setCastleLevel(BOB, 10)
    expect(json(await call(BOB, 'GET', '/api/profile')).heroes.mage).toMatchObject({ level: 5, cap: heroLevelCap(10), blocked: false })
  })
})

describe('l’expérience d’un raid', () => {
  test('une victoire : 30 (sans les 10 de la défaite) ; le serveur la range sur le héros joué, sur le raid, et la renvoie avec les niveaux', async () => {
    const castle = await publish()
    await setHero(BOB, 'archer')
    const started = await start(castle)
    const played = playLikeClient(roomOf(started.plan), started.seed, go, 'archer')
    expect(played.claimed.status).toBe('won')
    const done = json(await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay, claimed: played.claimed }))
    expect(done.settlement.xp).toEqual({ hero: 'archer', gained: WIN, total: WIN, levelBefore: 1, level: 2 })
    expect(heroes.xp(idOf(BOB), 'archer')).toBe(WIN)
    expect(heroes.xp(idOf(BOB), 'sword')).toBe(0)
    expect(db.prepare('SELECT xp FROM raids WHERE id = ?').get(started.raidId)).toEqual({ xp: WIN })
  })

  test('en perdant : un raid terminé après plus de 10 secondes rapporte 10', async () => {
    const castle = await publish()
    const started = await start(castle)
    const idle = { version: REPLAY_VERSION, hero: 'sword', seed: started.seed, inputs: [] }
    const done = json(await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: idle }))
    expect(done.result.status).toBe('timeout')
    expect(done.settlement.xp.gained).toBe(LOSS)
    expect(heroes.xp(idOf(BOB), 'sword')).toBe(LOSS)
  })

  test('mourir avant 10 secondes sans rien vaincre ne rapporte rien', async () => {
    const castle = await publish(withLethalSpawn(), undefined)
    const started = await start(castle)
    const rush = playLikeClient(roomOf(started.plan), started.seed, () => ({ mx: 0, my: 0, attack: false }), 'sword')
    const report = runRaidReport(roomOf(started.plan), rush.replay)
    const expected = raidExperience({ status: report.result.status, ticks: report.result.ticks, kills: report.kills })
    const done = json(await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: rush.replay }))
    expect(done.settlement.xp.gained).toBe(expected)
  })

  test('les ennemis vaincus comptent : l’expérience est celle du rejeu du serveur, pas celle que le client annonce', async () => {
    setCastleLevel(ALICE, 10) // le mage blanc de la garnison demande le niveau 2
    const plan = garrison()
    const validation = validateCastle(plan)
    if (!validation.ok) throw new Error('plan invalide')
    const castle = await publish(plan, playBot(validation.room, 1).replay)
    const started = await start(castle)
    const bot = playBot(roomOf(started.plan), started.seed, 'sword')
    const report = runRaidReport(roomOf(started.plan), bot.replay)
    expect(Object.values(report.kills).reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
    const done = json(await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: bot.replay, claimed: { ...bot.result, hp: 1 } }))
    expect(done.settlement.xp.gained).toBe(raidExperience({ status: report.result.status, ticks: report.result.ticks, kills: report.kills }))
    // Les ennemis vaincus s'ajoutent au gain de la victoire ou de la défaite.
    const withoutKills = raidExperience({ status: report.result.status, ticks: report.result.ticks, kills: { ...report.kills, soldier: 0, bowman: 0, priest: 0 } })
    expect(done.settlement.xp.gained).toBeGreaterThanOrEqual(withoutKills + KILL_XP.soldier)
  })

  test('un raid abandonné ou expiré ne rapporte rien', async () => {
    const castle = await publish()
    await start(castle)
    await start(castle) // lancer un autre raid abandonne le premier
    expect(db.prepare('SELECT COUNT(*) AS n FROM hero_xp').get()).toEqual({ n: 0 })
    expect(db.prepare("SELECT COUNT(*) AS n FROM raids WHERE status = 'abandoned' AND xp = 0").get()).toEqual({ n: 1 })
  })

  test('une montée de niveau est annoncée : niveau avant et après', async () => {
    const castle = await publish()
    heroes.addXp(idOf(BOB), 'sword', 20)
    const started = await start(castle)
    const played = playLikeClient(roomOf(started.plan), started.seed, go, 'sword')
    const done = json(await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay }))
    expect(done.settlement.xp).toMatchObject({ gained: WIN, total: 20 + WIN, levelBefore: 1, level: 2 })
  })

  test('plafonné par le château : l’expérience monte, le niveau reste', async () => {
    const castle = await publish()
    heroes.addXp(idOf(BOB), 'sword', 280) // niveau 5 pile, le plafond du château de niveau 1
    const started = await start(castle)
    const played = playLikeClient(roomOf(started.plan), started.seed, go, 'sword')
    const done = json(await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay }))
    expect(done.settlement.xp).toMatchObject({ gained: WIN, total: 280 + WIN, levelBefore: 5, level: 5 })
    expect(json(await call(BOB, 'GET', '/api/profile')).heroes.sword).toMatchObject({ level: 5, blocked: false })
  })

  test('terminer deux fois le même raid ne donne pas deux fois l’expérience', async () => {
    const castle = await publish()
    const started = await start(castle)
    const played = playLikeClient(roomOf(started.plan), started.seed, go, 'sword')
    await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay })
    const again = await call(BOB, 'POST', `/api/raids/${started.raidId}/finish`, { replay: played.replay })
    expect(again.statusCode).toBe(409)
    expect(heroes.xp(idOf(BOB), 'sword')).toBe(WIN)
  })
})

// Château dont le départ est entouré de pointes : le héros immobile n'y survit pas longtemps (pas 10 secondes).
function withLethalSpawn(): CastlePlan {
  return castleWithObstacles()
}

function garrison(): CastlePlan {
  return {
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
  }
}

test('les succès du raid validé sont attribués au bon joueur et le visionnage au défenseur', async () => {
  const started = await start(await publish())
  const played = playLikeClient(roomOf(started.plan), started.seed, go)
  await call(BOB, 'POST', '/api/raids/' + started.raidId + '/finish', { replay: played.replay })
  const attacker = json(await call(BOB, 'GET', '/api/profile')).achievements
  expect(attacker['wins-1'].value).toBe(1)
  expect(attacker['basic-1'].value).toBe(1)
  expect(attacker['classes-3'].value).toBe(1)
  const watched = '/api/raids/' + started.raidId + '/watched'
  expect((await call(BOB, 'POST', watched)).statusCode).toBe(404)
  const defender = json(await call(ALICE, 'POST', watched)).achievements
  expect(defender['watched-1'].value).toBe(1)
  expect(defender['wins-1'].value).toBe(0)
})
