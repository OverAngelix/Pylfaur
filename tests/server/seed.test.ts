import { describe, expect, test } from 'vitest'
import { CASTLE_VERSION, HERO_IDS, PLAYABLE_LIMITS, levelDef, playStyled, MAX_LEVEL, limitsForLevel, treasureCapOf, GRAND_CASTLE_VERSION, MODULAR_SLOTS, occupiedSlots, DOOR_CLOSE_COST, GUARDIANS, GUARDIAN_KINDS, RAID_MAX_TICKS, TRAPS, TRAP_KINDS, castleCost, planCost, playBot, runRaid, validateCastle } from '@pylfaur/sim'
import { buildApp } from '../../server/src/app.ts'
import { AccountStore } from '../../server/src/accounts.ts'
import { openDatabase } from '../../server/src/db.ts'
import { hashPassword } from '../../server/src/passwords.ts'
import { botVictory, seedDatabase } from '../../server/src/seed-core.ts'
import { OWNER_PLAN, OWNER_STATE, OWNER_USERNAME, TESTERS } from '../../server/src/seed-data.ts'
import { usernameProblem } from '../../server/src/usernames.ts'
import { bearer } from './castle-helpers.ts'

const PASSWORD = 'mot-de-passe-de-test'
const json = (res: { json: () => unknown }) => res.json() as Record<string, any>
const count = (db: ReturnType<typeof openDatabase>, table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n

describe('données des faux joueurs', () => {
  test('pseudos valables selon les règles, tous différents', () => {
    const names = TESTERS.map((t) => t.username)
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length)
    for (const name of [...names, OWNER_USERNAME]) expect(usernameProblem(name), name).toBeNull()
  })

  test.each(TESTERS.map((t) => [t.username, t] as const))('%s : château valide, dans le budget, gagnable, différent des autres', (_name, tester) => {
    const validation = validateCastle(tester.plan, limitsForLevel(tester.level))
    expect(validation.ok, JSON.stringify(validation.errors)).toBe(true)
    if (!validation.ok) return
    expect(validation.cost).toBeLessThanOrEqual(levelDef(tester.level).budget)
    if (tester.hard) return
    for (const seed of [1, 2, 3]) {
      const raid = botVictory(validation.room, seed)
      expect(raid, `graine ${seed}`).not.toBeNull()
      expect(raid!.result.ticks).toBeLessThan(RAID_MAX_TICKS)
    }
    expect(TESTERS.filter((t) => t.plan.rows.join('') === tester.plan.rows.join(''))).toHaveLength(1)
    expect(tester.trophies).toBeGreaterThanOrEqual(0)
    expect(tester.treasure ?? 0).toBeGreaterThanOrEqual(0)
    expect(tester.treasure ?? 0).toBeLessThanOrEqual(treasureCapOf(tester.level))
  })

  test('un donjon très dur (au moins 100 points) que le robot de preuve ne bat jamais et les robots de classe rarement (35 % au plus)', () => {
    const hard = TESTERS.filter((t) => t.hard)
    expect(hard.length).toBeGreaterThanOrEqual(1)
    for (const t of hard) {
      const v = validateCastle(t.plan, limitsForLevel(t.level))
      if (!v.ok) throw new Error('plan invalide')
      expect(v.cost, t.username).toBeGreaterThanOrEqual(100)
      const seeds = Array.from({ length: 10 }, (_, i) => i + 1)
      for (const seed of seeds) expect(playBot(v.room, seed).result.status, `playBot ${seed}`).not.toBe('won')
      for (const hero of HERO_IDS) {
        const wins = seeds.filter((seed) => playStyled(v.room, seed, hero, 'fight').result.status === 'won').length
        expect(wins / seeds.length, hero).toBeLessThanOrEqual(0.35)
      }
    }
  }, 60_000)

  test('chacun a des pièges ou des barricades (pas de château vide)', () => {
    for (const t of TESTERS) expect(castleCost(t.plan.rows), t.username).toBeGreaterThan(0)
  })

  test('les faux châteaux montrent tous les types de pièges, pour les essayer dans le jeu', () => {
    const used = new Set(TESTERS.flatMap((t) => t.plan.rows.join('').split('')))
    for (const kind of TRAP_KINDS) expect(used.has(TRAPS[kind].char), kind).toBe(true)
  })

  test('tous les châteaux sont en version 6, de formes variées, dont un avec une porte fermée', () => {
    for (const t of TESTERS) {
      expect(t.plan.version, t.username).toBe(GRAND_CASTLE_VERSION)
      expect(t.plan.rooms, t.username).toHaveLength(MODULAR_SLOTS)
    }
    const counts = new Set(TESTERS.map((t) => occupiedSlots(t.plan.rooms as never).length))
    expect(counts.size).toBeGreaterThanOrEqual(4) // deux salles, trois, quatre, cinq, sept…
    expect(TESTERS.some((t) => t.plan.rooms!.some((room) => room === null))).toBe(true)
    expect(TESTERS.some((t) => planCost(t.plan) > castleCost(t.plan.rows) + DOOR_CLOSE_COST - 1)).toBe(true)
  })

  test.each(TESTERS.map((t) => [t.username, t] as const))('%s : niveau %#, le plus petit qui permet son château', (_name, tester) => {
    expect(tester.level).toBeGreaterThanOrEqual(1)
    expect(tester.level).toBeLessThanOrEqual(MAX_LEVEL)
    expect(validateCastle(tester.plan, limitsForLevel(tester.level)).ok).toBe(true)
    if (tester.level > 1) expect(validateCastle(tester.plan, limitsForLevel(tester.level - 1)).ok, 'un niveau de moins ne suffit pas').toBe(false)
  })

  test('les châteaux occupent au moins les trois quarts du budget de leur niveau, sauf le premier', () => {
    for (const t of TESTERS.slice(1)) expect(castleCost(t.plan.rows) + 40, t.username).toBeGreaterThanOrEqual(levelDef(t.level).budget * 0.75)
  })

  test('les faux joueurs couvrent plusieurs niveaux, du 1 au 10', () => {
    const levels = new Set(TESTERS.map((t) => t.level))
    expect(Math.min(...levels)).toBeLessThanOrEqual(2)
    expect(Math.max(...levels)).toBeGreaterThanOrEqual(8)
    expect(levels.size).toBeGreaterThanOrEqual(5)
  })

  test('le château du propriétaire : huit salles en anneau, valide et dans le budget de son niveau', () => {
    expect(OWNER_PLAN.version).toBe(GRAND_CASTLE_VERSION)
    expect(occupiedSlots(OWNER_PLAN.rooms as never)).toHaveLength(8)
    const validation = validateCastle(OWNER_PLAN, limitsForLevel(OWNER_STATE.level))
    expect(validation.ok, JSON.stringify(validation.errors)).toBe(true)
    expect(validateCastle(OWNER_PLAN, limitsForLevel(2)).ok, 'huit salles : il faut le niveau 3').toBe(false)
  })

  test('et tous les types de gardiens', () => {
    const used = new Set(TESTERS.flatMap((t) => t.plan.rows.join('').split('')))
    for (const kind of GUARDIAN_KINDS) expect(used.has(GUARDIANS[kind].char), kind).toBe(true)
  })
})

describe('seedDatabase', () => {
  test('sur une base vide : crée les faux joueurs avec leur château, leur état de départ et un bouclier pour l’un d’eux', async () => {
    const db = openDatabase(':memory:')
    const now = () => new Date(Date.UTC(2026, 5, 1, 12))
    const report = await seedDatabase(db, { password: PASSWORD, now })
    expect(report.created).toEqual(TESTERS.map((t) => t.username))
    expect(count(db, 'accounts')).toBe(TESTERS.length)
    expect(count(db, 'castles')).toBe(TESTERS.length)
    for (const t of TESTERS) {
      const row = db
        .prepare('SELECT a.trophies, a.gold, c.treasure, c.shield_until, c.cost FROM accounts a JOIN castles c ON c.owner_id = a.id WHERE a.username = ?')
        .get(t.username) as Record<string, any>
      expect(row, t.username).toMatchObject({ trophies: t.trophies, gold: t.gold, treasure: t.treasure ?? treasureCapOf(t.level) })
      expect(row.shield_until, t.username).toBe(t.shieldHours === undefined ? null : new Date(now().getTime() + t.shieldHours * 3_600_000).toISOString())
    }
    expect(TESTERS.some((t) => t.shieldHours !== undefined)).toBe(true)
    db.close()
  })

  test('la preuve enregistrée gagne bien le château publié', async () => {
    const db = openDatabase(':memory:')
    await seedDatabase(db, { password: PASSWORD })
    const hard = new Set(TESTERS.filter((t) => t.hard).map((t) => t.username))
    const rows = db.prepare('SELECT c.plan, c.proof, a.username FROM castles c JOIN accounts a ON a.id = c.owner_id').all() as { plan: string; proof: string; username: string }[]
    for (const row of rows) {
      if (hard.has(row.username)) continue // donjon imbattable : preuve vide
      const validation = validateCastle(JSON.parse(row.plan), PLAYABLE_LIMITS)
      if (!validation.ok) throw new Error('plan invalide')
      expect(runRaid(validation.room, JSON.parse(row.proof)).status).toBe('won')
    }
    db.close()
  })

  test('les faux joueurs se connectent avec le mot de passe de test, et leur château est dans la liste', async () => {
    const db = openDatabase(':memory:')
    await seedDatabase(db, { password: PASSWORD })
    const app = buildApp({ db })
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'Gaspard_Fer', password: PASSWORD } })
    expect(login.statusCode).toBe(200)
    const list = await app.inject({ method: 'GET', url: '/api/castles', headers: bearer(json(login).token) })
    const castles = json(list).castles as { owner: { username: string }; available: boolean }[]
    // 5 autres châteaux, dont celui de Roland sous bouclier : grisé mais présent
    expect(castles).toHaveLength(TESTERS.length - 1)
    expect(castles.find((c) => c.owner.username === 'Roland_Acier')?.available).toBe(false)
    expect(castles.filter((c) => c.available)).toHaveLength(TESTERS.length - 2)
    await app.close()
  })

  test('relancer ne duplique rien, rafraîchit les châteaux et ne remet pas à plat leur progression', async () => {
    const db = openDatabase(':memory:')
    await seedDatabase(db, { password: PASSWORD })
    db.prepare("UPDATE accounts SET trophies = 999, gold = 5 WHERE username = 'Bram_Sylve'").run()
    db.prepare("UPDATE castles SET treasure = 10 WHERE owner_id = (SELECT id FROM accounts WHERE username = 'Bram_Sylve')").run()
    const report = await seedDatabase(db, { password: PASSWORD })
    expect(report.created).toEqual([])
    expect(report.refreshed).toEqual(TESTERS.map((t) => t.username))
    expect(count(db, 'accounts')).toBe(TESTERS.length)
    expect(count(db, 'castles')).toBe(TESTERS.length)
    expect(db.prepare("SELECT trophies, gold FROM accounts WHERE username = 'Bram_Sylve'").get()).toEqual({ trophies: 999, gold: 5 })
    expect(db.prepare("SELECT treasure FROM castles WHERE owner_id = (SELECT id FROM accounts WHERE username = 'Bram_Sylve')").get()).toEqual({ treasure: 10 })
    db.close()
  })

  test('sans remise à zéro, le reste de la base est intact : compte du propriétaire et son château', async () => {
    const db = openDatabase(':memory:')
    const accounts = new AccountStore(db)
    const owner = accounts.create(OWNER_USERNAME, await hashPassword('mon-mot-de-passe'))
    db.prepare("INSERT INTO castles (id, owner_id, plan, cost, proof, created_at, updated_at) VALUES ('mine', ?, '{}', 0, '{}', 't', 't')").run(owner.id)
    await seedDatabase(db, { password: PASSWORD })
    expect(db.prepare('SELECT id FROM castles WHERE owner_id = ?').all(owner.id)).toEqual([{ id: 'mine' }])
    expect(count(db, 'accounts')).toBe(TESTERS.length + 1)
    db.close()
  })

  describe('remise à zéro', () => {
    test('vide la base, garde le mot de passe d’OverAngelix, lui donne son château neuf en version 6, recrée les faux joueurs', async () => {
      const db = openDatabase(':memory:')
      const accounts = new AccountStore(db)
      const ownerHash = await hashPassword('mon-mot-de-passe')
      const owner = accounts.create(OWNER_USERNAME, ownerHash)
      const other = accounts.create('AutreJoueur', await hashPassword('x'.repeat(10)))
      db.prepare("INSERT INTO castles (id, owner_id, plan, cost, proof, created_at, updated_at) VALUES ('old', ?, '{}', 0, '{}', 't', 't')").run(owner.id)
      accounts.createSession(owner.id)
      accounts.recordFailure('AutreJoueur')
      // Les tables ajoutées par les migrations (succès) pointent aussi vers les comptes : la remise à zéro doit les vider.
      db.prepare("INSERT INTO achievement_facts (account_id, metric, detail) VALUES (?, 'raids', 'x')").run(other.id)
      db.prepare("INSERT INTO achievement_claims (account_id, achievement) VALUES (?, 'premier-raid')").run(owner.id)
      db.prepare(
        "INSERT INTO raids (id, attacker_id, defender_id, castle_id, seed, plan, status, started_at, expires_at) VALUES ('r', ?, ?, 'old', 1, '{}', 'started', 't', 't')",
      ).run(other.id, owner.id)

      const report = await seedDatabase(db, { reset: true, password: PASSWORD })

      expect(report.ownerPasswordKept).toBe(true)
      for (const table of ['raids', 'sessions', 'login_failures', 'achievement_facts', 'achievement_claims']) expect(count(db, table), table).toBe(0)
      expect(db.prepare('SELECT id FROM accounts WHERE username = ?').get('AutreJoueur')).toBeUndefined()
      const fresh = accounts.findByUsername(OWNER_USERNAME)
      if (!fresh) throw new Error('OverAngelix aurait dû être recréé')
      expect(fresh.passwordHash).toBe(ownerHash)
      expect(db.prepare('SELECT COUNT(*) AS n FROM castles WHERE owner_id = ?').get(fresh.id)).toEqual({ n: 1 })
      expect(db.prepare('SELECT trophies, gold, level FROM accounts WHERE id = ?').get(fresh.id)).toEqual({
        trophies: 100, gold: OWNER_STATE.gold, level: OWNER_STATE.level,
      })
      expect(db.prepare('SELECT wood, stone FROM workshops WHERE account_id = ?').get(fresh.id)).toEqual({ wood: OWNER_STATE.wood, stone: OWNER_STATE.stone })
      expect(db.prepare('SELECT hero, xp FROM hero_xp WHERE account_id = ? ORDER BY hero').all(fresh.id)).toEqual([
        { hero: 'archer', xp: OWNER_STATE.heroXp.archer },
        { hero: 'mage', xp: OWNER_STATE.heroXp.mage },
        { hero: 'sword', xp: OWNER_STATE.heroXp.sword },
      ])
      // Le château neuf a le trésor plein de son niveau (celui du niveau du compte).
      expect(db.prepare('SELECT treasure FROM castles WHERE owner_id = ?').get(fresh.id)).toEqual({ treasure: treasureCapOf(OWNER_STATE.level) })
      expect(count(db, 'accounts')).toBe(TESTERS.length + 1)
      expect(count(db, 'castles')).toBe(TESTERS.length + 1)
      db.close()
    })

    test('sans compte propriétaire à conserver : il est créé avec le mot de passe de test et son château', async () => {
      const db = openDatabase(':memory:')
      const report = await seedDatabase(db, { reset: true, password: PASSWORD })
      expect(report.ownerPasswordKept).toBe(false)
      const app = buildApp({ db })
      const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: OWNER_USERNAME, password: PASSWORD } })
      expect(login.statusCode).toBe(200)
      const mine = await app.inject({ method: 'GET', url: '/api/castles/mine', headers: bearer(json(login).token) })
      expect(mine.statusCode).toBe(200)
      expect(json(mine).plan).toEqual(OWNER_PLAN)
      await app.close()
    })

    test('le propriétaire peut ensuite publier son château et piller les faux joueurs', async () => {
      const db = openDatabase(':memory:')
      await seedDatabase(db, { reset: true, password: PASSWORD })
      const app = buildApp({ db })
      const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: OWNER_USERNAME, password: PASSWORD } })
      const token = json(login).token as string
      const list = json(await app.inject({ method: 'GET', url: '/api/castles', headers: bearer(token) })).castles as { id: string; available: boolean }[]
      const target = list.find((c) => c.available)
      expect(target).toBeDefined()
      const start = await app.inject({ method: 'POST', url: '/api/raids/start', headers: bearer(token), payload: { castleId: target?.id } })
      expect(start.statusCode).toBe(201)
      await app.close()
    })

    test('une sauvegarde est écrite avant de vider (VACUUM INTO) et contient l’ancienne base', async () => {
      const { mkdtempSync, rmSync, existsSync } = await import('node:fs')
      const { tmpdir } = await import('node:os')
      const { join } = await import('node:path')
      const { DatabaseSync } = await import('node:sqlite')
      const dir = mkdtempSync(join(tmpdir(), 'pylfaur-seed-'))
      try {
        const db = openDatabase(join(dir, 'game.db'))
        new AccountStore(db).create('AncienJoueur', await hashPassword('x'.repeat(10)))
        const backupPath = join(dir, 'sauvegarde.db')
        const report = await seedDatabase(db, { reset: true, password: PASSWORD, backupPath })
        expect(report.backup).toBe(backupPath)
        expect(existsSync(backupPath)).toBe(true)
        const backup = new DatabaseSync(backupPath)
        expect(backup.prepare("SELECT COUNT(*) AS n FROM accounts WHERE username = 'AncienJoueur'").get()).toEqual({ n: 1 })
        backup.close()
        expect(db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE username = 'AncienJoueur'").get()).toEqual({ n: 0 })
        db.close()
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})
