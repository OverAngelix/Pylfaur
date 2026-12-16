import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDatabase } from './db.ts'
import { seedDatabase } from './seed-core.ts'
import { OWNER_STATE, OWNER_USERNAME, TESTERS } from './seed-data.ts'

// Comptes de test : `npm run seed` ajoute ou rafraîchit les faux joueurs, `npm run seed:reset` remet d'abord la base à zéro
// (après l'avoir sauvegardée) et recrée le compte du propriétaire avec un château neuf (anneau de huit salles).
const reset = process.argv.includes('--reset')
const password = process.env.SEED_PASSWORD ?? 'castle-test-1234'
const dbPath = process.env.DB_PATH ?? fileURLToPath(new URL('../data/pylfaur.db', import.meta.url))
mkdirSync(dirname(dbPath), { recursive: true })

const stamp = new Date().toISOString().replaceAll(/[:.]/g, '-')
const db = openDatabase(dbPath)
const report = await seedDatabase(db, { reset, password, backupPath: reset ? `${dbPath}.sauvegarde-${stamp}` : undefined })
db.close()

console.log(`Base : ${dbPath}`)
if (report.backup) console.log(`Sauvegarde de l'ancienne base : ${report.backup}`)
if (reset) {
  console.log(`Compte ${OWNER_USERNAME} recréé : château de niveau ${OWNER_STATE.level}, trois héros au niveau maximal (${report.ownerPasswordKept ? 'ton mot de passe est conservé' : `mot de passe : ${password}`}).`)
}
console.log(`Faux joueurs (mot de passe : ${password}) :`)
for (const t of TESTERS) {
  const state = report.created.includes(t.username) ? 'créé' : 'rafraîchi'
  console.log(`  ${t.username.padEnd(16)} niv. ${String(t.level).padStart(2)}  ${String(t.trophies).padStart(3)} 🏆  ${state.padEnd(9)} ${t.note}`)
}
