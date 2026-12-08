import { describe, expect, test } from 'vitest'
import { emptyCastle } from '@castle-raid/sim'
import { ApiError } from '../../client/src/api.ts'
import { fetchMyCastle } from '../../client/src/castles-api.ts'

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
