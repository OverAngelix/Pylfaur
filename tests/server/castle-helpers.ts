import { emptyCastle, runRaid, validateCastle } from '@castle-raid/sim'
import type { CastlePlan, Replay } from '@castle-raid/sim'

export const ALICE = 'alice-aaaaaaaaaaaaaaaa'
export const BOB = 'bobby-bbbbbbbbbbbbbbbb'

function put(plan: CastlePlan, cells: [number, number, string][]): CastlePlan {
  const rows = plan.rows.map((r) => r.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return { version: plan.version, rows: rows.map((r) => r.join('')) }
}

// Course en diagonale : du départ (en haut à gauche), le héros glisse le long du bas jusqu'au trésor.
export function diagonalProof(seed = 1): Replay {
  return { version: 1, seed, inputs: [{ tick: 0, mx: 127, my: 127, attack: false }] }
}

export function roomOf(plan: CastlePlan) {
  const v = validateCastle(plan)
  if (!v.ok) throw new Error(`château de test invalide : ${v.errors[0]?.message}`)
  return v.room
}

// Château avec pièges et barricades, hors de la trajectoire de la course en diagonale (coût 40).
export function castleWithObstacles(): CastlePlan {
  return put(emptyCastle(), [[10, 2, '^'], [11, 2, '^'], [12, 2, '^'], [3, 6, 'B'], [4, 6, 'B']])
}

// Mur presque complet : la seule ouverture est en haut, la course en diagonale n'y arrive jamais.
export function castleBlockingTheDiagonal(): CastlePlan {
  return put(emptyCastle(), [2, 3, 4, 5, 6, 7].map((y): [number, number, string] => [7, y, '#']))
}

export function expectWins(plan: CastlePlan, proof: Replay): void {
  if (runRaid(roomOf(plan), proof).status !== 'won') throw new Error('la preuve de test devrait gagner')
}
