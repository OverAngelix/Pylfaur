import { describe, expect, test } from 'vitest'
import { dayLabel, describeReceived, describeSent, groupByDay, splitTrophies } from '../../client/src/journal.ts'
import type { ReceivedRaid, SentRaid } from '../../client/src/journal-api.ts'

const received = (extra: Partial<ReceivedRaid>): ReceivedRaid => ({ id: 'r1', attacker: 'Bob', outcome: 'won', loot: 200, trophies: -15, at: '2026-12-08T12:00:00.000Z', unread: false, replayable: true, ...extra })
const sent = (extra: Partial<SentRaid>): SentRaid => ({
  id: 's1', target: 'Alice', status: 'finished', outcome: 'won', loot: 200, trophies: 25, at: '2026-12-08T12:00:00.000Z', replayable: true, ...extra,
})

describe('describeReceived', () => {
  test('château pillé : qui, combien d’or, trophées perdus', () => {
    expect(describeReceived(received({}))).toEqual({ icon: '⚔️', tone: 'bad', text: 'Bob a pillé 200 or de ton château · 🏆 −15' })
  })

  test('attaque repoussée : trophées gagnés', () => {
    for (const outcome of ['dead', 'timeout'] as const) {
      expect(describeReceived(received({ outcome, loot: 0, trophies: 10 }))).toEqual({
        icon: '🛡️',
        tone: 'good',
        text: 'Ton château a repoussé Bob · 🏆 +10',
      })
    }
  })

  test('trophées déjà à 0 : variation nulle', () => {
    expect(describeReceived(received({ trophies: 0 })).text).toContain('🏆 0')
  })
})

describe('describeSent', () => {
  test('pillage réussi', () => {
    expect(describeSent(sent({}))).toEqual({ icon: '💰', tone: 'good', text: 'Tu as pillé Alice : +200 or · 🏆 +25' })
  })

  test('raid raté', () => {
    for (const outcome of ['dead', 'timeout'] as const) {
      expect(describeSent(sent({ outcome, loot: 0, trophies: -10 }))).toEqual({ icon: '✖', tone: 'bad', text: 'Raid raté contre Alice · 🏆 −10' })
    }
  })

  test('raid abandonné ou expiré', () => {
    for (const status of ['abandoned', 'expired'] as const) {
      expect(describeSent(sent({ status, outcome: null, loot: 0, trophies: -10 }))).toEqual({
        icon: '⏱️',
        tone: 'bad',
        text: 'Raid abandonné contre Alice · 🏆 −10',
      })
    }
  })
})

describe('splitTrophies', () => {
  test('sépare le texte et la variation de trophées', () => {
    expect(splitTrophies('Bob a pillé 200 or · 🏆 −15')).toEqual({ text: 'Bob a pillé 200 or', trophies: '−15' })
    expect(splitTrophies(describeSent(sent({})).text)).toEqual({ text: 'Tu as pillé Alice : +200 or', trophies: '+25' })
  })

  test('sans trophée, le texte reste entier', () => {
    expect(splitTrophies('Rien à signaler')).toEqual({ text: 'Rien à signaler', trophies: null })
  })

  test('un pseudo qui contient le séparateur ne coupe pas au mauvais endroit', () => {
    expect(splitTrophies('x · 🏆 y a pillé · 🏆 +5')).toEqual({ text: 'x · 🏆 y a pillé', trophies: '+5' })
  })
})

describe('dayLabel et groupByDay', () => {
  const now = new Date(2026, 11, 14, 12, 0)
  const at = (day: number, hour = 12) => new Date(2026, 11, day, hour, 0).toISOString()

  test('aujourd’hui, hier, puis le nombre de jours, puis la date', () => {
    expect(dayLabel(at(14, 8), now)).toBe('Aujourd’hui')
    expect(dayLabel(at(13, 23), now)).toBe('Hier')
    expect(dayLabel(at(12), now)).toBe('Il y a 2 jours')
    expect(dayLabel(at(8), now)).toBe('Il y a 6 jours')
    expect(dayLabel(at(7), now)).toBe('7 décembre')
    expect(dayLabel(at(1), now)).toBe('1 décembre')
  })

  test('une date dans le futur ou illisible reste affichable', () => {
    expect(dayLabel(at(20), now)).toBe('Aujourd’hui')
    expect(dayLabel('pas une date', now)).toBe('Date inconnue')
  })

  test('minuit juste avant ou juste après : le jour change à minuit, pas à 24 h', () => {
    const late = new Date(2026, 11, 14, 0, 5)
    expect(dayLabel(new Date(2026, 11, 13, 23, 55).toISOString(), late)).toBe('Hier')
    expect(dayLabel(new Date(2026, 11, 14, 0, 1).toISOString(), late)).toBe('Aujourd’hui')
  })

  test('regroupe dans l’ordre, sans mélanger deux jours', () => {
    const items = [{ at: at(14, 10), n: 1 }, { at: at(14, 9), n: 2 }, { at: at(13, 20), n: 3 }, { at: at(10), n: 4 }]
    const groups = groupByDay(items, now)
    expect(groups.map((g) => g.label)).toEqual(['Aujourd’hui', 'Hier', 'Il y a 4 jours'])
    expect(groups.map((g) => g.items.map((i) => i.n))).toEqual([[1, 2], [3], [4]])
  })

  test('aucune ligne : aucun groupe', () => {
    expect(groupByDay([], now)).toEqual([])
  })
})

