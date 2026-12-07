import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import { SCHEMA_VERSION, migrate, openDatabase } from '../../server/src/db.ts'

const dir = mkdtempSync(join(tmpdir(), 'castle-raid-db-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const version = (db: ReturnType<typeof openDatabase>) => (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version

describe('base de données', () => {
  test('une base neuve est migrée à la dernière version du schéma', () => {
    const db = openDatabase(':memory:')
    expect(version(db)).toBe(SCHEMA_VERSION)
    const columns = (db.prepare('PRAGMA table_info(castles)').all() as { name: string }[]).map((c) => c.name)
    expect(columns).toEqual(['id', 'owner_id', 'plan', 'cost', 'proof', 'created_at', 'updated_at'])
    db.close()
  })

  test('migrer une base déjà à jour ne change rien', () => {
    const db = openDatabase(':memory:')
    db.prepare("INSERT INTO castles VALUES ('a', 'o', '{}', 0, '{}', 't', 't')").run()
    migrate(db)
    migrate(db)
    expect(version(db)).toBe(SCHEMA_VERSION)
    expect(db.prepare('SELECT COUNT(*) AS n FROM castles').get()).toEqual({ n: 1 })
    db.close()
  })

  test('un fichier est créé au premier démarrage et retrouvé ensuite', () => {
    const path = join(dir, 'game.db')
    const first = openDatabase(path)
    first.prepare("INSERT INTO castles VALUES ('a', 'o', '{}', 0, '{}', 't', 't')").run()
    first.close()
    const second = openDatabase(path)
    expect(version(second)).toBe(SCHEMA_VERSION)
    expect(second.prepare('SELECT COUNT(*) AS n FROM castles').get()).toEqual({ n: 1 })
    second.close()
  })

  test('un propriétaire ne peut avoir qu’un château (contrainte en base)', () => {
    const db = openDatabase(':memory:')
    db.prepare("INSERT INTO castles VALUES ('a', 'o', '{}', 0, '{}', 't', 't')").run()
    expect(() => db.prepare("INSERT INTO castles VALUES ('b', 'o', '{}', 0, '{}', 't', 't')").run()).toThrow(/UNIQUE/)
    db.close()
  })
})
