import { describe, expect, test } from 'vitest'
import { MIN_AWAY_MS, loadVisit, saveVisit, summaryText, visitSummary } from '../../client/src/workshop-visit.ts'

const HOUR = 3_600_000
const NOW = Date.UTC(2026, 5, 1, 12)
const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data }
}

describe('visitSummary', () => {
  const before = { at: NOW - 6 * HOUR, wood: 100, stone: 200 }

  test('la différence en plus, avec le temps passé', () => {
    expect(visitSummary(before, { wood: 136, stone: 290 }, NOW)).toEqual({ wood: 36, stone: 90, awayMs: 6 * HOUR })
  })

  test('une seule ressource a augmenté : l’autre n’est pas annoncée', () => {
    const summary = visitSummary(before, { wood: 100, stone: 230 }, NOW)!
    expect(summary).toMatchObject({ wood: 0, stone: 30 })
    expect(summaryText(summary)).toBe('Depuis ta dernière visite, il y a 6 h 00 : +30 pierre.')
  })

  test('ce qui a été dépensé n’efface pas les gains des autres ressources, et ne s’annonce jamais', () => {
    expect(visitSummary(before, { wood: 10, stone: 260 }, NOW)).toMatchObject({ wood: 0, stone: 60 })
  })

  test('rien de nouveau, ou pas de visite précédente, ou retour trop rapide : pas d’annonce', () => {
    expect(visitSummary(before, { wood: 100, stone: 200 }, NOW)).toBeNull()
    expect(visitSummary(before, { wood: 5, stone: 5 }, NOW)).toBeNull()
    expect(visitSummary(null, { wood: 999, stone: 999 }, NOW)).toBeNull()
    expect(visitSummary({ ...before, at: NOW - MIN_AWAY_MS + 1 }, { wood: 999, stone: 999 }, NOW)).toBeNull()
    expect(visitSummary({ ...before, at: NOW - MIN_AWAY_MS }, { wood: 999, stone: 999 }, NOW)).not.toBeNull()
  })

  test('texte avec les deux ressources', () => {
    expect(summaryText({ wood: 36, stone: 90, awayMs: 45 * 60_000 })).toBe('Depuis ta dernière visite, il y a 45 min : +36 bois et +90 pierre.')
  })
})

describe('mémoire de la visite', () => {
  test('on retrouve ce qu’on a enregistré, sans tenir compte des majuscules du pseudo', () => {
    const storage = memory()
    saveVisit('Alice', { at: NOW, wood: 3, stone: 4 }, storage)
    expect(loadVisit('ALICE', storage)).toEqual({ at: NOW, wood: 3, stone: 4 })
    expect(loadVisit('bob', storage)).toBeNull()
  })

  test('une valeur abîmée est ignorée', () => {
    for (const raw of ['pas du json', '{}', '{"at":"hier","wood":1,"stone":1}', '{"at":1,"wood":-1,"stone":1}', 'null']) {
      const storage = { getItem: () => raw }
      expect(loadVisit('alice', storage), raw).toBeNull()
    }
  })

  test('sans stockage, ou stockage qui refuse : on s’en passe sans erreur', () => {
    expect(loadVisit('alice', null)).toBeNull()
    expect(() => saveVisit('alice', { at: 1, wood: 1, stone: 1 }, null)).not.toThrow()
    const full = { setItem: () => { throw new Error('quota') }, getItem: () => { throw new Error('refusé') } }
    expect(() => saveVisit('alice', { at: 1, wood: 1, stone: 1 }, full)).not.toThrow()
    expect(loadVisit('alice', full)).toBeNull()
  })
})
