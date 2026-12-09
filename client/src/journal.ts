import { signed } from './format.ts'
import type { ReceivedRaid, SentRaid } from './journal-api.ts'

export interface JournalLine {
  icon: string
  text: string
  // good : à mon avantage, bad : à mon détriment, neutral : sans effet
  tone: 'good' | 'bad' | 'neutral'
}

// Raid subi par mon château : « Bob a pillé 200 or de ton château · 🏆 −15 ».
export function describeReceived(raid: ReceivedRaid): JournalLine {
  if (raid.outcome === 'won') {
    return { icon: '⚔️', tone: 'bad', text: `${raid.attacker} a pillé ${raid.loot} or de ton château · 🏆 ${signed(raid.trophies)}` }
  }
  return { icon: '🛡️', tone: 'good', text: `Ton château a repoussé ${raid.attacker} · 🏆 ${signed(raid.trophies)}` }
}

// Raid lancé par moi.
export function describeSent(raid: SentRaid): JournalLine {
  if (raid.status !== 'finished') {
    return { icon: '⏱️', tone: 'bad', text: `Raid abandonné contre ${raid.target} · 🏆 ${signed(raid.trophies)}` }
  }
  if (raid.outcome === 'won') {
    return { icon: '💰', tone: 'good', text: `Tu as pillé ${raid.target} : +${raid.loot} or · 🏆 ${signed(raid.trophies)}` }
  }
  return { icon: '✖', tone: 'bad', text: `Raid raté contre ${raid.target} · 🏆 ${signed(raid.trophies)}` }
}
