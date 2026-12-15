import type { DatabaseSync } from 'node:sqlite'
import { DEFAULT_BUILD, canonicalBuild, validateBuild } from '@pylfaur/sim'
import type { HeroBuild, HeroId } from '@pylfaur/sim'

// Le build de chaque héros d'un compte : les compétences choisies à chaque emplacement et les talents achetés. Aucune ligne, ou une ligne
// qui ne passe plus la validation (arbre retouché depuis), donne le build de base : un raid ne reste jamais bloqué par un ancien build.
export class HeroBuildStore {
  constructor(private readonly db: DatabaseSync) {}

  // Niveau du héros pour ce compte. L'expérience arrive à l'étape suivante : d'ici là tous les héros sont au niveau 1.
  level(_accountId: string, _hero: HeroId): number {
    return 1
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
