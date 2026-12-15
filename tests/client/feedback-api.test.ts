import { describe, expect, test } from 'vitest'
import { ApiError } from '../../client/src/api.ts'
import { categoryLabel, deleteFeedback, fetchFeedback, sendFeedback, validateFeedback } from '../../client/src/feedback-api.ts'

interface Capture {
  url?: string
  init?: RequestInit
}
function fakeFetch(status: number, body: unknown, capture?: Capture): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(status === 204 ? null : JSON.stringify(body), { status })
  }) as typeof fetch
}

const item = { id: 'a1', username: 'alice', category: 'bug', message: 'Un bug.', context: { screen: 'menu' }, status: 'new', createdAt: '2026-06-01T12:00:00.000Z', handledAt: null }

describe('sendFeedback', () => {
  test('envoie catégorie, message et contexte avec le jeton', async () => {
    const capture: Capture = {}
    await sendFeedback('tok', { category: 'idea', message: 'Une idée.', context: { screen: 'menu', input: 'touch', width: 390, height: 844, version: '0.1.0' } }, fakeFetch(201, { id: 'x' }, capture))
    expect(capture.url).toBe('/api/feedback')
    expect(capture.init?.method).toBe('POST')
    expect(capture.init?.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok' })
    expect(JSON.parse(capture.init?.body as string)).toEqual({ category: 'idea', message: 'Une idée.', context: { screen: 'menu', input: 'touch', width: 390, height: 844, version: '0.1.0' } })
  })

  test('sans contexte joint, le champ n’est pas envoyé', async () => {
    const capture: Capture = {}
    await sendFeedback('tok', { category: 'bug', message: 'Un bug.', context: null }, fakeFetch(201, { id: 'x' }, capture))
    expect(Object.keys(JSON.parse(capture.init?.body as string))).toEqual(['category', 'message'])
  })

  test.each([[400, 'Trop court'], [429, 'Déjà 5 retours aujourd’hui'], [409, 'Même message']])('refus %i : le message du serveur est gardé', async (status, error) => {
    const refused = await sendFeedback('tok', { category: 'bug', message: 'x', context: null }, fakeFetch(status, { error })).catch((e) => e)
    expect(refused).toBeInstanceOf(ApiError)
    expect(refused.message).toBe(error)
    expect(refused.status).toBe(status)
  })
})

describe('fetchFeedback', () => {
  test('lit la page, avec les filtres dans l’adresse', async () => {
    const capture: Capture = {}
    const page = await fetchFeedback('tok', { status: 'new', category: 'bug', limit: 20 }, fakeFetch(200, { items: [item], total: 3, pending: 2 }, capture))
    expect(capture.url).toBe('/api/admin/feedback?status=new&category=bug&limit=20')
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
    expect(page).toEqual({ items: [item], total: 3, pending: 2 })
  })

  test('sans filtre, pas de point d’interrogation', async () => {
    const capture: Capture = {}
    await fetchFeedback('tok', {}, fakeFetch(200, { items: [], total: 0, pending: 0 }, capture))
    expect(capture.url).toBe('/api/admin/feedback')
  })

  test('une réponse mal formée est inattendue', async () => {
    for (const body of [{}, { items: 'x', total: 0, pending: 0 }, { items: [{ ...item, category: 'spam' }], total: 1, pending: 0 }, { items: [{ ...item, status: 'new2' }], total: 1, pending: 0 }, { items: [item], total: 'un', pending: 0 }]) {
      const error = await fetchFeedback('tok', {}, fakeFetch(200, body)).catch((e) => e)
      expect(error.message, JSON.stringify(body)).toContain('inattendue')
    }
  })

  test('403 : le refus du serveur remonte avec son statut', async () => {
    const error = await fetchFeedback('tok', {}, fakeFetch(403, { error: 'Réservé à l’administrateur.' })).catch((e) => e)
    expect([error.status, error.message]).toEqual([403, 'Réservé à l’administrateur.'])
  })
})

describe('validateFeedback et deleteFeedback', () => {
  test('valider envoie le statut et lit le retour mis à jour', async () => {
    const capture: Capture = {}
    const done = await validateFeedback('tok', 'a/1', fakeFetch(200, { ...item, status: 'validated', handledAt: '2026-06-01T13:00:00.000Z' }, capture))
    expect(capture.url).toBe('/api/admin/feedback/a%2F1')
    expect(capture.init?.method).toBe('PATCH')
    expect(JSON.parse(capture.init?.body as string)).toEqual({ status: 'validated' })
    expect(done).toMatchObject({ status: 'validated', handledAt: '2026-06-01T13:00:00.000Z' })
  })

  test('supprimer : 204 sans corps, 404 en erreur', async () => {
    const capture: Capture = {}
    await expect(deleteFeedback('tok', 'a1', fakeFetch(204, null, capture))).resolves.toBeUndefined()
    expect(capture.init?.method).toBe('DELETE')
    const missing = await deleteFeedback('tok', 'a1', fakeFetch(404, { error: 'Retour introuvable.' })).catch((e) => e)
    expect(missing.status).toBe(404)
  })
})

test('noms des catégories', () => {
  expect(['bug', 'idea', 'balance', 'other'].map((id) => categoryLabel(id as 'bug'))).toEqual(['Bug', 'Idée', 'Équilibrage', 'Autre'])
})
