import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildApp } from './app.ts'
import { describeMigration, openDatabase } from './db.ts'
import { parseAdmins } from './feedback.ts'

const port = Number(process.env.PORT ?? 3100)
// En production, DB_PATH pointe vers un volume persistant.
const dbPath = process.env.DB_PATH ?? fileURLToPath(new URL('../data/pylfaur.db', import.meta.url))
mkdirSync(dirname(dbPath), { recursive: true })

// Administrateurs : pseudos séparés par des virgules (ADMIN_USERNAMES), sans tenir compte de la casse.
const adminUsernames = parseAdmins(process.env.ADMIN_USERNAMES)
console.log(adminUsernames.length > 0 ? `Administrateurs : ${adminUsernames.join(', ')}` : 'Aucun administrateur (ADMIN_USERNAMES est vide).')

const app = buildApp({ db: openDatabase(dbPath, (report) => console.log(describeMigration(dbPath, report))), adminUsernames })

await app.listen({ port, host: '0.0.0.0' })

// Dans un conteneur, le processus est le numéro 1 : sans ceci il ignore l'arrêt demandé et n'est tué qu'au bout de 30 s.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    // `app.close` termine les requêtes en cours puis ferme la base (voir app.ts).
    void app.close().then(() => process.exit(0))
  })
}
