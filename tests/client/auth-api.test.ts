import { describe, expect, test } from 'vitest'
import { ApiError } from '../../client/src/api.ts'
import { checkSession, login, logout, registerAccount } from '../../client/src/auth-api.ts'

function fakeFetch(status: number, body: unknown, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (capture) Object.assign(capture, { url, init })
    return new Response(status === 204 ? null : typeof body === 'string' ? body : JSON.stringify(body), { status })
  }) as typeof fetch
}

const answer = { token: 'tok', username: 'Alice', expiresAt: '2026-04-01T00:00:00.000Z' }

describe('registerAccount / login', () => {
  test.each([
    ['registerAccount', registerAccount, '/api/auth/register'],
    ['login', login, '/api/auth/login'],
  ])('%s envoie pseudo et mot de passe et renvoie la session', async (_n, call, url) => {
    const capture: { url?: string; init?: RequestInit } = {}
    const session = await call('Alice', 'secret-1234', fakeFetch(200, answer, capture))
    expect(session).toEqual(answer)
    expect(capture.url).toBe(url)
    expect(capture.init?.method).toBe('POST')
    expect(JSON.parse(capture.init?.body as string)).toEqual({ username: 'Alice', password: 'secret-1234' })
  })

  test('un refus garde le motif du serveur et son statut', async () => {
    const error = await login('Alice', 'x', fakeFetch(401, { error: 'Pseudo ou mot de passe incorrect (4 tentatives restantes sur 5).' })).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toContain('4 tentatives restantes')
    expect(error.status).toBe(401)
  })

  test('compte bloqué (429)', async () => {
    const error = await login('Alice', 'x', fakeFetch(429, { error: 'Trop d’échecs : réessaie dans 15 min.' })).catch((e) => e)
    expect(error.status).toBe(429)
    expect(error.message).toContain('15 min')
  })

  test('réponse incomplète, serveur injoignable', async () => {
    expect((await login('a', 'b', fakeFetch(200, { token: 'tok' })).catch((e) => e)).message).toContain('inattendue')
    const failing = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await expect(login('a', 'b', failing)).rejects.toThrow('Serveur injoignable')
  })
})

describe('checkSession', () => {
  test('vrai quand le jeton est accepté, avec le jeton en en-tête', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    expect(await checkSession('tok', fakeFetch(200, { username: 'Alice' }, capture))).toBe(true)
    expect(capture.init?.headers).toEqual({ authorization: 'Bearer tok' })
  })

  test('faux quand il est refusé', async () => {
    expect(await checkSession('tok', fakeFetch(401, { error: 'expirée' }))).toBe(false)
  })

  test('une panne du serveur n’est pas un refus : l’erreur remonte', async () => {
    await expect(checkSession('tok', fakeFetch(500, { error: 'panne' }))).rejects.toBeInstanceOf(ApiError)
  })
})

describe('logout', () => {
  test('prévient le serveur avec le jeton', async () => {
    const capture: { url?: string; init?: RequestInit } = {}
    await logout('tok', fakeFetch(204, null, capture))
    expect(capture.url).toBe('/api/auth/logout')
    expect(capture.init).toMatchObject({ method: 'POST', headers: { authorization: 'Bearer tok' } })
  })

  test('ne bloque jamais, même hors ligne', async () => {
    const failing = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await expect(logout('tok', failing)).resolves.toBeUndefined()
  })
})
