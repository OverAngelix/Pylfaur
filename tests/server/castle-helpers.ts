import { PLAYABLE_LIMITS, emptyCastle, runRaid, validateCastle } from '@burgle-burg/sim'
import type { DatabaseSync } from 'node:sqlite'
import type { CastlePlan, Replay } from '@burgle-burg/sim'

export const ALICE = 'alice'
export const BOB = 'bobby'
export const PASSWORD = 'mot-de-passe-ok'

// Crée un compte sur l'application et renvoie son jeton.
export async function registerAccount(app: { inject: (opts: object) => Promise<{ statusCode: number; json: () => unknown }> }, username: string): Promise<string> {
  const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { username, password: PASSWORD } })
  if (res.statusCode !== 201) throw new Error(`inscription de test refusée (${res.statusCode})`)
  return (res.json() as { token: string }).token
}

// Comptes au niveau maximum : les tests de flux publient des châteaux riches (salles, pièges, gardiens) sans se soucier du niveau.
export function maxOutLevels(db: DatabaseSync): void {
  db.prepare('UPDATE accounts SET level = ?').run(10)
}

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` })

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
  const v = validateCastle(plan, PLAYABLE_LIMITS)
  if (!v.ok) throw new Error(`château de test invalide : ${v.errors[0]?.message}`)
  return v.room
}

// Château avec pièges et barricades, hors de la trajectoire de la course en diagonale (coût 24).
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
