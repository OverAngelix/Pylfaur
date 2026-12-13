import { describe, expect, test } from 'vitest'
import { describeReceived, describeSent } from '../../client/src/journal.ts'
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
