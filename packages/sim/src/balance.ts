import { castleCost, emptyModularCastle } from './castle.ts'
import { HERO_IDS } from './content.ts'
import type { HeroId } from './content.ts'
import { playStyled } from './bots.ts'
import type { BotStyle } from './bots.ts'
import { skillOptions } from './skills.ts'
import { DEFAULT_BUILD, TALENT_ROOTS, buyTalent, isSealed, talentNeighbors, talentNode } from './talents.ts'
import type { HeroBuild, TalentNode } from './talents.ts'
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

// La porte entre la salle n et la suivante est en (8 + 8n, 3) : un passage d'une case. On ne peut rien poser sur une porte, mais un gardien solide posé
// juste derrière, en (9 + 8n, 3), la barre tout autant.
export const SCENARIOS: readonly Scenario[] = [
  scenario('soldiers', 'Six soldats', 2, [[4, 2, '1'], [4, 4, '1'], [9, 3, '1'], [11, 2, '1'], [11, 4, '1'], [13, 3, '1']]),
  scenario('bowmen', 'Cinq archers', 2, [[5, 2, '2'], [5, 4, '2'], [9, 3, '2'], [11, 2, '2'], [14, 3, '2']]),
  scenario('darkmages', 'Quatre mages noirs', 2, [[5, 3, '6'], [9, 3, '6'], [12, 2, '6'], [12, 4, '6']]),
  scenario('support', 'Soldats soignés par des mages blancs', 2, [[4, 3, '1'], [9, 3, '1'], [6, 4, '1'], [7, 3, '3'], [11, 3, '1'], [13, 2, '1'], [14, 4, '3']]),
  scenario('shield-door', 'Bouclier dans la porte, soldats et archer derrière', 2, [[9, 3, '4'], [11, 2, '1'], [11, 4, '1'], [14, 3, '2'], [4, 3, '^'], [5, 2, '^'], [5, 4, '^']]),
  scenario('shield-wall', 'Deux boucliers, archer et mage noir', 2, [[9, 3, '4'], [12, 3, '4'], [10, 2, '2'], [14, 2, '6'], [14, 4, '1']]),
  scenario('chief', 'Le chef garde la porte, deux soldats derrière', 2, [[9, 3, '5'], [12, 2, '1'], [12, 4, '1']]),
  scenario('cycle-traps', 'Pointes et brasiers', 2, [[3, 2, '^'], [3, 3, '^'], [3, 4, '^'], [5, 2, '^'], [5, 3, '^'], [5, 4, '^'], [11, 2, 'F'], [11, 3, 'F'], [11, 4, 'F'], [13, 3, 'F']]),
  scenario('blades-gates', 'Lames et herses', 2, [[4, 3, 'W'], [6, 3, 'V'], [12, 3, 'V'], [14, 3, 'W'], [3, 2, 'H'], [3, 4, 'H'], [10, 2, 'H'], [10, 4, 'H']]),
  scenario('mines-glue', 'Mines et toiles', 2, [[4, 3, 'X'], [5, 2, 'G'], [5, 4, 'G'], [6, 3, 'X'], [11, 3, 'X'], [12, 2, 'G'], [12, 4, 'G'], [13, 3, 'X'], [4, 2, 'X'], [4, 4, 'X']]),
  scenario('barricades', 'Barricades en série et soldats', 2, [[4, 1, 'B'], [4, 2, 'B'], [4, 3, 'B'], [4, 4, 'B'], [4, 5, 'B'], [9, 3, 'B'], [12, 1, 'B'], [12, 2, 'B'], [12, 3, 'B'], [12, 4, 'B'], [12, 5, 'B'], [6, 3, '1'], [14, 3, '1']]),
  scenario('level1', 'Château de niveau 1 plein : soldats, pointes, toiles, barricades', 2, [[4, 2, '1'], [9, 3, '1'], [14, 2, '1'], [5, 3, '^'], [11, 3, '^'], [6, 4, '^'], [6, 2, 'G'], [13, 3, 'G'], [10, 3, 'B'], [12, 4, 'B']]),
  scenario('march', 'Longue marche : quatre salles, un garde par porte et des pointes', 4, [[9, 3, '1'], [17, 3, '2'], [25, 3, '1'], [29, 3, '2'], [4, 2, '^'], [4, 4, '^'], [12, 4, '^'], [20, 2, '^'], [28, 4, '^'], [6, 3, 'G'], [22, 3, 'G']]),
  scenario('fortress', 'Forteresse : bouclier, archer, mages, soldats, pièges', 3, [[9, 3, '4'], [12, 2, '2'], [13, 4, '3'], [14, 3, '1'], [11, 3, '6'], [4, 3, '^'], [5, 2, '^'], [20, 3, 'F'], [21, 2, '1'], [21, 4, '1'], [22, 3, '2'], [6, 3, 'X']]),
]

// Un build « type » : ce qu'un joueur ferait avec les points d'un niveau de héros. Il achète, dans l'ordre, le plus court chemin vers chaque objectif
// (nœuds non scellés seulement), tant qu'il lui reste des points ; un objectif trop cher est sauté, le suivant est tenté. Les compétences débloquées
// sont équipées à leur emplacement.
export interface Archetype {
  id: string
  hero: HeroId
  label: string
  goals: readonly string[]
}

export function planBuild(hero: HeroId, level: number, goals: readonly string[]): HeroBuild {
  let build = DEFAULT_BUILD
  for (const goal of goals) {
    const path = shortestPath(hero, new Set([...TALENT_ROOTS, ...build.talents]), goal)
    if (!path) continue
    let next = build
    for (const id of path) {
      const bought = buyTalent(hero, next, level, id)
      if (!bought.ok) {
        next = build
        break
      }
      next = bought.build
    }
    build = next
  }
  const slots: [number, number, number] = [0, 0, 0]
  for (const id of build.talents) {
    const unlock = (talentNode(hero, id) as TalentNode).unlock
    if (unlock) slots[unlock.slot] = unlock.option
  }
  return fillBuild(hero, level, { slots, talents: build.talents })
}

// Les points qui restent : le joueur type prend, parmi les nœuds achetables, d'abord les dégâts, puis la recharge, la portée, la durée, les effets, la vitesse et la vie.
const FILL_ORDER = ['dmg', 'cd', 'rad', 'dur', 'fx', 'spd', 'hp', 'heal']

function fillBuild(hero: HeroId, level: number, from: HeroBuild): HeroBuild {
  let build = from
  // Les bonus d'une compétence non équipée dorment : un joueur n'y met pas ses points.
  const equipped = new Set<string>(['gen', ...([0, 1, 2] as const).map((slot) => (skillOptions(hero, slot)[from.slots[slot]] as { id: string }).id)])
  for (;;) {
    const owned = new Set([...TALENT_ROOTS, ...build.talents])
    let best: TalentNode | null = null
    let bestRank = Infinity
    for (const id of new Set([...owned].flatMap((o) => talentNeighbors(hero, o)))) {
      if (owned.has(id)) continue
      const node = talentNode(hero, id)
      if (!node || isSealed(hero, node) || node.kind === 'skill' || node.kind === 'key' || node.unlock || !equipped.has(node.skill)) continue
      if (!buyTalent(hero, build, level, id).ok) continue
      const rank = FILL_ORDER.indexOf(node.tag) * 10 + node.cost
      if (rank < bestRank || (rank === bestRank && best !== null && node.id < best.id)) {
        best = node
        bestRank = rank
      }
    }
    if (!best) return build
    build = (buyTalent(hero, build, level, best.id) as { ok: true; build: HeroBuild }).build
  }
}

// Les nœuds à acheter depuis le centre pour atteindre un nœud (pour fabriquer un build de test ou d'essai) ; vide s'il est inatteignable.
export const pathTo = (hero: HeroId, goal: string): string[] => shortestPath(hero, new Set(TALENT_ROOTS), goal) ?? []

// Les nœuds à acheter, dans l'ordre, pour atteindre l'objectif depuis ce qu'on possède déjà ; null s'il est inatteignable.
function shortestPath(hero: HeroId, owned: ReadonlySet<string>, goal: string): string[] | null {
  if (owned.has(goal)) return []
  const node = talentNode(hero, goal)
  if (!node || isSealed(hero, node)) return null
  const parent = new Map<string, string | null>()
  const queue: string[] = []
  for (const id of owned) {
    parent.set(id, null)
    queue.push(id)
  }
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i] as string
    for (const next of talentNeighbors(hero, id)) {
      if (parent.has(next)) continue
      const n = talentNode(hero, next)
      if (!n || isSealed(hero, n)) continue
      parent.set(next, id)
      if (next === goal) {
        const path: string[] = []
        for (let at: string | null | undefined = goal; at && !owned.has(at); at = parent.get(at)) path.unshift(at)
        return path
      }
      queue.push(next)
    }
  }
  return null
}

// Des châteaux de haut niveau, que seul un héros bien monté doit pouvoir vaincre : ils servent à mesurer les builds, pas les héros de base.
export const HARD_SCENARIOS: readonly Scenario[] = [
  scenario('bastion', 'Bastion : deux boucliers, chef, mages et archers', 3, [[9, 3, '4'], [10, 2, '2'], [10, 4, '2'], [13, 3, '6'], [17, 3, '4'], [19, 2, '3'], [20, 3, '5'], [21, 4, '1'], [4, 3, '^'], [5, 2, '^'], [5, 4, '^'], [12, 3, 'F']]),
  scenario('gauntlet', 'Couloir de la mort : lames, herses, archers et soldats soignés', 3, [[4, 3, 'W'], [5, 2, '2'], [5, 4, '2'], [9, 3, '1'], [11, 3, '3'], [12, 2, '1'], [12, 4, '1'], [14, 3, 'V'], [17, 3, 'H'], [19, 3, '1'], [20, 2, '6'], [20, 4, '6'], [21, 3, '5']]),
  scenario('citadel', 'Citadelle : quatre salles, tous les gardiens et tous les pièges', 4, [[4, 3, '1'], [5, 2, 'X'], [6, 4, 'G'], [9, 3, '4'], [11, 2, '2'], [11, 4, '6'], [13, 3, 'F'], [17, 3, '4'], [19, 2, '3'], [19, 4, '1'], [21, 3, 'W'], [25, 3, '5'], [27, 2, '6'], [27, 4, '2'], [28, 3, '1'], [30, 3, 'X']]),
]

export interface Tally {
  wins: number
  runs: number
  // Somme des PV restants et des ticks, sur les victoires seulement.
  hp: number
  ticks: number
}

export type Report = Record<HeroId, Record<string, Tally>>

export function benchmark(scenarios: readonly Scenario[], seeds: readonly number[], style: BotStyle = 'fight', heroes: readonly HeroId[] = HERO_IDS, builds: Partial<Record<HeroId, HeroBuild>> = {}): Report {
  const report = {} as Report
  for (const hero of heroes) {
    report[hero] = {}
    for (const scenario of scenarios) {
      const tally: Tally = { wins: 0, runs: 0, hp: 0, ticks: 0 }
      for (const seed of seeds) {
        const { result } = playStyled(scenario.room, seed, hero, style, builds[hero] ?? DEFAULT_BUILD)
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
