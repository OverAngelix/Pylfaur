import { describe, expect, test } from 'vitest'
import { emptyModularCastle, validateCastle } from '@castle-raid/sim'
import type { CastlePlan, RoomSlot } from '@castle-raid/sim'
import { NEW_ROOM, canAddRoom, canMoveRoom, canRemoveRoom, neighbourSlots, relayout } from '../../client/src/editor/castle-layout.ts'
import type { RoomSource } from '../../client/src/editor/castle-layout.ts'

const S = 'square' as const
const N = null
const grid = (...slots: RoomSlot[]): RoomSlot[] => [...slots, ...Array<RoomSlot>(12 - slots.length).fill(N)]
// 0 1 . .
// 4 5 . .   le carré par défaut
const SQUARE = grid(S, S, N, N, S, S)

function put(plan: CastlePlan, cells: [number, number, string][]): string[] {
  const rows = plan.rows.map((r) => r.split(''))
  for (const [x, y, tile] of cells) (rows[y] as string[])[x] = tile
  return rows.map((r) => r.join(''))
}
const identity = (rooms: readonly RoomSlot[]): RoomSource[] => rooms.map((r, slot) => (r === null ? NEW_ROOM : { from: slot, content: true }))
const tileAt = (rows: readonly string[], x: number, y: number) => rows[y]![x]

describe('relayout', () => {
  const base = emptyModularCastle(SQUARE)

  test('sans changement de salles : les mêmes lignes', () => {
    const rows = put(base, [[4, 2, '^'], [12, 3, '#'], [8, 3, '#']])
    expect(relayout(SQUARE, rows, SQUARE, identity(SQUARE))).toEqual(rows)
  })

  test('ajout d’une salle : contenu, murs et portes fermées conservés, nouvelle porte ouverte', () => {
    const rows = put(base, [[4, 2, '^'], [12, 3, '#'], [8, 3, '#']])
    const next = grid(S, S, S, N, S, S)
    const after = relayout(SQUARE, rows, next, identity(next).map((src, i) => (i === 2 ? NEW_ROOM : src)))
    expect(tileAt(after, 4, 2)).toBe('^')
    expect(tileAt(after, 12, 3)).toBe('#')
    expect(tileAt(after, 8, 3)).toBe('#') // porte fermée, toujours fermée
    expect(tileAt(after, 16, 3)).toBe('.') // nouvelle porte entre les cases 1 et 2
    expect(tileAt(after, 20, 3)).toBe('.')
    expect(after.join('').split('S')).toHaveLength(2)
    expect(after.join('').split('T')).toHaveLength(2)
    expect(after).toHaveLength(19)
    expect(after[0]).toHaveLength(33)
  })

  test('retrait d’une salle : son contenu disparaît, ses portes deviennent des murs, le trésor est reposé', () => {
    const rows = put(base, [[12, 9, '^'], [4, 2, '1']])
    const next = grid(S, S, N, N, S, N)
    const after = relayout(SQUARE, rows, next, identity(next))
    expect(tileAt(after, 12, 9)).toBe('#') // intérieur de la salle retirée
    expect(tileAt(after, 12, 6)).toBe('#') // porte entre 1 et 5
    expect(tileAt(after, 8, 9)).toBe('#') // porte entre 4 et 5
    expect(tileAt(after, 4, 2)).toBe('1')
    expect(tileAt(after, 7, 9)).toBe('T') // milieu du côté droit de la case 4, la dernière
    expect(tileAt(after, 15, 9)).toBe('#')
  })

  test('départ : il suit la première salle occupée, et ce qui était sur sa case est remplacé', () => {
    const noFirst = grid(N, S, N, N, S, S)
    const rows = relayout(SQUARE, put(base, [[9, 3, '^']]), noFirst, identity(noFirst))
    expect(tileAt(rows, 9, 3)).toBe('S')
    expect(tileAt(rows, 1, 3)).toBe('#')
    const back = relayout(noFirst, rows, SQUARE, identity(SQUARE).map((src, i) => (i === 0 ? NEW_ROOM : src)))
    expect(tileAt(back, 1, 3)).toBe('S')
    expect(tileAt(back, 9, 3)).toBe('.')
  })

  test('trésor : conservé s’il est dans une salle gardée hors du départ, sinon reposé dans la dernière', () => {
    const moved = put(base, [[15, 9, '.'], [12, 3, 'T']])
    const kept = relayout(SQUARE, moved, grid(S, S, S, N, S, S), identity(grid(S, S, S, N, S, S)).map((src, i) => (i === 2 ? NEW_ROOM : src)))
    expect(tileAt(kept, 12, 3)).toBe('T')
    expect(kept.join('').split('T')).toHaveLength(2)
    // La salle du trésor devient la première : il est reposé ailleurs.
    const noFirst = grid(N, S, N, N, S, S)
    const reposed = relayout(SQUARE, moved, noFirst, identity(noFirst))
    expect(tileAt(reposed, 12, 3)).toBe('.')
    expect(tileAt(reposed, 15, 9)).toBe('T')
  })

  test('déplacement : le contenu suit la salle, les portes de la salle déplacée repartent ouvertes', () => {
    const rows = put(base, [[4, 2, '^'], [8, 3, '#'], [3, 3, '#']])
    const next = grid(N, S, N, N, S, S, N, N, S)
    const sources = identity(next)
    sources[8] = { from: 0, content: true }
    const after = relayout(SQUARE, rows, next, sources)
    expect(tileAt(after, 4, 14)).toBe('^')
    expect(tileAt(after, 3, 15)).toBe('#') // le mur ajouté a suivi (3,3) → (3,15)
    expect(tileAt(after, 4, 2)).toBe('#') // l'ancienne salle est vide
    expect(tileAt(after, 8, 3)).toBe('#') // plus de salle de l'autre côté : mur
    expect(tileAt(after, 4, 12)).toBe('.') // porte entre les cases 4 et 8, ouverte
    expect(validateCastle({ version: 5, rooms: next, rows: after }).ok).toBe(true)
  })

  test('nouveau modèle sans contenu : l’intérieur repart à neuf, les portes voisines gardent leur état', () => {
    const rows = put(base, [[12, 3, '^'], [12, 6, '#']])
    const next = [...SQUARE]
    next[1] = 'arena'
    const sources = identity(next)
    sources[1] = { from: 1, content: false }
    const after = relayout(SQUARE, rows, next, sources)
    expect(tileAt(after, 12, 3)).toBe('.')
    expect(tileAt(after, 12, 6)).toBe('#')
    expect(tileAt(after, 9, 1)).toBe('#') // le coin de l'arène
  })

  test('un modèle changé malgré content: true est traité comme neuf', () => {
    const rows = put(base, [[12, 3, '^']])
    const next = [...SQUARE]
    next[1] = 'arena'
    expect(tileAt(relayout(SQUARE, rows, next, identity(next)), 12, 3)).toBe('.')
  })

  test('plan modulable invalide : erreur claire', () => {
    expect(() => relayout(SQUARE, base.rows, [S, S, S], [])).toThrow(RangeError)
  })
})

describe('règles de disposition', () => {
  test('voisines d’une case de la grille : côtés seulement, pas de passage à la ligne', () => {
    expect(neighbourSlots(0, 12)).toEqual([1, 4])
    expect(neighbourSlots(3, 12)).toEqual([2, 7])
    expect(neighbourSlots(5, 12)).toEqual([4, 6, 1, 9])
    expect(neighbourSlots(7, 12)).toEqual([6, 3, 11])
    expect(neighbourSlots(4, 5)).toEqual([])
  })

  test('ajout : une case vide qui touche une salle', () => {
    expect(canAddRoom(SQUARE, 2)).toBe(true)
    expect(canAddRoom(SQUARE, 8)).toBe(true)
    expect(canAddRoom(SQUARE, 3)).toBe(false)
    expect(canAddRoom(SQUARE, 7)).toBe(false) // en diagonale
    expect(canAddRoom(SQUARE, 1)).toBe(false) // déjà occupée
  })

  test('retrait : deux salles au minimum, un seul bloc', () => {
    expect(canRemoveRoom(SQUARE, 0)).toBe(true)
    expect(canRemoveRoom(SQUARE, 7)).toBe(false) // case vide
    expect(canRemoveRoom(grid(S, S), 0)).toBe(false)
    expect(canRemoveRoom(grid(S, S, S), 1)).toBe(false) // couperait la ligne
    expect(canRemoveRoom(grid(S, S, S), 2)).toBe(true)
  })

  test('déplacement : vers une case vide, château d’un seul bloc', () => {
    expect(canMoveRoom(SQUARE, 0, 8)).toBe(true)
    expect(canMoveRoom(SQUARE, 0, 3)).toBe(false)
    expect(canMoveRoom(SQUARE, 0, 1)).toBe(false)
    expect(canMoveRoom(SQUARE, 0, 0)).toBe(false)
    expect(canMoveRoom(grid(S, S, S), 1, 4)).toBe(false)
    expect(canMoveRoom(grid(S, S, S), 2, 6)).toBe(false) // 6 est en diagonale de 1
    expect(canMoveRoom(grid(S, S, S), 2, 5)).toBe(true)
  })
})
