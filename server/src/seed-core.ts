import type { DatabaseSync } from 'node:sqlite'
import { playBot, validateCastle } from '@castle-raid/sim'
import type { CastlePlan, Replay } from '@castle-raid/sim'
import { AccountStore } from './accounts.ts'
import { CastleStore } from './castle-store.ts'
import { inTransaction } from './db.ts'
import { hashPassword } from './passwords.ts'
import { OWNER_PLAN, OWNER_USERNAME, TESTERS } from './seed-data.ts'

export interface SeedOptions {
  // Vide d'abord toute la base (comptes, châteaux, raids, sessions), après une sauvegarde si `backupPath` est donné.
  reset?: boolean
  // Mot de passe des faux comptes, et celui d'OverAngelix s'il n'avait pas de compte à conserver.
  password: string
  backupPath?: string
  now?: () => Date
}

export interface SeedReport {
  backup: string | null
  // Le mot de passe du compte propriétaire a-t-il été conservé de l'ancienne base ?
  ownerPasswordKept: boolean
  created: string[]
  refreshed: string[]
}

// Preuve de victoire fabriquée par le robot, vérifiée avant l'enregistrement : le plan doit être valide et gagnable.
function proofFor(plan: CastlePlan, label: string): { cost: number; replay: Replay } {
  const validation = validateCastle(plan)
  if (!validation.ok) throw new Error(`château de ${label} invalide : ${validation.errors[0]?.message}`)
  const bot = playBot(validation.room, 1)
  if (bot.result.status !== 'won') throw new Error(`le robot ne gagne pas le château de ${label}`)
  return { cost: validation.cost, replay: bot.replay }
}

// Génère les faux comptes avec leur château (preuve de victoire fabriquée par le robot, vérifiée avant l'enregistrement).
// Sans `reset`, seuls les faux comptes sont touchés : le reste de la base (dont le compte du propriétaire) n'est pas modifié.
export async function seedDatabase(db: DatabaseSync, options: SeedOptions): Promise<SeedReport> {
  const now = options.now ?? (() => new Date())
  const accounts = new AccountStore(db, now)
  const castles = new CastleStore(db, now)
  const report: SeedReport = { backup: null, ownerPasswordKept: false, created: [], refreshed: [] }

  let keptHash: string | null = null
  if (options.reset) {
    if (options.backupPath) {
      db.exec(`VACUUM INTO '${options.backupPath.replaceAll("'", "''")}'`)
      report.backup = options.backupPath
    }
    keptHash = accounts.findByUsername(OWNER_USERNAME)?.passwordHash ?? null
    inTransaction(db, () => {
      for (const table of ['raids', 'sessions', 'login_failures', 'castles', 'accounts']) db.exec(`DELETE FROM ${table}`)
    })
    report.ownerPasswordKept = keptHash !== null
    const owner = accounts.create(OWNER_USERNAME, keptHash ?? (await hashPassword(options.password)))
    const { cost, replay } = proofFor(OWNER_PLAN, OWNER_USERNAME)
    castles.publish(owner.id, OWNER_PLAN, cost, replay)
    report.created.push(OWNER_USERNAME)
  }

  // Un même hachage pour tous les faux comptes : seul le mot de passe de test compte, et scrypt est lent.
  const testerHash = await hashPassword(options.password)
  for (const tester of TESTERS) {
    const { cost, replay } = proofFor(tester.plan, tester.username)

    const existing = accounts.findByUsername(tester.username)
    const account = existing ?? accounts.create(tester.username, testerHash)
    castles.publish(account.id, tester.plan, cost, replay)
    if (existing) {
      report.refreshed.push(tester.username)
      continue
    }
    // L'état de départ (trophées, or, trésor, bouclier) n'est posé qu'à la création : relancer ne remet pas à plat leur progression.
    const castle = castles.getByOwner(account.id)
    if (!castle) throw new Error(`château de ${tester.username} introuvable après publication`)
    const shield = tester.shieldHours === undefined ? null : new Date(now().getTime() + tester.shieldHours * 3_600_000).toISOString()
    db.prepare('UPDATE accounts SET trophies = ?, gold = ? WHERE id = ?').run(tester.trophies, tester.gold, account.id)
    db.prepare('UPDATE castles SET treasure = ?, shield_until = ? WHERE id = ?').run(tester.treasure, shield, castle.id)
    report.created.push(tester.username)
  }
  return report
}
