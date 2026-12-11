import { describe, expect, test } from 'vitest'
import { ApiError } from '../../client/src/api.ts'
import { fetchProfile, setHero } from '../../client/src/profile-api.ts'

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
}

describe('fetchProfile', () => {
  test('lit or, trophées et état du château avec le jeton', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const answer = { username: 'Alice', hero: 'sword', gold: 200, trophies: 125, castle: { id: 'AbCdEfGh', treasure: 800, shieldUntil: '2026-12-08T12:10:00.000Z' } }
    expect(await fetchProfile('tok', fakeFetch(200, answer, capture))).toEqual(answer)
    expect(capture.url).toBe('/api/profile')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
  })

  test('sans château, ou sans bouclier posé', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { username: 'A', hero: 'mage', gold: 0, trophies: 100, castle: null }))).castle).toBeNull()
    const noShield = { username: 'A', hero: 'archer', gold: 0, trophies: 100, castle: { id: 'x', treasure: 1000, shieldUntil: null } }
    expect((await fetchProfile('tok', fakeFetch(200, noShield))).castle?.shieldUntil).toBeNull()
  })

  test('réponse incomplète ou erreur du serveur', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { username: 'A' })).catch((e) => e)).message).toContain('inattendue')
    expect((await fetchProfile('tok', fakeFetch(200, { username: 'A', hero: 'sword', gold: 0, trophies: 1, castle: { id: 3 } })).catch((e) => e)).message).toContain('inattendue')
    const error = await fetchProfile('tok', fakeFetch(401, { error: 'Connexion requise ou session expirée.' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
  })
})

describe('héros dans le profil', () => {
  test('lu avec le profil ; un héros inconnu ou absent est refusé', async () => {
    const base = { username: 'A', gold: 0, trophies: 100, castle: null }
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'mage' }))).hero).toBe('mage')
    for (const hero of [undefined, 'dragon', 3]) {
      expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero })).catch((e) => e)).message, String(hero)).toContain('inattendue')
    }
  })
})

describe('setHero', () => {
  test('envoie le choix avec le jeton et renvoie le héros retenu', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    expect(await setHero('tok', 'archer', fakeFetch(200, { hero: 'archer' }, capture))).toBe('archer')
    expect(capture.url).toBe('/api/profile/hero')
    expect(capture.init?.method).toBe('PUT')
    expect(capture.init?.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok' })
    expect(JSON.parse(String(capture.init?.body))).toEqual({ hero: 'archer' })
  })

  test('refus du serveur et réponse inattendue', async () => {
    const refused = await setHero('tok', 'mage', fakeFetch(400, { error: 'Héros inconnu.' })).catch((e) => e)
    expect(refused.message).toBe('Héros inconnu.')
    expect(refused.status).toBe(400)
    expect((await setHero('tok', 'mage', fakeFetch(200, { hero: 'dragon' })).catch((e) => e)).message).toContain('inattendue')
  })
})
