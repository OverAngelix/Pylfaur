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

// Sépare le texte d'une ligne et sa variation de trophées, pour afficher celle-ci avec l'icône du jeu : « Bob a pillé… · 🏆 −15 ».
const TROPHY_SEPARATOR = ' · 🏆 '
export function splitTrophies(text: string): { text: string; trophies: string | null } {
  const at = text.lastIndexOf(TROPHY_SEPARATOR)
  if (at < 0) return { text, trophies: null }
  return { text: text.slice(0, at), trophies: text.slice(at + TROPHY_SEPARATOR.length) }
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

// Intitulé du jour d'une date ISO : « Aujourd'hui », « Hier », « Il y a 3 jours », puis la date.
export function dayLabel(iso: string, now: Date): string {
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return 'Date inconnue'
  const days = Math.round((startOfDay(now) - startOfDay(new Date(then))) / 86_400_000)
  if (days <= 0) return 'Aujourd’hui'
  if (days === 1) return 'Hier'
  if (days < 7) return `Il y a ${days} jours`
  return new Date(then).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
}

// Regroupe des lignes déjà triées (les plus récentes d'abord) par jour, dans le même ordre.
export function groupByDay<T extends { at: string }>(items: readonly T[], now: Date): { label: string; items: T[] }[] {
  const groups: { label: string; items: T[] }[] = []
  for (const item of items) {
    const label = dayLabel(item.at, now)
    const last = groups[groups.length - 1]
    if (last?.label === label) last.items.push(item)
    else groups.push({ label, items: [item] })
  }
  return groups
}
