import { describe, expect, test } from 'vitest'
import type { RaidResult, Replay } from '@castle-raid/sim'
import { ApiError, callApi, verifyCastleRaid, verifyRaid } from '../../client/src/api.ts'

const replay: Replay = { version: 1, seed: 1, inputs: [] }
const claimed: RaidResult = { status: 'timeout', ticks: 1800, hp: 100, hash: 1 }

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  }) as typeof fetch
}

describe('verifyRaid', () => {
  test('envoie le replay et le résultat annoncé en POST JSON', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const answer = { result: claimed, match: true }
    const out = await verifyRaid(replay, claimed, fakeFetch(200, answer, capture))
    expect(out).toEqual(answer)
    expect(capture.url).toBe('/api/raids/verify')
    expect(capture.init?.method).toBe('POST')
    expect(JSON.parse(String(capture.init?.body))).toEqual({ replay, claimed })
  })

  test('une erreur 400 devient une ApiError avec le motif du serveur', async () => {
    const error = await verifyRaid(replay, claimed, fakeFetch(400, { error: 'graine invalide' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe('graine invalide')
    expect(error.status).toBe(400)
  })

  test('une réponse qui n’est pas du JSON est signalée', async () => {
    const error = await verifyRaid(replay, claimed, fakeFetch(502, '<html>')).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(502)
  })

  test('un serveur injoignable donne un message clair', async () => {
    const failing = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await expect(verifyRaid(replay, claimed, failing)).rejects.toThrow('Serveur injoignable')
  })
})

describe('verifyCastleRaid', () => {
  test('ajoute l’identifiant du château au corps de la requête', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const answer = { result: claimed, match: true }
    expect(await verifyCastleRaid('AbCdEfGh', replay, claimed, fakeFetch(200, answer, capture))).toEqual(answer)
    expect(capture.url).toBe('/api/raids/verify')
    expect(JSON.parse(String(capture.init?.body))).toEqual({ replay, claimed, castleId: 'AbCdEfGh' })
  })

  test('château introuvable : l’erreur du serveur est transmise', async () => {
    const error = await verifyCastleRaid('nope', replay, claimed, fakeFetch(404, { error: 'Château introuvable.' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe('Château introuvable.')
    expect(error.status).toBe(404)
  })
})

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
})
