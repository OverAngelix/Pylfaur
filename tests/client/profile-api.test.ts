import { describe, expect, test } from 'vitest'
import { ApiError } from '../../client/src/api.ts'
import { fetchProfile, markTutorialSeen, setHero, upgradeCastle } from '../../client/src/profile-api.ts'

const base = { username: 'A', gold: 0, materials: 0, materialsCap: 50, trophies: 100, level: 1, newRaids: 0 }

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
}

describe('fetchProfile', () => {
  test('lit or, trophées et état du château avec le jeton', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const answer = {
      username: 'Alice', hero: 'sword', gold: 200, materials: 12, materialsCap: 100, trophies: 125, level: 2, newRaids: 3, tutorialSeen: false,
      castle: { id: 'AbCdEfGh', treasure: 800, treasureCap: 1000, shieldUntil: '2026-12-08T12:10:00.000Z' },
    }
    expect(await fetchProfile('tok', fakeFetch(200, answer, capture))).toEqual(answer)
    expect(capture.url).toBe('/api/profile')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
  })

  test('sans château, ou sans bouclier posé', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'mage', castle: null }))).castle).toBeNull()
    const noShield = { ...base, hero: 'archer', castle: { id: 'x', treasure: 1000, treasureCap: 1000, shieldUntil: null } }
    expect((await fetchProfile('tok', fakeFetch(200, noShield))).castle?.shieldUntil).toBeNull()
  })

  test('réponse incomplète ou erreur du serveur', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { username: 'A' })).catch((e) => e)).message).toContain('inattendue')
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', castle: { id: 3 } })).catch((e) => e)).message).toContain('inattendue')
    const error = await fetchProfile('tok', fakeFetch(401, { error: 'Connexion requise ou session expirée.' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
  })
})

describe('héros dans le profil', () => {
  test('lu avec le profil ; un héros inconnu ou absent est refusé', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'mage', castle: null }))).hero).toBe('mage')
    for (const hero of [undefined, 'dragon', 3]) {
      expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero, castle: null })).catch((e) => e)).message, String(hero)).toContain('inattendue')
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

describe('niveau et matériaux dans le profil', () => {
  test('lus avec le profil ; un niveau absent, hors table ou non entier est refusé', async () => {
    const ok = await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', level: 10, materials: 7, materialsCap: 500, castle: null }))
    expect([ok.level, ok.materials, ok.materialsCap]).toEqual([10, 7, 500])
    for (const level of [undefined, 0, 11, 2.5, '3']) {
      expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', level, castle: null })).catch((e) => e)).message, String(level)).toContain('inattendue')
    }
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', materials: undefined, castle: null })).catch((e) => e)).message).toContain('inattendue')
    const noCap = { ...base, hero: 'sword', castle: { id: 'x', treasure: 5, shieldUntil: null } }
    expect((await fetchProfile('tok', fakeFetch(200, noCap)).catch((e) => e)).message).toContain('inattendue')
  })
})

describe('upgradeCastle', () => {
  test('envoie la demande avec le jeton et renvoie le profil à jour', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const answer = { ...base, hero: 'sword', level: 2, gold: 100, materials: 5, materialsCap: 100, castle: null }
    const profile = await upgradeCastle('tok', fakeFetch(200, answer, capture))
    expect(profile).toMatchObject({ level: 2, gold: 100, materials: 5 })
    expect(capture.url).toBe('/api/castle/upgrade')
    expect(capture.init?.method).toBe('POST')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
  })

  test('un refus (409) garde le message du serveur et son statut', async () => {
    const refused = await upgradeCastle('tok', fakeFetch(409, { error: 'Pas assez d’or : il en faut 500.', code: 'not-enough-gold', needed: 500 })).catch((e) => e)
    expect(refused).toBeInstanceOf(ApiError)
    expect(refused.message).toBe('Pas assez d’or : il en faut 500.')
    expect(refused.status).toBe(409)
  })

  test('serveur injoignable, réponse inattendue', async () => {
    const failing = (async () => { throw new TypeError('offline') }) as unknown as typeof fetch
    expect((await upgradeCastle('tok', failing).catch((e) => e)).message).toBe('Serveur injoignable')
    expect((await upgradeCastle('tok', fakeFetch(200, { ok: true })).catch((e) => e)).message).toContain('inattendue')
  })
})

describe('tutoriel', () => {
  test('le profil dit s’il a été vu ; un serveur qui n’en parle pas ne l’impose pas', async () => {
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', castle: null }))).tutorialSeen).toBe(true)
    expect((await fetchProfile('tok', fakeFetch(200, { ...base, hero: 'sword', castle: null, tutorialSeen: false }))).tutorialSeen).toBe(false)
  })

  test('le marquer comme vu', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    await markTutorialSeen('tok', fakeFetch(200, { tutorialSeen: true }, capture))
    expect(capture.url).toBe('/api/profile/tutorial')
    expect(capture.init).toMatchObject({ method: 'PUT', headers: { authorization: 'Bearer tok' } })
  })
})
