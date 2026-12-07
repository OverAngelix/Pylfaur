import { DatabaseSync } from 'node:sqlite'

// Une entrée par évolution du schéma, jamais modifiée une fois publiée : la version du schéma
// est le nombre de migrations déjà appliquées (PRAGMA user_version).
const MIGRATIONS: string[] = [
  `CREATE TABLE castles (
     id         TEXT PRIMARY KEY,
     owner_id   TEXT NOT NULL UNIQUE,
     plan       TEXT NOT NULL,
     cost       INTEGER NOT NULL,
     proof      TEXT NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE INDEX castles_updated_at ON castles (updated_at DESC);`,
]

export const SCHEMA_VERSION = MIGRATIONS.length

export function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (let version = row.user_version; version < MIGRATIONS.length; version++) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[version] as string)
      db.exec(`PRAGMA user_version = ${version + 1}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}

// ':memory:' pour les tests, un chemin de fichier sinon (créé au premier démarrage).
export function openDatabase(path = ':memory:'): DatabaseSync {
  const db = new DatabaseSync(path)
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  migrate(db)
  return db
}
