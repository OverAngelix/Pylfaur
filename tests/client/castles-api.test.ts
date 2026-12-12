import { describe, expect, test } from 'vitest'
import { emptyCastle } from '@burgle-burg/sim'
import { ApiError } from '../../client/src/api.ts'
import { fetchCastle, fetchMyCastle, listOtherCastles, publishCastle } from '../../client/src/castles-api.ts'

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  }) as typeof fetch
}

describe('fetchMyCastle', () => {
  test('demande mon château avec mon jeton et renvoie son plan', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const answer = { id: 'AbCdEfGh', plan: emptyCastle(), cost: 0 }
    const mine = await fetchMyCastle('alice-token', fakeFetch(200, answer, capture))
    expect(mine).toEqual({ id: 'AbCdEfGh', plan: emptyCastle() })
    expect(capture.url).toBe('/api/castles/mine')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer alice-token' })
  })

  test('aucun château publié : null', async () => {
    expect(await fetchMyCastle('alice-token', fakeFetch(404, { error: 'Aucun château publié.' }))).toBeNull()
  })

  test('une erreur du serveur devient une ApiError avec son motif', async () => {
    const error = await fetchMyCastle('x', fakeFetch(401, { error: 'Connexion requise' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe('Connexion requise')
    expect(error.status).toBe(401)
  })

  test('réponse illisible ou inattendue, serveur injoignable', async () => {
    expect(await fetchMyCastle('x', fakeFetch(502, '<html>')).catch((e) => e)).toBeInstanceOf(ApiError)
    expect((await fetchMyCastle('x', fakeFetch(200, { id: 3 })).catch((e) => e)).message).toContain('inattendue')
    const failing = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await expect(fetchMyCastle('x', failing)).rejects.toThrow('Serveur injoignable')
  })
})

describe('publishCastle', () => {
  const proof = { version: 1, seed: 1, inputs: [{ tick: 0, mx: 127, my: 127, attack: false }] }

  test('envoie le plan et la preuve avec mon jeton ; 201 = créé', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const out = await publishCastle('alice-token', emptyCastle(), proof, fakeFetch(201, { id: 'AbCdEfGh', cost: 0, result: {} }, capture))
    expect(out).toEqual({ id: 'AbCdEfGh', cost: 0, created: true })
    expect(capture.url).toBe('/api/castles')
    expect(capture.init?.method).toBe('POST')
    expect(capture.init?.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer alice-token' })
    expect(JSON.parse(String(capture.init?.body))).toEqual({ plan: emptyCastle(), proof })
  })

  test('200 = château remplacé', async () => {
    const out = await publishCastle('x', emptyCastle(), proof, fakeFetch(200, { id: 'AbCdEfGh', cost: 40 }))
    expect(out.created).toBe(false)
  })

  test('un refus du serveur garde son motif', async () => {
    const error = await publishCastle('x', emptyCastle(), proof, fakeFetch(400, { error: 'La preuve ne réussit pas ce château : il faut le gagner avant de le publier.' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toContain('gagner avant de le publier')
    expect(error.status).toBe(400)
  })

  test('réponse inattendue ou serveur injoignable', async () => {
    expect((await publishCastle('x', emptyCastle(), proof, fakeFetch(201, { id: 5 })).catch((e) => e)).message).toContain('inattendue')
    const failing = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await expect(publishCastle('x', emptyCastle(), proof, failing)).rejects.toThrow('Serveur injoignable')
  })
})

describe('listOtherCastles', () => {
  test('renvoie les résumés, avec mon jeton en en-tête', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const castles = [
      { id: 'AbCdEfGh', cost: 40, updatedAt: '2026-12-07T18:00:00.000Z', owner: { username: 'Alice', trophies: 110, level: 4 }, loot: 200, available: true },
      {
        id: 'ZyXwVuTs',
        cost: 0,
        updatedAt: '2026-12-07T18:00:00.000Z',
        owner: { username: 'Carol', trophies: 90, level: 2 },
        loot: 160,
        available: false,
        reason: 'shielded',
        retryAfterMs: 360000,
      },
    ]
    expect(await listOtherCastles('bobby-token', fakeFetch(200, { castles }, capture))).toEqual(castles)
    expect(capture.url).toBe('/api/castles')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer bobby-token' })
  })

  test('liste vide acceptée, forme inattendue refusée', async () => {
    expect(await listOtherCastles('x', fakeFetch(200, { castles: [] }))).toEqual([])
    expect((await listOtherCastles('x', fakeFetch(200, {})).catch((e) => e)).message).toContain('inattendue')
    expect((await listOtherCastles('x', fakeFetch(200, { castles: [{ id: 1 }] })).catch((e) => e)).message).toContain('inattendue')
    // pseudo ou état de disponibilité manquants
    const partial = { id: 'a', cost: 0, updatedAt: 't', loot: 1, available: true }
    expect((await listOtherCastles('x', fakeFetch(200, { castles: [partial] })).catch((e) => e)).message).toContain('inattendue')
  })

  test('une raison inconnue est ignorée plutôt que de casser la liste', async () => {
    const castle = { id: 'a', cost: 0, updatedAt: 't', owner: { username: 'A', trophies: 1, level: 1 }, loot: 1, available: false, reason: 'autre-chose' }
    const [out] = await listOtherCastles('x', fakeFetch(200, { castles: [castle] }))
    expect(out?.available).toBe(false)
    expect(out?.reason).toBeUndefined()
  })

  test('erreur du serveur', async () => {
    const error = await listOtherCastles('x', fakeFetch(401, { error: 'Connexion requise' })).catch((e) => e)
    expect(error.message).toBe('Connexion requise')
  })
})

describe('fetchCastle', () => {
  const answer = { id: 'AbCdEfGh', plan: emptyCastle(), cost: 0, mine: false, updatedAt: '2026-12-07T18:00:00.000Z' }

  test('lit un château par identifiant (encodé dans l’adresse)', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    expect(await fetchCastle('Ab/Cd', 'bobby-token', fakeFetch(200, answer, capture))).toEqual(answer)
    expect(capture.url).toBe('/api/castles/Ab%2FCd')
  })

  test('introuvable : null ; forme inattendue : erreur', async () => {
    expect(await fetchCastle('nope', 'x', fakeFetch(404, { error: 'Château introuvable.' }))).toBeNull()
    expect((await fetchCastle('a', 'x', fakeFetch(200, { id: 'a' })).catch((e) => e)).message).toContain('inattendue')
  })
})
