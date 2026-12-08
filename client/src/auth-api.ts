import { ApiError, callApi } from './api.ts'
import type { Session } from './session.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` })

function toSession(status: number, body: unknown): Session {
  const { token, username, expiresAt } = (body ?? {}) as Partial<Session>
  if (typeof token !== 'string' || typeof username !== 'string' || typeof expiresAt !== 'string') {
    throw new ApiError('Réponse inattendue du serveur', status)
  }
  return { token, username, expiresAt }
}

function post(path: string, username: string, password: string, fetchImpl: FetchFn): Promise<Session> {
  return callApi(fetchImpl, path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  }).then(({ status, body }) => toSession(status, body))
}

export const registerAccount = (username: string, password: string, fetchImpl: FetchFn = defaultFetch) =>
  post('/api/auth/register', username, password, fetchImpl)

export const login = (username: string, password: string, fetchImpl: FetchFn = defaultFetch) =>
  post('/api/auth/login', username, password, fetchImpl)

// Le jeton est-il encore accepté ? false s'il est refusé (expiré, supprimé) ; une ApiError si le serveur est injoignable.
export async function checkSession(token: string, fetchImpl: FetchFn = defaultFetch): Promise<boolean> {
  const { status } = await callApi(fetchImpl, '/api/auth/me', { headers: bearer(token) }, [401])
  return status !== 401
}

// Déconnexion : on prévient le serveur sans bloquer la déconnexion locale s'il ne répond pas.
export async function logout(token: string, fetchImpl: FetchFn = defaultFetch): Promise<void> {
  try {
    await callApi(fetchImpl, '/api/auth/logout', { method: 'POST', headers: bearer(token) }, [204])
  } catch {
    // le jeton expirera de lui-même
  }
}
