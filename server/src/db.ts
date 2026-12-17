import { DatabaseSync } from 'node:sqlite'

// Une entrée par évolution du schéma, jamais modifiée une fois publiée : la version du schéma
// est le nombre de migrations déjà appliquées (PRAGMA user_version).
const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: 'create-castles',
    sql: `CREATE TABLE castles (
     id         TEXT PRIMARY KEY,
     owner_id   TEXT NOT NULL UNIQUE,
     plan       TEXT NOT NULL,
     cost       INTEGER NOT NULL,
     proof      TEXT NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE INDEX castles_updated_at ON castles (updated_at DESC);`,
  },
  {
    // Les châteaux existants appartiennent à des identifiants anonymes (données de développement) : ils sont supprimés.
    name: 'create-accounts',
    sql: `CREATE TABLE accounts (
     id            TEXT PRIMARY KEY,
     username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
     password_hash TEXT NOT NULL,
     created_at    TEXT NOT NULL
   );
   CREATE TABLE sessions (
     token_hash TEXT PRIMARY KEY,
     account_id TEXT NOT NULL REFERENCES accounts (id),
     created_at TEXT NOT NULL,
     expires_at TEXT NOT NULL
   );
   CREATE INDEX sessions_account ON sessions (account_id);
   CREATE TABLE login_failures (
     username   TEXT PRIMARY KEY,
     failures   INTEGER NOT NULL,
     locked_until TEXT,
     updated_at TEXT NOT NULL
   );
   DELETE FROM castles;`,
  },
  {
    // Économie : or (bourse) et trophées par compte ; trésor, instant du dernier revenu compté et bouclier par château.
    // La table des raids arrive avec leur déroulement (3c).
    name: 'add-economy',
    sql: `ALTER TABLE accounts ADD COLUMN gold INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE accounts ADD COLUMN trophies INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE castles ADD COLUMN treasure INTEGER NOT NULL DEFAULT 1000;
   ALTER TABLE castles ADD COLUMN treasure_at TEXT NOT NULL DEFAULT '';
   ALTER TABLE castles ADD COLUMN shield_until TEXT;
   UPDATE castles SET treasure_at = created_at;`,
  },
  {
    // Un raid sur un château publié : la graine vient du serveur, le plan est copié au lancement
    // (le défenseur peut republier pendant que l'attaquant joue).
    name: 'create-raids',
    sql: `CREATE TABLE raids (
     id            TEXT PRIMARY KEY,
     attacker_id   TEXT NOT NULL REFERENCES accounts (id),
     defender_id   TEXT NOT NULL REFERENCES accounts (id),
     castle_id     TEXT NOT NULL REFERENCES castles (id),
     seed          INTEGER NOT NULL,
     plan          TEXT NOT NULL,
     status        TEXT NOT NULL CHECK (status IN ('started', 'finished', 'expired', 'abandoned')),
     started_at    TEXT NOT NULL,
     expires_at    TEXT NOT NULL,
     finished_at   TEXT,
     outcome       TEXT,
     ticks         INTEGER,
     hp            INTEGER,
     hash          INTEGER,
     loot          INTEGER NOT NULL DEFAULT 0,
     attacker_delta INTEGER NOT NULL DEFAULT 0,
     defender_delta INTEGER NOT NULL DEFAULT 0,
     replay        TEXT
   );
   CREATE INDEX raids_attacker_started ON raids (attacker_id, started_at);
   CREATE INDEX raids_status_expires ON raids (status, expires_at);`,
  },
  {
    // Le héros est fixé au lancement du raid et le replay doit l'annoncer.
    name: 'add-raid-hero',
    sql: "ALTER TABLE raids ADD COLUMN hero TEXT NOT NULL DEFAULT 'sword';",
  },
  {
    // Héros choisi dans le menu, valable pour tous les raids suivants.
    name: 'add-account-hero',
    sql: "ALTER TABLE accounts ADD COLUMN hero TEXT NOT NULL DEFAULT 'sword';",
  },
  {
    // Niveau du château (1 à 10, attaché au compte : il survit à la republication) et matériaux, avec l'instant du dernier revenu compté.
    name: 'add-levels',
    sql: `ALTER TABLE accounts ADD COLUMN level INTEGER NOT NULL DEFAULT 1;
   ALTER TABLE accounts ADD COLUMN materials INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE accounts ADD COLUMN materials_at TEXT NOT NULL DEFAULT '';
   UPDATE accounts SET materials_at = created_at;`,
  },
  {
    // Raids subis pas encore consultés (pastille du menu) : ceux d'avant cette migration sont considérés comme vus.
    // Les index servent à les compter et à effacer les replays trop vieux.
    name: 'add-replays',
    sql: `ALTER TABLE raids ADD COLUMN seen_by_defender INTEGER NOT NULL DEFAULT 0;
   UPDATE raids SET seen_by_defender = 1;
   CREATE INDEX raids_defender_finished ON raids (defender_id, finished_at);
   CREATE INDEX raids_replay_age ON raids (finished_at) WHERE replay IS NOT NULL;`,
  },
  {
    // Le tutoriel d'accueil se montre une fois par compte, les comptes déjà créés compris (ils ne l'ont jamais vu).
    name: 'add-tutorial-seen',
    sql: 'ALTER TABLE accounts ADD COLUMN tutorial_seen INTEGER NOT NULL DEFAULT 0;',
  },
  {
    // L'Atelier (étape 4g) : mineurs, bûcherons, entrepôt, grille de la mine en cours et stocks de bois et de pierre, avec l'instant jusqu'auquel
    // la production est comptée. Les matériaux d'avant se répartissent en 40 % de bois et 60 % de pierre ; les anciennes colonnes
    // `materials` et `materials_at` des comptes ne servent plus.
    name: 'add-workshop',
    sql: `CREATE TABLE workshops (
     account_id  TEXT PRIMARY KEY REFERENCES accounts (id),
     miners      INTEGER NOT NULL DEFAULT 1,
     lumberjacks INTEGER NOT NULL DEFAULT 1,
     warehouse   INTEGER NOT NULL DEFAULT 1,
     depth       INTEGER NOT NULL DEFAULT 1,
     dug         INTEGER NOT NULL DEFAULT 0,
     stone       INTEGER NOT NULL DEFAULT 0,
     mine_at     TEXT NOT NULL,
     wood        INTEGER NOT NULL DEFAULT 0,
     wood_at     TEXT NOT NULL
   );
   INSERT INTO workshops (account_id, wood, stone, mine_at, wood_at)
     SELECT id, materials * 4 / 10, materials - materials * 4 / 10,
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     FROM accounts;`,
  },
  {
    // Retours des joueurs (étape 5h) : bug, idée, équilibrage ou autre, avec le contexte technique que le joueur a accepté de joindre.
    name: 'add-feedback',
    sql: `CREATE TABLE feedback (
     id         TEXT PRIMARY KEY,
     account_id TEXT NOT NULL REFERENCES accounts (id),
     category   TEXT NOT NULL CHECK (category IN ('bug', 'idea', 'balance', 'other')),
     message    TEXT NOT NULL,
     context    TEXT,
     status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'validated')),
     created_at TEXT NOT NULL,
     handled_at TEXT
   );
   CREATE INDEX feedback_status_created ON feedback (status, created_at);
   CREATE INDEX feedback_account_created ON feedback (account_id, created_at);`,
  },
  {
    // Build d'un héros (étape 7 : compétences choisies à chaque emplacement et talents achetés), par compte et par héros ; le build joué
    // par un raid est copié sur le raid au lancement (NULL = build de base). Aucune ligne = build de base.
    name: 'add-hero-builds',
    sql: `CREATE TABLE hero_builds (
     account_id TEXT NOT NULL REFERENCES accounts (id),
     hero       TEXT NOT NULL,
     slots      TEXT NOT NULL,
     talents    TEXT NOT NULL,
     PRIMARY KEY (account_id, hero)
   );
   ALTER TABLE raids ADD COLUMN build TEXT;`,
  },
  {
    // Expérience de chaque héros d'un compte (jamais perdue, même au-delà du plafond du château) et expérience gagnée par chaque raid.
    name: 'add-hero-xp',
    sql: `CREATE TABLE hero_xp (
     account_id TEXT NOT NULL REFERENCES accounts (id),
     hero       TEXT NOT NULL,
     xp         INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (account_id, hero)
   );
   ALTER TABLE raids ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;`,
  },
  {
    name: 'add-achievements',
    sql: `CREATE TABLE achievement_facts (
      account_id TEXT NOT NULL REFERENCES accounts(id), metric TEXT NOT NULL, detail TEXT NOT NULL,
      PRIMARY KEY(account_id, metric, detail)
    );
    CREATE TABLE achievement_claims (
      account_id TEXT NOT NULL REFERENCES accounts(id), achievement TEXT NOT NULL,
      PRIMARY KEY(account_id, achievement)
    );`,
  },
]

// Exécute `fn` dans une transaction (écriture immédiate : deux raids qui se règlent en même temps passent l'un après l'autre).
// Déjà dans une transaction : on se contente d'exécuter `fn`.
export function inTransaction<T>(db: DatabaseSync, fn: () => T): T {
  if (db.isTransaction) return fn()
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export const SCHEMA_VERSION = MIGRATIONS.length
export const MIGRATION_NAMES: readonly string[] = MIGRATIONS.map((m) => m.name)

export interface MigrationReport {
  from: number
  to: number
  // Noms des migrations appliquées pendant cet appel (vide si la base était déjà à jour).
  applied: string[]
}

export function migrate(db: DatabaseSync): MigrationReport {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
  const applied: string[] = []
  for (let version = row.user_version; version < MIGRATIONS.length; version++) {
    const migration = MIGRATIONS[version] as (typeof MIGRATIONS)[number]
    db.exec('BEGIN')
    try {
      db.exec(migration.sql)
      db.exec(`PRAGMA user_version = ${version + 1}`)
      db.exec('COMMIT')
      applied.push(migration.name)
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return { from: row.user_version, to: row.user_version + applied.length, applied }
}

export function describeMigration(path: string, report: MigrationReport): string {
  const latest = MIGRATION_NAMES[report.to - 1]
  if (report.applied.length === 0) return `Base ${path} : schéma à jour (v${report.to}, dernière migration « ${latest} »)`
  const plural = report.applied.length > 1 ? 's' : ''
  return `Base ${path} : migration${plural} appliquée${plural} (v${report.from} → v${report.to}) : ${report.applied.join(', ')}`
}

// ':memory:' pour les tests, un chemin de fichier sinon (créé au premier démarrage).
// `onMigrate` reçoit le bilan des migrations (le serveur l'affiche au démarrage).
export function openDatabase(path = ':memory:', onMigrate?: (report: MigrationReport) => void): DatabaseSync {
  const db = new DatabaseSync(path)
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  // `migrate` doit s'exécuter même sans rappel : ne pas l'écrire en argument d'un appel optionnel.
  const report = migrate(db)
  onMigrate?.(report)
  return db
}
