import { describe, expect, test, vi } from 'vitest'
import { ApiError } from '../../client/src/api.ts'
import { fetchReplay } from '../../client/src/replay-api.ts'

const body = {
  raidId: 'r 1', role: 'defender', attacker: 'Bob', target: 'Alice', plan: { version: 1, rows: [] },
  replay: { version: 2, seed: 1, hero: 'sword', inputs: [] }, result: { status: 'won', ticks: 90, hp: 40, hash: 7 }, at: '2026-12-13T12:00:00.000Z',
}
const answering = (status: number, payload: unknown) => vi.fn(async () => new Response(JSON.stringify(payload), { status }))

describe('fetchReplay', () => {
  test('appelle la route du raid avec le jeton', async () => {
    const fetchImpl = answering(200, body)
    expect(await fetchReplay('tok', 'r 1', fetchImpl)).toEqual(body)
    expect(fetchImpl).toHaveBeenCalledWith('/api/raids/r%201/replay', { headers: { authorization: 'Bearer tok' } })
  })

  test.each([
    [404, 'Raid introuvable.'],
    [409, 'Ce replay date d’une ancienne version des règles.'],
    [410, 'Ce replay a été effacé (il est gardé 14 jours).'],
  ])('%i : le message du serveur remonte', async (status, error) => {
    await expect(fetchReplay('tok', 'r1', answering(status, { error }))).rejects.toMatchObject({ message: error, status })
  })

  test.each([
    ['vide', {}],
    ['rôle inconnu', { ...body, role: 'spectateur' }],
    ['sans plan', { ...body, plan: null }],
    ['résultat incomplet', { ...body, result: { status: 'won' } }],
  ])('réponse inattendue (%s)', async (_label, payload) => {
    await expect(fetchReplay('tok', 'r1', answering(200, payload))).rejects.toBeInstanceOf(ApiError)
  })
})
