import type { DatabaseSync } from 'node:sqlite'
import { HERO_IDS, REPLAY_VERSION, limitsForLevel, playBot, playStyled, treasureCapOf, validateCastle } from '@pylfaur/sim'
import type { BotRaid, CastlePlan, HeroId, Replay, Room } from '@pylfaur/sim'
import { AccountStore } from './accounts.ts'
import { CastleStore } from './castle-store.ts'
import { inTransaction } from './db.ts'
import { hashPassword } from './passwords.ts'
import { OWNER_PLAN, OWNER_STATE, OWNER_USERNAME, TESTERS } from './seed-data.ts'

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

// La première victoire trouvée en essayant chaque héros avec les deux robots, ou null.
export function botVictory(room: Room, seed = 1): BotRaid | null {
  for (const hero of HERO_IDS) {
    for (const play of [() => playStyled(room, seed, hero, 'fight'), () => playBot(room, seed, hero)]) {
      const raid = play()
      if (raid.result.status === 'won') return raid
    }
  }
  return null
}

// Preuve de victoire fabriquée par un robot, vérifiée avant l'enregistrement : le plan doit être valide et gagnable.
function proofFor(plan: CastlePlan, label: string, level: number, hard = false): { cost: number; replay: Replay } {
  const validation = validateCastle(plan, limitsForLevel(level))
  if (!validation.ok) throw new Error(`château de ${label} invalide : ${validation.errors[0]?.message}`)
  // Un château volontairement imbattable garde une preuve vide : le serveur ne la rejoue qu'à la publication par l'API, pas ici.
  if (hard) return { cost: validation.cost, replay: { version: REPLAY_VERSION, hero: 'sword', seed: 1, inputs: [] } }
  const bot = botVictory(validation.room)
  if (!bot) throw new Error(`aucun robot ne gagne le château de ${label}`)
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
    // Toutes les tables, y compris celles que les prochaines migrations ajouteront : une table oubliée garderait des lignes qui pointent vers
    // les comptes effacés, et la remise à zéro échouerait (clé étrangère). Les clés sont vérifiées à la fin de la transaction.
    inTransaction(db, () => {
      db.exec('PRAGMA defer_foreign_keys = ON')
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]
      for (const { name } of tables) db.exec(`DELETE FROM "${name}"`)
    })
    report.ownerPasswordKept = keptHash !== null
    const owner = accounts.create(OWNER_USERNAME, keptHash ?? (await hashPassword(options.password)))
    // Trop fortifié pour le robot : pas de preuve, à toi de le battre quand tu le republieras.
    const { cost, replay } = proofFor(OWNER_PLAN, OWNER_USERNAME, OWNER_STATE.level, true)
    // Niveau, or, bois et pierre d'abord : le château neuf a le trésor plein de son niveau.
    db.prepare('UPDATE accounts SET level = ?, gold = ? WHERE id = ?').run(OWNER_STATE.level, OWNER_STATE.gold, owner.id)
    accounts.workshop.adjust(owner.id, OWNER_STATE.wood, OWNER_STATE.stone)
    for (const [hero, xp] of Object.entries(OWNER_STATE.heroXp)) accounts.heroes.addXp(owner.id, hero as HeroId, xp)
    castles.publish(owner.id, OWNER_PLAN, cost, replay)
    report.created.push(OWNER_USERNAME)
  }

  // Un même hachage pour tous les faux comptes : seul le mot de passe de test compte, et scrypt est lent.
  const testerHash = await hashPassword(options.password)
  for (const tester of TESTERS) {
    const { cost, replay } = proofFor(tester.plan, tester.username, tester.level, tester.hard)

    const existing = accounts.findByUsername(tester.username)
    const account = existing ?? accounts.create(tester.username, testerHash)
    // Le compte a au moins le niveau de son château (jamais rabaissé) ; le château neuf a le trésor plein de ce niveau.
    db.prepare('UPDATE accounts SET level = MAX(level, ?) WHERE id = ?').run(tester.level, account.id)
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
    db.prepare('UPDATE castles SET treasure = ?, shield_until = ? WHERE id = ?').run(tester.treasure ?? treasureCapOf(tester.level), shield, castle.id)
    report.created.push(tester.username)
  }
  return report
}
