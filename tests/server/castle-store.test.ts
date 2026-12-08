import { beforeEach, describe, expect, test } from 'vitest'
import { emptyCastle } from '@castle-raid/sim'
import { CastleStore } from '../../server/src/castle-store.ts'
import { openDatabase } from '../../server/src/db.ts'
import { ALICE, BOB, castleWithObstacles, diagonalProof } from './castle-helpers.ts'

let tick = 0
// Secondes écoulées ajoutées à l'horloge de test, en plus de la seconde gagnée à chaque lecture.
let elapsedSeconds = 0
let db: ReturnType<typeof openDatabase>
let store: CastleStore
beforeEach(() => {
  tick = 0
  elapsedSeconds = 0
  db = openDatabase(':memory:')
  store = new CastleStore(db, () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++ + elapsedSeconds)))
})

describe('CastleStore', () => {
  test('publier crée un château retrouvable par identifiant et par propriétaire', () => {
    const plan = castleWithObstacles()
    const { id, created } = store.publish(ALICE, plan, 40, diagonalProof())
    expect(created).toBe(true)
    expect(id).toMatch(/^[A-Za-z0-9_-]{8}$/)
    expect(store.get(id)).toMatchObject({ id, ownerId: ALICE, plan, cost: 40, proof: diagonalProof() })
    expect(store.getByOwner(ALICE)?.id).toBe(id)
  })

  test('publier à nouveau remplace le château et garde le même identifiant', () => {
    const first = store.publish(ALICE, emptyCastle(), 0, diagonalProof())
    const second = store.publish(ALICE, castleWithObstacles(), 40, diagonalProof(2))
    expect(second).toEqual({ id: first.id, created: false })
    const stored = store.get(first.id)!
    expect(stored.plan).toEqual(castleWithObstacles())
    expect(stored.cost).toBe(40)
    expect(stored.createdAt).not.toBe(stored.updatedAt)
    expect(store.listOthers(BOB)).toHaveLength(1)
  })

  test('chaque propriétaire a son château', () => {
    const a = store.publish(ALICE, emptyCastle(), 0, diagonalProof())
    const b = store.publish(BOB, emptyCastle(), 0, diagonalProof())
    expect(a.id).not.toBe(b.id)
  })

  test('introuvable : null', () => {
    expect(store.get('inconnu')).toBeNull()
    expect(store.getByOwner(ALICE)).toBeNull()
  })

  test('listOthers exclut le propriétaire, trie du plus récent au plus ancien et respecte la limite', () => {
    const a = store.publish(ALICE, emptyCastle(), 0, diagonalProof())
    const b = store.publish(BOB, emptyCastle(), 5, diagonalProof())
    const c = store.publish('carol-cccccccccccccccc', emptyCastle(), 10, diagonalProof())
    expect(store.listOthers(ALICE).map((x) => x.id)).toEqual([c.id, b.id])
    expect(store.listOthers(BOB).map((x) => x.id)).toEqual([c.id, a.id])
    expect(store.listOthers(ALICE, 1).map((x) => x.id)).toEqual([c.id])
    expect(store.listOthers('personne-ddddddddddddddd')).toHaveLength(3)
  })

  test('republier remonte le château en tête de liste', () => {
    const a = store.publish(ALICE, emptyCastle(), 0, diagonalProof())
    store.publish(BOB, emptyCastle(), 0, diagonalProof())
    store.publish(ALICE, emptyCastle(), 0, diagonalProof())
    expect(store.listOthers('carol-cccccccccccccccc')[0]?.id).toBe(a.id)
  })

  test('la liste ne donne ni propriétaire ni plan', () => {
    store.publish(ALICE, emptyCastle(), 0, diagonalProof())
    expect(Object.keys(store.listOthers(BOB)[0]!).sort()).toEqual(['cost', 'id', 'updatedAt'])
  })
})

describe('trésor et bouclier', () => {
  test('un château neuf a un trésor plein et pas de bouclier', () => {
    const { id } = store.publish(ALICE, emptyCastle(), 0, diagonalProof())
    expect(store.economyOf(id)).toEqual({ treasure: 1000, shieldUntil: null })
  })

  test('château inconnu : null', () => {
    expect(store.economyOf('inconnu')).toBeNull()
  })

  test('le revenu passif se calcule à la lecture, sans rien écrire', () => {
    const { id } = store.publish(ALICE, emptyCastle(), 0, diagonalProof())
    db.prepare('UPDATE castles SET treasure = 500').run()
    elapsedSeconds = 3600
    expect(store.economyOf(id)?.treasure).toBe(600)
    expect(db.prepare('SELECT treasure FROM castles').get()).toEqual({ treasure: 500 })
    elapsedSeconds = 100 * 3600
    expect(store.economyOf(id)?.treasure).toBe(1000)
  })

  test('republier garde le trésor, le bouclier et l’instant du dernier revenu', () => {
    const { id } = store.publish(ALICE, emptyCastle(), 0, diagonalProof())
    db.prepare("UPDATE castles SET treasure = 300, shield_until = '2030-01-01T00:00:00.000Z'").run()
    const before = db.prepare('SELECT treasure_at FROM castles').get()
    store.publish(ALICE, castleWithObstacles(), 40, diagonalProof(2))
    expect(db.prepare('SELECT treasure, shield_until, treasure_at FROM castles').get()).toEqual({
      treasure: 300,
      shield_until: '2030-01-01T00:00:00.000Z',
      ...before,
    })
    expect(store.economyOf(id)?.shieldUntil).toBe('2030-01-01T00:00:00.000Z')
  })
})
