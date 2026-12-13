import { describe, expect, test } from 'vitest'
import { ApiError } from '../../client/src/api.ts'
import { fetchReceivedRaids, fetchSentRaids } from '../../client/src/journal-api.ts'

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
}

const received = { id: 'r1', attacker: 'Bob', outcome: 'won', loot: 200, trophies: -15, at: '2026-12-08T12:00:00.000Z', unread: true, replayable: true }
const sent = { id: 's1', target: 'Alice', status: 'finished', outcome: 'won', loot: 200, trophies: 25, at: '2026-12-08T12:00:00.000Z', replayable: true }

describe('fetchReceivedRaids', () => {
  test('lit les raids subis avec le jeton', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    expect(await fetchReceivedRaids('tok', fakeFetch(200, { raids: [received] }, capture))).toEqual([received])
    expect(capture.url).toBe('/api/raids/received')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
  })

  test('liste vide acceptée, formes inattendues refusées', async () => {
    expect(await fetchReceivedRaids('tok', fakeFetch(200, { raids: [] }))).toEqual([])
    for (const body of [{}, { raids: 'non' }, { raids: [{ id: 1 }] }, { raids: [{ ...received, outcome: 'autre' }] }]) {
      expect((await fetchReceivedRaids('tok', fakeFetch(200, body)).catch((e) => e)).message, JSON.stringify(body)).toContain('inattendue')
    }
  })

  test('401 : l’erreur garde son statut', async () => {
    const error = await fetchReceivedRaids('tok', fakeFetch(401, { error: 'Connexion requise' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
  })
})

describe('fetchSentRaids', () => {
  test('lit les raids lancés, y compris un raid abandonné sans résultat', async () => {
    const abandoned = { ...sent, id: 's2', status: 'abandoned', outcome: null, loot: 0, trophies: -10 }
    const capture: { url?: string; init?: RequestInit } = {}
    expect(await fetchSentRaids('tok', fakeFetch(200, { raids: [sent, abandoned] }, capture))).toEqual([sent, abandoned])
    expect(capture.url).toBe('/api/raids/sent')
  })

  test('statut inconnu ou champ manquant refusé', async () => {
    expect((await fetchSentRaids('tok', fakeFetch(200, { raids: [{ ...sent, status: 'autre' }] })).catch((e) => e)).message).toContain('inattendue')
    expect((await fetchSentRaids('tok', fakeFetch(200, { raids: [{ id: 'x' }] })).catch((e) => e)).message).toContain('inattendue')
  })
})
