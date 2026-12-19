import { describe, expect, test } from 'vitest'
import { emptyCastle } from '@pylfaur/sim'
import { ApiError } from '../../client/src/api.ts'
import { finishRaid, startRaid } from '../../client/src/raids-api.ts'

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  }) as typeof fetch
}

const started = { raidId: 'AbCdEfGhIjKl', seed: 123456, hero: 'sword', build: { slots: [0, 0, 0], talents: [] }, castleId: 'CastleId', plan: emptyCastle(), expiresAt: '2026-06-01T12:05:00.000Z' }
const replay = { version: 2, hero: 'sword' as const, seed: 123456, inputs: [] }
const claimed = { status: 'timeout' as const, ticks: 1800, hp: 100, hash: 42 }

describe('startRaid', () => {
  test('demande un raid sur un château avec le jeton et reçoit la graine du serveur', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    const raid = await startRaid('tok', 'CastleId', fakeFetch(201, started, capture))
    expect(raid).toEqual(started)
    expect(capture.url).toBe('/api/raids/start')
    expect(capture.init?.method).toBe('POST')
    expect(capture.init?.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok' })
    expect(JSON.parse(String(capture.init?.body))).toEqual({ castleId: 'CastleId' })
  })

  test('transmet le héros temporaire avec le château', async () => {
    const capture: { init?: RequestInit } = {}
    await startRaid('tok', 'CastleId', fakeFetch(201, { ...started, hero: 'mage' }, capture), 'mage')
    expect(JSON.parse(String(capture.init?.body))).toEqual({ castleId: 'CastleId', hero: 'mage' })
  })

  test.each([
    [409, 'Ce château est protégé encore 6 min.'],
    [429, 'Tu as déjà pillé ce château 3 fois ces dernières 24 h.'],
    [400, 'Tu ne peux pas piller ton propre château.'],
    [404, 'Château introuvable.'],
  ])('refus %i : le message du serveur est transmis tel quel', async (status, message) => {
    const error = await startRaid('tok', 'x', fakeFetch(status, { error: message })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe(message)
    expect(error.status).toBe(status)
  })

  test('le build du héros fixé par le serveur est lu ; un serveur d’avant les builds donne celui de base', async () => {
    const boosted = { slots: [0, 0, 0], talents: ['g0R0'] }
    expect((await startRaid('tok', 'x', fakeFetch(201, { ...started, build: boosted }))).build).toEqual(boosted)
    const { build: _omitted, ...old } = started
    expect((await startRaid('tok', 'x', fakeFetch(201, old))).build).toEqual({ slots: [0, 0, 0], talents: [] })
  })

  test.each([
    ['talent inconnu', { slots: [0, 0, 0], talents: ['nope'] }],
    ['compétence inexistante', { slots: [4, 0, 0], talents: [] }],
    ['pas un build', 'build'],
    ['nul', null],
  ])('un build invalide est refusé (réponse inattendue) : %s', async (_name, build) => {
    expect((await startRaid('tok', 'x', fakeFetch(201, { ...started, build })).catch((e) => e)).message).toContain('inattendue')
  })

  test('un héros inconnu est refusé (réponse inattendue)', async () => {
    expect((await startRaid('tok', 'x', fakeFetch(201, { ...started, hero: 'dragon' })).catch((e) => e)).message).toContain('inattendue')
  })

  test('réponse incomplète ou serveur injoignable', async () => {
    expect((await startRaid('tok', 'x', fakeFetch(201, { raidId: 'a' })).catch((e) => e)).message).toContain('inattendue')
    const failing = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await expect(startRaid('tok', 'x', failing)).rejects.toThrow('Serveur injoignable')
  })
})

describe('finishRaid', () => {
  const answer = {
    result: claimed,
    match: true,
    settlement: { loot: 200, attackerDelta: 25, attackerTrophies: 25, gold: 200, shielded: true },
  }

  test('envoie replay et résultat annoncé sur l’adresse du raid, et renvoie le règlement', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    expect(await finishRaid('tok', 'AbCdEfGhIjKl', replay, claimed, fakeFetch(200, answer, capture))).toEqual(answer)
    expect(capture.url).toBe('/api/raids/AbCdEfGhIjKl/finish')
    expect(capture.init?.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer tok' })
    expect(JSON.parse(String(capture.init?.body))).toEqual({ replay, claimed })
  })

  test('l’identifiant du raid est encodé dans l’adresse', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    await finishRaid('tok', 'a/b', replay, claimed, fakeFetch(200, answer, capture))
    expect(capture.url).toBe('/api/raids/a%2Fb/finish')
  })

  test.each([
    [410, 'Ce raid a expiré : il fallait le terminer dans les 5 minutes.'],
    [409, 'Ce raid est déjà terminé.'],
    [400, 'La graine du replay n’est pas celle du raid.'],
  ])('refus %i : message du serveur transmis', async (status, message) => {
    const error = await finishRaid('tok', 'x', replay, claimed, fakeFetch(status, { error: message })).catch((e) => e)
    expect(error.message).toBe(message)
    expect(error.status).toBe(status)
  })

  test('réponse inattendue', async () => {
    expect((await finishRaid('tok', 'x', replay, claimed, fakeFetch(200, { ok: true })).catch((e) => e)).message).toContain('inattendue')
  })
})
