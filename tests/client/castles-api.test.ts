import { describe, expect, test } from 'vitest'
import { emptyCastle } from '@castle-raid/sim'
import { ApiError } from '../../client/src/api.ts'
import { fetchCastle, fetchMyCastle, listOtherCastles, publishCastle } from '../../client/src/castles-api.ts'

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  }) as typeof fetch
}

describe('fetchMyCastle', () => {
  test('demande mon château avec mon identifiant et renvoie son plan', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const answer = { id: 'AbCdEfGh', plan: emptyCastle(), cost: 0 }
    const mine = await fetchMyCastle('alice-aaaaaaaaaaaaaaaa', fakeFetch(200, answer, capture))
    expect(mine).toEqual({ id: 'AbCdEfGh', plan: emptyCastle() })
    expect(capture.url).toBe('/api/castles/mine')
    expect(capture.init?.headers).toEqual({ 'x-player-id': 'alice-aaaaaaaaaaaaaaaa' })
  })

  test('aucun château publié : null', async () => {
    expect(await fetchMyCastle('alice-aaaaaaaaaaaaaaaa', fakeFetch(404, { error: 'Aucun château publié.' }))).toBeNull()
  })

  test('une erreur du serveur devient une ApiError avec son motif', async () => {
    const error = await fetchMyCastle('x', fakeFetch(400, { error: 'Identifiant invalide' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe('Identifiant invalide')
    expect(error.status).toBe(400)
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

  test('envoie le plan et la preuve avec mon identifiant ; 201 = créé', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const out = await publishCastle('alice-aaaaaaaaaaaaaaaa', emptyCastle(), proof, fakeFetch(201, { id: 'AbCdEfGh', cost: 0, result: {} }, capture))
    expect(out).toEqual({ id: 'AbCdEfGh', cost: 0, created: true })
    expect(capture.url).toBe('/api/castles')
    expect(capture.init?.method).toBe('POST')
    expect(capture.init?.headers).toEqual({ 'content-type': 'application/json', 'x-player-id': 'alice-aaaaaaaaaaaaaaaa' })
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
  test('renvoie les résumés, avec mon identifiant en en-tête', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const castles = [{ id: 'AbCdEfGh', cost: 40, updatedAt: '2026-12-07T18:00:00.000Z' }]
    expect(await listOtherCastles('bobby-bbbbbbbbbbbbbbbb', fakeFetch(200, { castles }, capture))).toEqual(castles)
    expect(capture.url).toBe('/api/castles')
    expect(capture.init?.headers).toEqual({ 'x-player-id': 'bobby-bbbbbbbbbbbbbbbb' })
  })

  test('liste vide acceptée, forme inattendue refusée', async () => {
    expect(await listOtherCastles('x', fakeFetch(200, { castles: [] }))).toEqual([])
    expect((await listOtherCastles('x', fakeFetch(200, {})).catch((e) => e)).message).toContain('inattendue')
    expect((await listOtherCastles('x', fakeFetch(200, { castles: [{ id: 1 }] })).catch((e) => e)).message).toContain('inattendue')
  })

  test('erreur du serveur', async () => {
    const error = await listOtherCastles('x', fakeFetch(400, { error: 'Identifiant invalide' })).catch((e) => e)
    expect(error.message).toBe('Identifiant invalide')
  })
})

describe('fetchCastle', () => {
  const answer = { id: 'AbCdEfGh', plan: emptyCastle(), cost: 0, mine: false, updatedAt: '2026-12-07T18:00:00.000Z' }

  test('lit un château par identifiant (encodé dans l’adresse)', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    expect(await fetchCastle('Ab/Cd', 'bobby-bbbbbbbbbbbbbbbb', fakeFetch(200, answer, capture))).toEqual(answer)
    expect(capture.url).toBe('/api/castles/Ab%2FCd')
  })

  test('introuvable : null ; forme inattendue : erreur', async () => {
    expect(await fetchCastle('nope', 'x', fakeFetch(404, { error: 'Château introuvable.' }))).toBeNull()
    expect((await fetchCastle('a', 'x', fakeFetch(200, { id: 'a' })).catch((e) => e)).message).toContain('inattendue')
  })
})
