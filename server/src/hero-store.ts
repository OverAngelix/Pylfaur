import type { DatabaseSync } from 'node:sqlite'
import { DEFAULT_BUILD, buyTalent, canonicalBuild, heroLevel, heroProgress, isDefaultBuild, pointsOfLevel, refundTalent, respecCost, spentPoints, validateBuild } from '@pylfaur/sim'
import type { BuyRefusal, HeroBuild, HeroId, HeroProgress, RefundRefusal } from '@pylfaur/sim'
import { recordSkills } from './achievements.ts'
import { inTransaction } from './db.ts'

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
    recordSkills(this.db, accountId, hero, build)
    return { ok: true }
  }

  // Tout ce que le profil dit d'un héros : niveau et barre d'expérience, build, points et prix de la remise à zéro de l'arbre.
  state(accountId: string, hero: HeroId): HeroState {
    const progress = this.progress(accountId, hero)
    const build = this.get(accountId, hero)
    return {
      ...progress,
      build,
      points: { total: pointsOfLevel(progress.level), spent: spentPoints(hero, build) },
      respecCost: respecCost(hero, build),
    }
  }

  // Achète un nœud de l'arbre : permis s'il touche un nœud acquis et qu'il reste assez de points (les règles sont celles de la simulation).
  buy(accountId: string, hero: HeroId, id: string): { ok: true } | { ok: false; reason: BuyRefusal } {
    return inTransaction(this.db, () => {
      const bought = buyTalent(hero, this.get(accountId, hero), this.level(accountId, hero), id)
      if (!bought.ok) return bought
      const saved = this.set(accountId, hero, bought.build)
      if (!saved.ok) throw new Error(`achat permis par l'arbre mais refusé à l'enregistrement : ${saved.error}`)
      return { ok: true }
    })
  }

  // Choisit la compétence de chaque emplacement parmi celles qu'on a débloquées.
  setSlots(accountId: string, hero: HeroId, slots: unknown): { ok: true } | { ok: false; error: string } {
    return inTransaction(this.db, () => this.set(accountId, hero, { slots, talents: this.get(accountId, hero).talents } as HeroBuild))
  }

  // Rembourse un seul nœud contre de l'or (10 par point rendu) : permis tant qu'aucun autre nœud acquis n'en dépend.
  refund(
    accountId: string, hero: HeroId, id: string,
  ): { ok: true; cost: number } | { ok: false; reason: RefundRefusal | 'not-enough-gold'; needed?: number } {
    return inTransaction(this.db, () => {
      const refunded = refundTalent(hero, this.get(accountId, hero), id)
      if (!refunded.ok) return refunded
      const row = this.db.prepare('SELECT gold FROM accounts WHERE id = ?').get(accountId) as { gold: number } | undefined
      if (!row) throw new Error(`compte ${accountId} introuvable`)
      if (row.gold < refunded.cost) return { ok: false, reason: 'not-enough-gold', needed: refunded.cost }
      const saved = this.set(accountId, hero, refunded.build)
      if (!saved.ok) throw new Error(`remboursement permis par l'arbre mais refusé à l'enregistrement : ${saved.error}`)
      this.db.prepare('UPDATE accounts SET gold = gold - ? WHERE id = ?').run(refunded.cost, accountId)
      return { ok: true, cost: refunded.cost }
    })
  }

  // Remet l'arbre à zéro contre de l'or : tous les points sont rendus, les compétences de base se rééquipent.
  reset(accountId: string, hero: HeroId): { ok: true; cost: number } | { ok: false; reason: 'nothing-to-reset' | 'not-enough-gold'; needed?: number } {
    return inTransaction(this.db, () => {
      const build = this.get(accountId, hero)
      const cost = respecCost(hero, build)
      if (isDefaultBuild(build)) {
        // Une ligne devenue invalide (arbre retouché) n'a rien à rendre non plus, mais on la nettoie.
        this.db.prepare('DELETE FROM hero_builds WHERE account_id = ? AND hero = ?').run(accountId, hero)
        return { ok: false, reason: 'nothing-to-reset' }
      }
      const row = this.db.prepare('SELECT gold FROM accounts WHERE id = ?').get(accountId) as { gold: number } | undefined
      if (!row) throw new Error(`compte ${accountId} introuvable`)
      if (row.gold < cost) return { ok: false, reason: 'not-enough-gold', needed: cost }
      this.db.prepare('UPDATE accounts SET gold = gold - ? WHERE id = ?').run(cost, accountId)
      this.db.prepare('DELETE FROM hero_builds WHERE account_id = ? AND hero = ?').run(accountId, hero)
      return { ok: true, cost }
    })
  }
}

export interface HeroState extends HeroProgress {
  build: HeroBuild
  // Points gagnés (2 par niveau) et dépensés dans l'arbre.
  points: { total: number; spent: number }
  // Or à payer pour remettre l'arbre à zéro (0 : rien à rendre).
  respecCost: number
}
