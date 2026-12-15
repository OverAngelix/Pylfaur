import { formatDuration } from './format.ts'

// « Depuis ta dernière visite » : ce que l'Atelier a produit pendant que le joueur n'y était pas. Le navigateur retient les stocks vus en
// quittant l'Atelier ; à la visite suivante, la différence en plus est annoncée. Rien n'est envoyé au serveur.
export interface VisitSnapshot {
  at: number
  wood: number
  stone: number
}

// En dessous, on revient juste d'y passer : rien à annoncer.
export const MIN_AWAY_MS = 10 * 60_000

export interface VisitSummary {
  wood: number
  stone: number
  awayMs: number
}

// Seuls les gains comptent : ce qu'on a dépensé depuis (amélioration du château) ne les efface pas, ni ne les invente.
export function visitSummary(previous: VisitSnapshot | null, current: { wood: number; stone: number }, nowMs: number): VisitSummary | null {
  if (!previous || nowMs - previous.at < MIN_AWAY_MS) return null
  const wood = Math.max(0, current.wood - previous.wood)
  const stone = Math.max(0, current.stone - previous.stone)
  return wood === 0 && stone === 0 ? null : { wood, stone, awayMs: nowMs - previous.at }
}

export function summaryText(summary: VisitSummary): string {
  const gains = [summary.wood > 0 ? `+${summary.wood} bois` : null, summary.stone > 0 ? `+${summary.stone} pierre` : null].filter(Boolean)
  return `Depuis ta dernière visite, il y a ${formatDuration(summary.awayMs)} : ${gains.join(' et ')}.`
}

const key = (username: string): string => `pylfaur.workshop-visit.${username.toLowerCase()}`

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function loadVisit(username: string, storage: Pick<Storage, 'getItem'> | null = defaultStorage()): VisitSnapshot | null {
  try {
    const raw = storage?.getItem(key(username))
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<VisitSnapshot>
    const ok = [data.at, data.wood, data.stone].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
    return ok ? { at: data.at as number, wood: data.wood as number, stone: data.stone as number } : null
  } catch {
    return null
  }
}

// Navigateur sans stockage (navigation privée, quota) : on s'en passe, l'annonce n'est qu'un plus.
export function saveVisit(username: string, snapshot: VisitSnapshot, storage: Pick<Storage, 'setItem'> | null = defaultStorage()): void {
  try {
    storage?.setItem(key(username), JSON.stringify(snapshot))
  } catch {
    // ignoré
  }
}
