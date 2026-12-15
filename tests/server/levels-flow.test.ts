import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { CASTLE_LEVELS, emptyModularCastle, limitsForLevel, playBot, treasureCapOf, validateCastle } from '@pylfaur/sim'
import type { CastlePlan, RoomSlot } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, bearer, diagonalProof, registerAccount, roomOf } from './castle-helpers.ts'

const HOUR = 3_600_000
let clock = Date.UTC(2026, 5, 1, 12)
let db: ReturnType<typeof openDatabase>
let app: ReturnType<typeof buildApp>
const tokens: Record<string, string> = {}
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>

beforeEach(async () => {
  clock = Date.UTC(2026, 5, 1, 12)
  db = openDatabase(':memory:')
  app = buildApp({ db, now: () => new Date(clock) })
  for (const name of [ALICE, BOB]) tokens[name] = await registerAccount(app, name)
})
afterEach(() => app.close())

const call = (who: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: bearer(tokens[who] as string), payload: payload as object })
const profile = async (who: string) => json(await call(who, 'GET', '/api/profile'))
const setAccount = (who: string, fields: Record<string, number>) => {
  const sets = Object.keys(fields).map((k) => `${k} = ?`).join(', ')
  db.prepare(`UPDATE accounts SET ${sets} WHERE username = ?`).run(...Object.values(fields), who)
}
const row = (who: string) => db.prepare('SELECT gold, level FROM accounts WHERE username = ?').get(who) as { gold: number; level: number }
// L'Atelier d'un compte : sa ligne se crée à la première lecture (ici, tout de suite), puis on pose les valeurs voulues.
const setShop = (who: string, fields: Record<string, number>) => {
  const id = (db.prepare('SELECT id FROM accounts WHERE username = ?').get(who) as { id: string }).id
  const at = new Date(clock).toISOString()
  db.prepare('INSERT OR IGNORE INTO workshops (account_id, mine_at, wood_at) VALUES (?, ?, ?)').run(id, at, at)
  const sets = Object.keys(fields).map((k) => `${k} = ?`).join(', ')
  db.prepare(`UPDATE workshops SET ${sets} WHERE account_id = ?`).run(...Object.values(fields), id)
}
const shop = (who: string) =>
  db.prepare('SELECT w.wood, w.stone FROM workshops w JOIN accounts a ON a.id = w.account_id WHERE a.username = ?').get(who) as { wood: number; stone: number }

async function publish(who: string, plan: CastlePlan = emptyModularCastle()) {
  const v = validateCastle(plan)
  if (!v.ok) throw new Error(JSON.stringify(v.errors))
  return call(who, 'POST', '/api/castles', { plan, proof: playBot(v.room, 1).replay })
}

describe('profil et niveau', () => {
  test('un nouveau compte : niveau 1, ce qu’il permet et ce que le niveau 2 apporte', async () => {
    const p = await profile(ALICE)
    expect(p).toMatchObject({ level: 1, gold: 0, wood: 0, stone: 0, trophies: 100, castle: null })
    expect(p.limits).toMatchObject({ rooms: 6, budget: 250, treasureCap: 1000 })
    expect(p.limits.unlocked).toEqual(['1', '2', 'B', 'F', 'G', '^'])
    expect(p.next).toEqual({
      level: 2, gold: 600, wood: 40, stone: 70, rooms: 6, budget: 290, treasureCap: 1000,
      newContent: [{ kind: 'mine', name: 'Mine' }, { kind: 'priest', name: 'Mage blanc' }],
    })
  })

  test('au niveau maximum : pas de niveau suivant', async () => {
    setAccount(ALICE, { level: 10 })
    const p = await profile(ALICE)
    expect(p.next).toBeNull()
    expect(p.limits).toMatchObject({ rooms: 16, budget: 800, treasureCap: 15000 })
    expect(p.workshop).toMatchObject({ maxMiners: 12, maxLumberjacks: 11 })
  })

  test('l’Atelier produit seul : 6 bois et 4 cases de mine (2 pierres chacune) par heure, sans rien écrire à la lecture', async () => {
    expect(await profile(ALICE)).toMatchObject({ wood: 0, stone: 0 })
    clock += 5 * HOUR
    const p = await profile(ALICE)
    expect(p).toMatchObject({ wood: 30, stone: 40 })
    expect(p.workshop.mine).toMatchObject({ depth: 1, cells: 36, dug: 20, stonePerCell: 2, status: 'digging', descentCost: 100 })
    expect(shop(ALICE)).toEqual({ wood: 0, stone: 0 })
  })

  test('l’entrepôt limite les gains hors ligne, et la grille finie attend la descente', async () => {
    clock += 100 * HOUR
    const p = await profile(ALICE)
    expect(p.wood).toBe(400)
    expect(p.stone).toBe(72)
    expect(p.workshop.mine.status).toBe('finished')
    expect(p.workshop.warehouse).toMatchObject({ level: 1, cap: 400, nextCap: 800, price: 300 })
  })
})

describe('améliorer le château', () => {
  test('refusé sans assez d’or, puis sans assez de bois, puis de pierre, avec le montant nécessaire', async () => {
    let res = await call(ALICE, 'POST', '/api/castle/upgrade')
    expect(res.statusCode).toBe(409)
    expect(json(res)).toMatchObject({ code: 'not-enough-gold', needed: 600 })
    expect(json(res).error).toContain('600')
    setAccount(ALICE, { gold: 600 })
    res = await call(ALICE, 'POST', '/api/castle/upgrade')
    expect(json(res)).toMatchObject({ code: 'not-enough-wood', needed: 40 })
    setShop(ALICE, { wood: 40 })
    res = await call(ALICE, 'POST', '/api/castle/upgrade')
    expect(json(res)).toMatchObject({ code: 'not-enough-stone', needed: 70 })
    expect(row(ALICE)).toMatchObject({ level: 1, gold: 600 })
  })

  test('réussi : or, bois et pierre débités, niveau 2, profil renvoyé avec les prix du niveau 3', async () => {
    setAccount(ALICE, { gold: 700 })
    setShop(ALICE, { wood: 45, stone: 75 })
    const res = await call(ALICE, 'POST', '/api/castle/upgrade')
    expect(res.statusCode).toBe(200)
    expect(json(res)).toMatchObject({ level: 2, gold: 100, wood: 5, stone: 5 })
    expect(json(res).next).toMatchObject({ level: 3, gold: 1000, wood: 90, stone: 130, rooms: 8, budget: 340, treasureCap: 3000 })
    expect(row(ALICE)).toMatchObject({ level: 2, gold: 100 })
    expect(shop(ALICE)).toEqual({ wood: 5, stone: 5 })
  })

  test('ce que l’Atelier a produit depuis la dernière visite compte dans le prix', async () => {
    setAccount(ALICE, { gold: 600 })
    await profile(ALICE)
    clock += 10 * HOUR // 60 bois et la première grille entière (72 pierres)
    expect((await call(ALICE, 'POST', '/api/castle/upgrade')).statusCode).toBe(200)
    expect(row(ALICE)).toMatchObject({ level: 2, gold: 0 })
    expect(shop(ALICE)).toEqual({ wood: 20, stone: 2 })
  })

  test('au niveau maximum : 409', async () => {
    setAccount(ALICE, { level: 10, gold: 999_999 })
    const res = await call(ALICE, 'POST', '/api/castle/upgrade')
    expect(res.statusCode).toBe(409)
    expect(json(res).code).toBe('max-level')
    expect(row(ALICE).level).toBe(10)
  })

  test('deux demandes en même temps ne montent qu’une fois', async () => {
    setAccount(ALICE, { gold: 600 })
    setShop(ALICE, { wood: 40, stone: 70 })
    const answers = await Promise.all([call(ALICE, 'POST', '/api/castle/upgrade'), call(ALICE, 'POST', '/api/castle/upgrade')])
    expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 409])
    expect(row(ALICE)).toMatchObject({ level: 2, gold: 0 })
    expect(shop(ALICE)).toEqual({ wood: 0, stone: 0 })
  })

  test('on peut enchaîner les niveaux tant qu’on a de quoi payer ; la table est suivie à la lettre', async () => {
    const total = CASTLE_LEVELS.slice(1).reduce(
      (sum, l) => ({ gold: sum.gold + l.upgrade!.gold, wood: sum.wood + l.upgrade!.wood, stone: sum.stone + l.upgrade!.stone }),
      { gold: 0, wood: 0, stone: 0 },
    )
    setAccount(ALICE, { gold: total.gold })
    // Un stock plus grand que l'entrepôt n'est pas rogné : bois et pierre restent entiers.
    setShop(ALICE, { wood: total.wood, stone: total.stone })
    for (let level = 2; level <= 10; level++) {
      const res = await call(ALICE, 'POST', '/api/castle/upgrade')
      expect(res.statusCode, `niveau ${level}`).toBe(200)
      expect(json(res).level).toBe(level)
    }
    expect(row(ALICE)).toMatchObject({ level: 10, gold: 0 })
    expect(shop(ALICE)).toEqual({ wood: 0, stone: 0 })
  })

  test('exige un compte (401)', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/castle/upgrade' })).statusCode).toBe(401)
  })

  test('le trésor est mis à jour avec l’ancien plafond avant que le nouveau s’applique (pas de revenu rétroactif)', async () => {
    setAccount(ALICE, { level: 2, gold: 1000 })
    setShop(ALICE, { wood: 90, stone: 130 })
    expect((await publish(ALICE)).statusCode).toBe(201)
    expect((await profile(ALICE)).castle).toMatchObject({ treasure: 1000, treasureCap: 1000 })
    clock += 100 * HOUR // le trésor est resté plein tout ce temps
    expect((await call(ALICE, 'POST', '/api/castle/upgrade')).statusCode).toBe(200)
    expect((await profile(ALICE)).castle).toMatchObject({ treasure: 1000, treasureCap: 3000 })
    clock += HOUR
    expect((await profile(ALICE)).castle.treasure).toBe(1300) // 10 % du nouveau plafond par heure
  })
})

describe('publication selon le niveau', () => {
  const rooms = (count: number): RoomSlot[] => Array.from({ length: 12 }, (_, i) => (i < count ? 'square' : null))
  const post = async (who: string, plan: CastlePlan) => call(who, 'POST', '/api/castles', { plan, proof: diagonalProof() })

  test('trop de salles pour le niveau : refusé, accepté une fois le niveau atteint', async () => {
    const res = await post(ALICE, emptyModularCastle(rooms(7)))
    expect(res.statusCode).toBe(400)
    expect(json(res).errors.map((e: { code: string }) => e.code)).toEqual(['rooms'])
    expect(json(res).error).toContain('6 salles')
    setAccount(ALICE, { level: 3 })
    expect((await publish(ALICE, emptyModularCastle(rooms(7)))).statusCode).toBe(201)
  })

  test('un contenu verrouillé : refusé avec son nom et son niveau', async () => {
    const plan = emptyModularCastle()
    plan.rows[3] = plan.rows[3]!.slice(0, 4) + 'X' + plan.rows[3]!.slice(5)
    const res = await post(ALICE, plan)
    expect(json(res).errors.map((e: { code: string }) => e.code)).toEqual(['locked'])
    expect(json(res).error).toBe('Contenu verrouillé : Mine (niveau 2).')
    setAccount(ALICE, { level: 2 })
    expect((await publish(ALICE, plan)).statusCode).toBe(201)
  })

  test('budget du niveau : 250 au niveau 1, 290 au niveau 2', async () => {
    const plan = emptyModularCastle()
    // 45 pointes (270 points) dans les salles du haut et du bas, colonnes 2 à 6 et 9 à 12.
    const spiked: CastlePlan = { ...plan, rows: plan.rows.map((r, y) => (y >= 1 && y <= 5 ? r.slice(0, 2) + '^'.repeat(5) + r.slice(7, 9) + '^'.repeat(4) + r.slice(13) : r)) }
    expect(json(await post(ALICE, spiked)).errors.map((e: { code: string }) => e.code)).toContain('budget')
    setAccount(ALICE, { level: 2 })
    // 270 points tiennent dans le budget du niveau 2 ; la preuve fausse est refusée plus loin, pas pour le budget
    const res = await post(ALICE, spiked)
    expect(json(res).errors ?? []).toEqual([])
  })

  test('un château publié reste jouable et l’éditeur lit ses limites dans le profil', async () => {
    expect((await publish(ALICE)).statusCode).toBe(201)
    const p = await profile(ALICE)
    expect(validateCastle((json(await call(ALICE, 'GET', '/api/castles/mine'))).plan, { ...limitsForLevel(1), unlocked: new Set(p.limits.unlocked) }).ok).toBe(true)
  })

  test('un château riche (plus de 60 points) de niveau 5 se publie, puis un autre joueur peut le piller', async () => {
    setAccount(ALICE, { level: 5 })
    const base = emptyModularCastle()
    // Quatorze pointes en haut des salles, hors du chemin : 84 points.
    const rows = base.rows.map((r, y) => (y === 1 ? r.slice(0, 1) + '^'.repeat(7) + r.slice(8, 9) + '^'.repeat(7) + r.slice(16) : r))
    const plan: CastlePlan = { ...base, rows }
    const v = validateCastle(plan, limitsForLevel(5))
    if (!v.ok) throw new Error(JSON.stringify(v.errors))
    expect(v.cost).toBeGreaterThan(60)
    expect((await call(ALICE, 'POST', '/api/castles', { plan, proof: playBot(v.room, 1).replay })).statusCode).toBe(201)
    const started = await call(BOB, 'POST', '/api/raids/start', { castleId: json(await call(ALICE, 'GET', '/api/castles/mine')).id })
    expect(started.statusCode).toBe(201)
    const room = roomOf(json(started).plan)
    const bot = playBot(room, json(started).seed)
    const done = await call(BOB, 'POST', `/api/raids/${json(started).raidId}/finish`, { replay: bot.replay, claimed: bot.result })
    expect(done.statusCode).toBe(200)
    expect(json(done).match).toBe(true)
  })

  test('un château neuf a le trésor plein de son niveau', async () => {
    setAccount(ALICE, { level: 5 })
    await publish(ALICE)
    expect((await profile(ALICE)).castle).toMatchObject({ treasure: treasureCapOf(5), treasureCap: 6000 })
  })
})

describe('raids, butin et bois ou pierre', () => {
  async function raid(attacker: string, castleId: string) {
    const started = json(await call(attacker, 'POST', '/api/raids/start', { castleId }))
    const bot = playBot(roomOf(started.plan), started.seed)
    return json(await call(attacker, 'POST', `/api/raids/${started.raidId}/finish`, { replay: bot.replay, claimed: bot.result }))
  }
  const castleIdOf = async (who: string) => (json(await call(who, 'GET', '/api/castles/mine')) as { id: string }).id

  test('piller un château de niveau 3 : butin jusqu’à 20 % de son plafond, 5 + niveau en bois et pierre', async () => {
    setAccount(BOB, { level: 3 })
    expect((await publish(BOB)).statusCode).toBe(201)
    const done = await raid(ALICE, await castleIdOf(BOB))
    expect(done.match).toBe(true)
    expect(done.settlement).toMatchObject({ loot: 600, wood: 4, stone: 4, gold: 600 })
    expect(row(ALICE)).toMatchObject({ gold: 600 })
    expect(shop(ALICE)).toEqual({ wood: 4, stone: 4 })
    expect((await profile(BOB)).castle).toMatchObject({ treasure: 2400, treasureCap: 3000 })
  })

  test('un raid perdu ne rapporte ni bois ni pierre', async () => {
    expect((await publish(BOB)).statusCode).toBe(201)
    const started = json(await call(ALICE, 'POST', '/api/raids/start', { castleId: await castleIdOf(BOB) }))
    const done = json(await call(ALICE, 'POST', `/api/raids/${started.raidId}/finish`, { replay: { version: 2, hero: started.hero, seed: started.seed, inputs: [] } }))
    expect(done.settlement.loot).toBe(0)
    expect(done.settlement).toMatchObject({ wood: 0, stone: 0 })
  })

  test('ce que l’Atelier a déjà produit s’ajoute au butin', async () => {
    expect((await publish(BOB)).statusCode).toBe(201)
    await profile(ALICE)
    clock += 10 * HOUR // 60 bois et la première grille entière (72 pierres)
    const done = await raid(ALICE, await castleIdOf(BOB))
    expect(done.settlement).toMatchObject({ wood: 3, stone: 3 })
    expect(shop(ALICE)).toEqual({ wood: 63, stone: 75 })
  })

  test('la liste des adversaires affiche leur niveau et classe par niveau proche du mien', async () => {
    for (const name of ['carol', 'dave']) tokens[name] = await registerAccount(app, name)
    setAccount(ALICE, { level: 5 })
    for (const [name, level] of [[BOB, 9], ['carol', 5], ['dave', 2]] as const) {
      setAccount(name, { level })
      expect((await publish(name)).statusCode).toBe(201)
    }
    const castles = json(await call(ALICE, 'GET', '/api/castles')).castles as { owner: { username: string; level: number }; loot: number }[]
    expect(castles.map((c) => [c.owner.username, c.owner.level])).toEqual([['carol', 5], ['dave', 2], [BOB, 9]])
    // Le butin estimé suit le plafond de chaque château : 20 % d'un trésor plein au niveau 9 (15 000) = 3 000.
    expect(castles.map((c) => c.loot)).toEqual([1200, 200, 3000])
  })
})

describe('tutoriel d’accueil', () => {
  test('pas encore vu à la création, puis noté vu pour ce compte seulement', async () => {
    expect((await profile(ALICE)).tutorialSeen).toBe(false)
    const res = await call(ALICE, 'PUT', '/api/profile/tutorial')
    expect(res.statusCode).toBe(200)
    expect((await profile(ALICE)).tutorialSeen).toBe(true)
    expect((await profile(BOB)).tutorialSeen).toBe(false)
  })

  test('exige un compte (401)', async () => {
    expect((await app.inject({ method: 'PUT', url: '/api/profile/tutorial' })).statusCode).toBe(401)
  })
})
