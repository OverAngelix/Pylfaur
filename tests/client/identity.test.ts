import { beforeEach, describe, expect, test } from 'vitest'
import { createPlayerId, getPlayerId, resetMemoryPlayerId } from '../../client/src/identity.ts'

const SERVER_RULE = /^[A-Za-z0-9_-]{16,64}$/

function memoryStorage(initial?: string) {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set('castle-raid:player-id', initial)
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

beforeEach(() => resetMemoryPlayerId())

describe('createPlayerId', () => {
  test('respecte la règle du serveur et change à chaque appel', () => {
    const ids = new Set(Array.from({ length: 50 }, () => createPlayerId()))
    expect(ids.size).toBe(50)
    for (const id of ids) expect(id).toMatch(SERVER_RULE)
  })
})

describe('getPlayerId', () => {
  test('crée un identifiant au premier appel, puis le retrouve', () => {
    const storage = memoryStorage()
    const first = getPlayerId(storage)
    expect(first).toMatch(SERVER_RULE)
    expect(storage.data.get('castle-raid:player-id')).toBe(first)
    expect(getPlayerId(storage)).toBe(first)
  })

  test('reprend celui d’une visite précédente', () => {
    expect(getPlayerId(memoryStorage('alice-aaaaaaaaaaaaaaaa'))).toBe('alice-aaaaaaaaaaaaaaaa')
  })

  test('remplace un identifiant enregistré mais invalide', () => {
    const storage = memoryStorage('trop court!')
    const id = getPlayerId(storage)
    expect(id).toMatch(SERVER_RULE)
    expect(storage.data.get('castle-raid:player-id')).toBe(id)
  })

  test('sans stockage, l’identifiant reste stable le temps de la page', () => {
    const id = getPlayerId(null)
    expect(id).toMatch(SERVER_RULE)
    expect(getPlayerId(null)).toBe(id)
  })

  test('si l’écriture échoue, l’identifiant reste le même d’un appel à l’autre', () => {
    const refusing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('plein')
      },
    }
    const id = getPlayerId(refusing)
    expect(getPlayerId(refusing)).toBe(id)
  })

  test('si la lecture échoue aussi, on s’en sort', () => {
    const broken = {
      getItem: () => {
        throw new Error('refusé')
      },
      setItem: () => {
        throw new Error('refusé')
      },
    }
    expect(getPlayerId(broken)).toMatch(SERVER_RULE)
  })
})
