import { describe, expect, test } from 'vitest'
import { ApiError, callApi } from '../../client/src/api.ts'

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  }) as typeof fetch
}

describe('callApi', () => {
  test('un statut autorisé n’est pas une erreur, même sans corps JSON', async () => {
    const out = await callApi(fakeFetch(404, ''), '/x', {}, [404])
    expect(out.status).toBe(404)
  })

  test('un statut non autorisé sans corps JSON lisible est une erreur claire', async () => {
    const error = await callApi(fakeFetch(500, 'boom'), '/x', {}).catch((e) => e)
    expect(error.message).toContain('illisible')
    expect(error.status).toBe(500)
  })

  test('envoie la requête telle quelle et rend le corps de la réponse', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const out = await callApi(fakeFetch(200, { ok: true }, capture), '/api/x', { method: 'POST' })
    expect(out.body).toEqual({ ok: true })
    expect(capture.url).toBe('/api/x')
    expect(capture.init?.method).toBe('POST')
  })

  test('une erreur 400 devient une ApiError avec le motif du serveur', async () => {
    const error = await callApi(fakeFetch(400, { error: 'graine invalide' }), '/x', {}).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe('graine invalide')
    expect(error.status).toBe(400)
  })

  test('un serveur injoignable donne un message clair', async () => {
    const failing = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await expect(callApi(failing, '/x', {})).rejects.toThrow('Serveur injoignable')
  })
})
