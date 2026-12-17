import type { DatabaseSync } from 'node:sqlite'
import { ACHIEVEMENTS, HERO_IDS, RAID_MAX_TICKS, TICK_RATE, talentNode } from '@pylfaur/sim'
import type { AchievementBook, HeroBuild, HeroId } from '@pylfaur/sim'
import type { HeroStore } from './hero-store.ts'
import { inTransaction } from './db.ts'

export function recordFact(db: DatabaseSync, account: string, metric: string, detail = '1'): void {
  db.prepare('INSERT OR IGNORE INTO achievement_facts(account_id,metric,detail) VALUES(?,?,?)').run(account, metric, detail)
}
export function recordSkills(db: DatabaseSync, account: string, hero: HeroId, build: HeroBuild): void {
  for (const id of build.talents) {
    if (talentNode(hero, id)?.unlock) recordFact(db, account, hero + '-skills', id)
  }
}

export class AchievementStore {
  constructor(private readonly db: DatabaseSync, private readonly heroes: HeroStore) {}

  book(account: string): AchievementBook {
    const row = this.db.prepare(`SELECT level AS castle,
      EXISTS(SELECT 1 FROM castles WHERE owner_id=a.id) AS published,
      (SELECT COUNT(*) FROM raids WHERE attacker_id=a.id AND outcome='won') AS wins,
      (SELECT COUNT(DISTINCT hero) FROM raids WHERE attacker_id=a.id AND outcome='won') AS classes,
      EXISTS(SELECT 1 FROM raids WHERE defender_id=a.id AND outcome IN ('dead','timeout')) AS defense,
      EXISTS(SELECT 1 FROM raids WHERE attacker_id=a.id AND outcome='won' AND ticks>=?) AS wire,
      COALESCE((SELECT (miners>1)+(lumberjacks>1) FROM workshops WHERE account_id=a.id),0) AS workers
      FROM accounts a WHERE id=?`).get(RAID_MAX_TICKS - 5 * TICK_RATE, account) as Record<string, number>
    for (const hero of HERO_IDS) {
      row[hero] = this.heroes.level(account, hero)
      recordSkills(this.db, account, hero, this.heroes.get(account, hero))
    }
    const facts = this.db.prepare('SELECT metric, COUNT(*) AS n FROM achievement_facts WHERE account_id=? GROUP BY metric').all(account)
    for (const f of facts) row[String(f.metric)] = Number(f.n)
    const claims = new Set(this.db.prepare('SELECT achievement FROM achievement_claims WHERE account_id=?').all(account).map(r => r.achievement))
    return Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, { value: Math.min(a.target, row[a.metric] ?? 0), claimed: claims.has(a.id) }]))
  }

  claim(account: string, id: string): boolean {
    const a = ACHIEVEMENTS.find(a => a.id === id)
    if (!a) return false
    return inTransaction(this.db, () => {
      const progress = this.book(account)[id]!
      if (progress.claimed) return true
      if (progress.value < a.target) return false
      this.db.prepare('INSERT INTO achievement_claims VALUES(?,?)').run(account, id)
      this.db.prepare('UPDATE accounts SET gold=gold+? WHERE id=?').run(a.gold, account)
      return true
    })
  }

  watched(account: string, raid: string): boolean {
    if (!this.db.prepare("SELECT 1 FROM raids WHERE id=? AND defender_id=? AND status='finished' AND replay IS NOT NULL").get(raid, account)) return false
    recordFact(this.db, account, 'watched')
    return true
  }
}
