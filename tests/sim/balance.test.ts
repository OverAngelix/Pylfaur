import { describe, expect, test } from 'vitest'
import { GUARDIANS, GUARDIAN_KINDS, HEROES, HERO_IDS, SCENARIOS, benchmark, winRate } from '@castle-raid/sim'
import type { HeroId } from '@castle-raid/sim'

// Critère de l'étape 4 : aucune classe ne domine. Ces tests lisent le banc d'essai (robots par classe, châteaux de référence) :
// si un réglage futur fait dominer une classe ou rend le « rush » gagnant, ils échouent. Les seuils viennent du plan de 4g.
const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1)
const fight = benchmark(SCENARIOS, SEEDS, 'fight')
const rush = benchmark(SCENARIOS, SEEDS, 'rush')
const guarded = SCENARIOS.filter((s) => s.room.guardians.length > 0).map((s) => s.id)

// « Meilleur des deux » : un joueur réussit s'il gagne en combattant ou en fonçant (un joueur correct choisit selon le château).
function best(hero: HeroId, id: string): number {
  return Math.max(fight[hero][id]!.wins, rush[hero][id]!.wins) / fight[hero][id]!.runs
}
const bestRate = (hero: HeroId, ids: readonly string[]): number => ids.reduce((sum, id) => sum + best(hero, id), 0) / ids.length

describe('équilibre des classes (châteaux gardés)', () => {
  test.each(HERO_IDS)('%s gagne entre 60 % et 90 % de ses raids', (hero) => {
    const rate = bestRate(hero, guarded)
    expect(rate, `${hero} ${Math.round(100 * rate)} %`).toBeGreaterThanOrEqual(0.6)
    expect(rate, `${hero} ${Math.round(100 * rate)} %`).toBeLessThanOrEqual(0.9)
  })

  test('au plus 15 points d’écart entre la meilleure et la pire classe', () => {
    const rates = HERO_IDS.map((h) => bestRate(h, guarded))
    expect(Math.max(...rates) - Math.min(...rates)).toBeLessThanOrEqual(0.15)
  })

  test.each(HERO_IDS)('%s a un type de château qu’il bat à plus de 90 % et un qu’il bat à moins de 60 %', (hero) => {
    const per = guarded.map((id) => best(hero, id))
    expect(per.some((x) => x > 0.9), 'un point fort').toBe(true)
    expect(per.some((x) => x < 0.6), 'un point faible').toBe(true)
  })

  test('chaque classe en combattant seulement reste dans une plage raisonnable (35 % à 90 %)', () => {
    for (const hero of HERO_IDS) {
      const rate = winRate(fight, hero, guarded)
      expect(rate, hero).toBeGreaterThanOrEqual(0.35)
      expect(rate, hero).toBeLessThanOrEqual(0.9)
    }
  })
})

describe('le triangle se voit dans les résultats', () => {
  test('l’épéiste craint les archers gardiens, l’archer les mages noirs, le mage la mêlée solide (chef)', () => {
    expect(winRate(fight, 'sword', ['bowmen'])).toBeLessThan(0.5)
    expect(winRate(fight, 'archer', ['darkmages'])).toBeLessThan(0.5)
    expect(winRate(fight, 'mage', ['chief'])).toBeLessThan(0.5)
  })

  test('et chacun domine son contraire : épéiste contre mages noirs, archer contre archers gardiens, mage contre archers gardiens', () => {
    expect(winRate(fight, 'sword', ['darkmages'])).toBeGreaterThanOrEqual(0.9)
    expect(winRate(fight, 'archer', ['bowmen'])).toBeGreaterThanOrEqual(0.9)
    expect(winRate(fight, 'mage', ['bowmen'])).toBeGreaterThanOrEqual(0.9)
  })
})

describe('foncer ne suffit pas', () => {
  test.each(HERO_IDS)('%s en « rush » gagne au plus 55 % des châteaux gardés', (hero) => {
    expect(winRate(rush, hero, guarded), hero).toBeLessThanOrEqual(0.55)
  })

  test('un gardien dans une porte barre la route : le rush ne passe jamais, le combat si', () => {
    for (const id of ['soldiers', 'bowmen', 'darkmages', 'shield-door', 'chief', 'march']) {
      for (const hero of HERO_IDS) expect(rush[hero][id]!.wins, `${hero} ${id}`).toBe(0)
    }
    expect(winRate(fight, 'sword', ['soldiers', 'shield-door', 'march'])).toBe(1)
  })

  test('sans gardien (pièges seuls), foncer marche aussi bien que combattre : seuls les gardiens font la différence', () => {
    for (const id of ['cycle-traps', 'blades-gates', 'mines-glue']) {
      for (const hero of HERO_IDS) expect(rush[hero][id]!.wins).toBe(fight[hero][id]!.wins)
    }
  })
})

describe('valeurs des gardiens', () => {
  test('les gardiens rapides rattrapent presque les héros : au moins 90 % de la vitesse de l’épéiste pour les mêlées', () => {
    expect(GUARDIANS.soldier.speed).toBeGreaterThanOrEqual(0.9 * HEROES.sword.speed)
    expect(GUARDIANS.chief.speed).toBeGreaterThanOrEqual(0.8 * HEROES.sword.speed)
  })

  test('aucun gardien ne dépasse la vitesse du héros le plus lent', () => {
    for (const kind of GUARDIAN_KINDS) expect(GUARDIANS[kind].speed, kind).toBeLessThanOrEqual(HEROES.sword.speed)
  })

  test('un château de niveau 1 plein (60 points) tient au moins six gardiens de base : de quoi le remplir', () => {
    expect(Math.floor(60 / GUARDIANS.soldier.cost)).toBeGreaterThanOrEqual(6)
  })
})
