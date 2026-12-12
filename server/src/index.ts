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
