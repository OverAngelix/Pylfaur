import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildApp } from './app.ts'
import { describeMigration, openDatabase } from './db.ts'

const port = Number(process.env.PORT ?? 3100)
// En production, DB_PATH pointe vers un volume persistant.
const dbPath = process.env.DB_PATH ?? fileURLToPath(new URL('../data/burgle-burg.db', import.meta.url))
mkdirSync(dirname(dbPath), { recursive: true })

const app = buildApp({ db: openDatabase(dbPath, (report) => console.log(describeMigration(dbPath, report))) })

await app.listen({ port, host: '0.0.0.0' })

// Dans un conteneur, le processus est le numéro 1 : sans ceci il ignore l'arrêt demandé et n'est tué qu'au bout de 30 s.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    // `app.close` termine les requêtes en cours puis ferme la base (voir app.ts).
    void app.close().then(() => process.exit(0))
  })
}
