import type { DatabaseSync } from 'node:sqlite'
import { DEFAULT_BUILD, canonicalBuild, heroLevel, heroProgress, validateBuild } from '@pylfaur/sim'
import type { HeroBuild, HeroId, HeroProgress } from '@pylfaur/sim'

// Ce qui fait un héros pour un compte : son expérience, et son build (compétences choisies à chaque emplacement, talents achetés).
// Un build absent, ou qui ne passe plus la validation (arbre retouché depuis), donne le build de base : un raid n'est jamais bloqué.
export class HeroStore {
  constructor(private readonly db: DatabaseSync) {}

  private castleLevel(accountId: string): number {
    const row = this.db.prepare('SELECT level FROM accounts WHERE id = ?').get(accountId) as { level: number } | undefined
    return row?.level ?? 1
  }

  xp(accountId: string, hero: HeroId): number {
    const row = this.db.prepare('SELECT xp FROM hero_xp WHERE account_id = ? AND hero = ?').get(accountId, hero) as { xp: number } | undefined
    return row?.xp ?? 0
  }

  // L'expérience gagnée n'est jamais perdue, même au-delà de ce que le château permet : le niveau la rattrape quand le château monte.
  addXp(accountId: string, hero: HeroId, amount: number): void {
    if (amount <= 0) return
    this.db
      .prepare(
        `INSERT INTO hero_xp (account_id, hero, xp) VALUES (?, ?, ?)
         ON CONFLICT (account_id, hero) DO UPDATE SET xp = xp + excluded.xp`,
      )
      .run(accountId, hero, amount)
  }

  // Niveau, barre d'expérience et plafond du château pour ce héros.
  progress(accountId: string, hero: HeroId): HeroProgress {
    return heroProgress(this.xp(accountId, hero), this.castleLevel(accountId))
  }

  level(accountId: string, hero: HeroId): number {
    return heroLevel(this.xp(accountId, hero), this.castleLevel(accountId))
  }

  get(accountId: string, hero: HeroId): HeroBuild {
    const row = this.db.prepare('SELECT slots, talents FROM hero_builds WHERE account_id = ? AND hero = ?').get(accountId, hero) as
      | { slots: string; talents: string }
      | undefined
    if (!row) return DEFAULT_BUILD
    try {
      const build = { slots: JSON.parse(row.slots), talents: JSON.parse(row.talents) } as HeroBuild
      return validateBuild(hero, build, this.level(accountId, hero)).ok ? canonicalBuild(build) : DEFAULT_BUILD
    } catch {
      return DEFAULT_BUILD
    }
  }

  // Enregistre un build permis à ce niveau ; renvoie l'erreur sinon (rien n'est écrit).
  set(accountId: string, hero: HeroId, build: HeroBuild): { ok: true } | { ok: false; error: string } {
    const check = validateBuild(hero, build, this.level(accountId, hero))
    if (!check.ok) return check
    const { slots, talents } = canonicalBuild(build)
    this.db
      .prepare(
        `INSERT INTO hero_builds (account_id, hero, slots, talents) VALUES (?, ?, ?, ?)
         ON CONFLICT (account_id, hero) DO UPDATE SET slots = excluded.slots, talents = excluded.talents`,
      )
      .run(accountId, hero, JSON.stringify(slots), JSON.stringify(talents))
    return { ok: true }
  }
}
