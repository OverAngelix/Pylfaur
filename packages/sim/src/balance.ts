import { castleCost, emptyModularCastle } from './castle.ts'
import { HERO_IDS } from './content.ts'
import type { HeroId } from './content.ts'
import { playStyled } from './bots.ts'
import type { BotStyle } from './bots.ts'
import { parseRoom } from './room.ts'
import type { RoomSlot } from './rooms.ts'
import type { Room } from './types.ts'

// Banc d'essai de l'équilibrage : des châteaux de référence (un thème chacun), des robots par classe, des taux de victoire.
// Rien ici ne sert au jeu lui-même : c'est ce que les tests et le suivi lisent pour savoir si une classe domine.
export interface Scenario {
  id: string
  label: string
  room: Room
  // Points de défense consommés par le contenu (sans les murs ajoutés) : un château de référence reste dans un budget réaliste.
  cost: number
}

const N = null
const SQ = 'square' as const

// Salles carrées en ligne, de gauche à droite : la salle n occupe x de 1 + 8n à 7 + 8n ; départ en (1, 3), trésor au milieu du côté droit de la dernière.
// Les ajouts se donnent en coordonnées du château. Le plan n'est pas validé : seules les formes comptent (budget du niveau compris).
function line(rooms: number, cells: [number, number, string][]): { room: Room; cost: number } {
  const slots: RoomSlot[] = [...Array<RoomSlot>(rooms).fill(SQ), ...Array<RoomSlot>(12 - rooms).fill(N)]
  const rows = emptyModularCastle(slots).rows.map((row) => row.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  const joined = rows.map((row) => row.join(''))
  return { room: parseRoom(joined), cost: castleCost(joined) }
}

const scenario = (id: string, label: string, rooms: number, cells: [number, number, string][]): Scenario => ({ id, label, ...line(rooms, cells) })

// Cases de la porte entre la salle n et la suivante : (8 + 8n, 3). Un seul passage d'une case : un gardien solide posé là barre la route.
export const SCENARIOS: readonly Scenario[] = [
  scenario('soldiers', 'Trois soldats', 2, [[5, 2, '1'], [5, 4, '1'], [12, 3, '1']]),
  scenario('bowmen', 'Trois archers', 2, [[5, 2, '2'], [5, 4, '2'], [13, 3, '2']]),
  scenario('priests', 'Soldats soignés par des prêtres', 2, [[5, 3, '1'], [7, 3, '3'], [12, 2, '1'], [14, 4, '3']]),
  scenario('shield-door', 'Bouclier dans la porte, soldat derrière', 2, [[8, 3, '4'], [12, 3, '1']]),
  scenario('shield-wall', 'Deux boucliers et un archer', 2, [[8, 3, '4'], [12, 2, '4'], [14, 4, '2']]),
  scenario('chief', 'Le chef garde le trésor', 2, [[13, 3, '5']]),
  scenario('chief-guard', 'Chef et soldat', 2, [[5, 3, '1'], [13, 3, '5']]),
  scenario('cycle-traps', 'Pointes et brasiers', 2, [[4, 2, '^'], [4, 3, '^'], [4, 4, '^'], [11, 2, 'F'], [11, 3, 'F'], [11, 4, 'F']]),
  scenario('blades', 'Lames et herse', 2, [[4, 3, 'W'], [12, 3, 'V'], [5, 2, 'H'], [5, 4, 'H']]),
  scenario('mines-glue', 'Mines et toiles', 2, [[4, 3, 'X'], [5, 2, 'G'], [5, 4, 'G'], [11, 3, 'X'], [12, 2, 'G'], [12, 4, 'G']]),
  scenario('barricades', 'Barricades en série', 2, [[8, 3, 'B'], [4, 2, 'B'], [4, 3, 'B'], [4, 4, 'B']]),
  scenario('march', 'Longue marche : quatre salles, un soldat par salle et des pointes', 4, [[5, 3, '1'], [13, 2, '1'], [21, 4, '1'], [29, 3, '1'], [4, 2, '^'], [12, 4, '^'], [20, 2, '^']]),
  scenario('fortress', 'Forteresse : bouclier, archer, prêtre, soldats, pièges', 3, [[8, 3, '4'], [12, 2, '2'], [13, 4, '3'], [14, 3, '1'], [4, 3, '^'], [20, 3, 'F'], [21, 2, '1']]),
]

export interface Tally {
  wins: number
  runs: number
  // Somme des PV restants et des ticks, sur les victoires seulement.
  hp: number
  ticks: number
}

export type Report = Record<HeroId, Record<string, Tally>>

export function benchmark(scenarios: readonly Scenario[], seeds: readonly number[], style: BotStyle = 'fight', heroes: readonly HeroId[] = HERO_IDS): Report {
  const report = {} as Report
  for (const hero of heroes) {
    report[hero] = {}
    for (const scenario of scenarios) {
      const tally: Tally = { wins: 0, runs: 0, hp: 0, ticks: 0 }
      for (const seed of seeds) {
        const { result } = playStyled(scenario.room, seed, hero, style)
        tally.runs++
        if (result.status === 'won') {
          tally.wins++
          tally.hp += result.hp
          tally.ticks += result.ticks
        }
      }
      report[hero][scenario.id] = tally
    }
  }
  return report
}

// Taux de victoire (0 à 1) d'un héros sur un ensemble de scénarios, ou sur tous.
export function winRate(report: Report, hero: HeroId, only?: readonly string[]): number {
  let wins = 0
  let runs = 0
  for (const [id, tally] of Object.entries(report[hero])) {
    if (only && !only.includes(id)) continue
    wins += tally.wins
    runs += tally.runs
  }
  return runs === 0 ? 0 : wins / runs
}
