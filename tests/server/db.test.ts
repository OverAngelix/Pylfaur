import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import { MIGRATION_NAMES, SCHEMA_VERSION, describeMigration, migrate, openDatabase } from '../../server/src/db.ts'
import { DatabaseSync } from 'node:sqlite'

const dir = mkdtempSync(join(tmpdir(), 'pylfaur-db-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const version = (db: ReturnType<typeof openDatabase>) => (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version

describe('base de données', () => {
  test('une base neuve est migrée à la dernière version du schéma', () => {
    const db = openDatabase(':memory:')
    expect(version(db)).toBe(SCHEMA_VERSION)
    const columns = (db.prepare('PRAGMA table_info(castles)').all() as { name: string }[]).map((c) => c.name)
    expect(columns).toEqual(['id', 'owner_id', 'plan', 'cost', 'proof', 'created_at', 'updated_at', 'treasure', 'treasure_at', 'shield_until'])
    db.close()
  })

  test('les tables des comptes existent', () => {
    const db = openDatabase(':memory:')
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name)
    expect(tables).toEqual(expect.arrayContaining(['accounts', 'sessions', 'login_failures']))
    db.close()
  })

  test('la migration des comptes supprime les châteaux à propriétaire anonyme', () => {
    const raw = new DatabaseSync(':memory:')
    raw.exec('PRAGMA user_version = 0')
    // base telle qu'elle était avant les comptes : seule la première migration appliquée
    raw.exec(`CREATE TABLE castles (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL UNIQUE, plan TEXT NOT NULL, cost INTEGER NOT NULL, proof TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL); CREATE INDEX castles_updated_at ON castles (updated_at DESC); PRAGMA user_version = 1`)
    raw.prepare("INSERT INTO castles (id, owner_id, plan, cost, proof, created_at, updated_at) VALUES ('a', 'anonyme-1234567890abcd', '{}', 0, '{}', 't', 't')").run()
    expect(migrate(raw)).toMatchObject({ from: 1, applied: ['create-accounts', 'add-economy', 'create-raids', 'add-raid-hero', 'add-account-hero', 'add-levels', 'add-replays', 'add-tutorial-seen'] })
    expect(raw.prepare('SELECT COUNT(*) AS n FROM castles').get()).toEqual({ n: 0 })
    raw.close()
  })

  test('l’économie : colonnes et valeurs par défaut', () => {
    const db = openDatabase(':memory:')
    const accountColumns = (db.prepare('PRAGMA table_info(accounts)').all() as { name: string }[]).map((c) => c.name)
    expect(accountColumns).toEqual(expect.arrayContaining(['gold', 'trophies']))
    db.prepare("INSERT INTO accounts (id, username, password_hash, created_at) VALUES ('x', 'xavier', 'h', 't')").run()
    expect(db.prepare("SELECT gold, trophies FROM accounts WHERE id = 'x'").get()).toEqual({ gold: 0, trophies: 0 })
    db.close()
  })

  test('migrer une base déjà à jour ne change rien', () => {
    const db = openDatabase(':memory:')
    db.prepare("INSERT INTO castles (id, owner_id, plan, cost, proof, created_at, updated_at) VALUES ('a', 'o', '{}', 0, '{}', 't', 't')").run()
    migrate(db)
    migrate(db)
    expect(version(db)).toBe(SCHEMA_VERSION)
    expect(db.prepare('SELECT COUNT(*) AS n FROM castles').get()).toEqual({ n: 1 })
    db.close()
  })

  test('un fichier est créé au premier démarrage et retrouvé ensuite', () => {
    const path = join(dir, 'game.db')
    const first = openDatabase(path)
    first.prepare("INSERT INTO castles (id, owner_id, plan, cost, proof, created_at, updated_at) VALUES ('a', 'o', '{}', 0, '{}', 't', 't')").run()
    first.close()
    const second = openDatabase(path)
    expect(version(second)).toBe(SCHEMA_VERSION)
    expect(second.prepare('SELECT COUNT(*) AS n FROM castles').get()).toEqual({ n: 1 })
    second.close()
  })

  test('un propriétaire ne peut avoir qu’un château (contrainte en base)', () => {
    const db = openDatabase(':memory:')
    db.prepare("INSERT INTO castles (id, owner_id, plan, cost, proof, created_at, updated_at) VALUES ('a', 'o', '{}', 0, '{}', 't', 't')").run()
    expect(() => db.prepare("INSERT INTO castles (id, owner_id, plan, cost, proof, created_at, updated_at) VALUES ('b', 'o', '{}', 0, '{}', 't', 't')").run()).toThrow(/UNIQUE/)
    db.close()
  })

  test('un bilan indique les migrations appliquées, puis rien quand la base est à jour', () => {
    const raw = new DatabaseSync(':memory:')
    expect(migrate(raw)).toEqual({ from: 0, to: SCHEMA_VERSION, applied: [...MIGRATION_NAMES] })
    expect(migrate(raw)).toEqual({ from: SCHEMA_VERSION, to: SCHEMA_VERSION, applied: [] })
    raw.close()
  })

  test('openDatabase transmet le bilan à l’appelant', () => {
    const reports: unknown[] = []
    openDatabase(':memory:', (r) => reports.push(r)).close()
    expect(reports).toEqual([{ from: 0, to: SCHEMA_VERSION, applied: [...MIGRATION_NAMES] }])
  })

  test('les migrations ont des noms uniques', () => {
    expect(new Set(MIGRATION_NAMES).size).toBe(MIGRATION_NAMES.length)
  })

  test('le message de démarrage dit ce qui s’est passé', () => {
    const fresh = { from: 0, to: 1, applied: ['create-castles'] }
    expect(describeMigration('x.db', fresh)).toBe('Base x.db : migration appliquée (v0 → v1) : create-castles')
    expect(describeMigration('x.db', { from: 6, to: 6, applied: [] })).toBe('Base x.db : schéma à jour (v6, dernière migration « add-account-hero »)')
    expect(describeMigration('x.db', { from: 0, to: 2, applied: ['a', 'b'] })).toContain('migrations appliquées (v0 → v2) : a, b')
  })
})
