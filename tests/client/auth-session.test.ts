import { beforeEach, describe, expect, test } from 'vitest'
import { clearSession, loadSession, saveSession } from '../../client/src/session.ts'
import type { Session } from '../../client/src/session.ts'

function memoryStorage(initial?: string) {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set('burgle-burg:session', initial)
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  }
}

const session: Session = { token: 'tok-' + 'a'.repeat(40), username: 'alice', expiresAt: '2026-03-01T00:00:00.000Z' }
const before = new Date('2026-01-01T00:00:00Z')

beforeEach(() => clearSession(memoryStorage()))

describe('session', () => {
  test('enregistrée puis retrouvée', () => {
    const storage = memoryStorage()
    saveSession(session, storage)
    expect(loadSession(storage, before)).toEqual(session)
  })

  test('aucune session au départ', () => {
    expect(loadSession(memoryStorage(), before)).toBeNull()
  })

  test('une session expirée est oubliée et effacée du stockage', () => {
    const storage = memoryStorage()
    saveSession(session, storage)
    expect(loadSession(storage, new Date('2026-03-01T00:00:00.000Z'))).toBeNull()
    expect(storage.data.size).toBe(0)
    expect(loadSession(storage, before)).toBeNull()
  })

  test('se déconnecter efface la session', () => {
    const storage = memoryStorage()
    saveSession(session, storage)
    clearSession(storage)
    expect(loadSession(storage, before)).toBeNull()
  })

  test.each([['pas du json'], ['null'], ['{"token":3}'], ['[]']])('un contenu corrompu (%s) est ignoré', (raw) => {
    expect(loadSession(memoryStorage(raw), before)).toBeNull()
  })

  test('sans stockage (navigation privée), la session reste en mémoire le temps de la page', () => {
    saveSession(session, null)
    expect(loadSession(null, before)).toEqual(session)
    clearSession(null)
    expect(loadSession(null, before)).toBeNull()
  })

  test('un stockage qui refuse l’écriture ne perd pas la session', () => {
    const refusing = { ...memoryStorage(), setItem: () => { throw new Error('quota') } }
    saveSession(session, refusing)
    expect(loadSession(refusing, before)).toEqual(session)
  })

  test('un stockage illisible ne plante pas', () => {
    const broken = { getItem: () => { throw new Error('refusé') }, setItem: () => {}, removeItem: () => { throw new Error('refusé') } }
    expect(loadSession(broken, before)).toBeNull()
    expect(() => clearSession(broken)).not.toThrow()
  })
})
