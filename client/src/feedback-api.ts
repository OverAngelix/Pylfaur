import { ApiError, callApi } from './api.ts'
import { bearer } from './auth-api.ts'
import type { FeedbackContext } from './feedback-context.ts'

type FetchFn = typeof fetch
const defaultFetch: FetchFn = (...args) => fetch(...args)

export const FEEDBACK_CATEGORIES = [
  { id: 'bug', label: 'Bug' },
  { id: 'idea', label: 'Idée' },
  { id: 'balance', label: 'Équilibrage' },
  { id: 'other', label: 'Autre' },
] as const

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]['id']
export type FeedbackStatus = 'new' | 'validated'

// Mêmes bornes que le serveur : il refuse de toute façon ce qui sort de là.
export const FEEDBACK_MIN = 10
export const FEEDBACK_MAX = 1000

export const categoryLabel = (id: FeedbackCategory): string => FEEDBACK_CATEGORIES.find((c) => c.id === id)?.label ?? id

const json = { 'content-type': 'application/json' }

// Envoie un retour. Un refus (message trop court, quota de 5 par jour, doublon) est une ApiError dont le message dit quoi faire.
export async function sendFeedback(
  token: string,
  feedback: { category: FeedbackCategory; message: string; context: FeedbackContext | null },
  fetchImpl: FetchFn = defaultFetch,
): Promise<void> {
  const { category, message, context } = feedback
  await callApi(fetchImpl, '/api/feedback', {
    method: 'POST',
    headers: { ...json, ...bearer(token) },
    body: JSON.stringify({ category, message, ...(context ? { context } : {}) }),
  })
}

// --- Page admin ---------------------------------------------------------------------------------------------------------------

export interface FeedbackItem {
  id: string
  username: string
  category: FeedbackCategory
  message: string
  context: Partial<FeedbackContext> | null
  status: FeedbackStatus
  createdAt: string
  handledAt: string | null
}

export interface FeedbackPage {
  items: FeedbackItem[]
  // Retours de ce filtre, toutes pages confondues, et retours à traiter au total.
  total: number
  pending: number
}

const unexpected = (status?: number) => new ApiError('Réponse inattendue du serveur', status)
const CATEGORY_IDS: readonly string[] = FEEDBACK_CATEGORIES.map((c) => c.id)

function parseItem(raw: unknown): FeedbackItem | null {
  const r = (raw ?? {}) as Record<string, unknown>
  const context = typeof r.context === 'object' && r.context !== null && !Array.isArray(r.context) ? (r.context as Partial<FeedbackContext>) : null
  if (
    typeof r.id !== 'string' || typeof r.username !== 'string' || typeof r.message !== 'string' || typeof r.createdAt !== 'string' ||
    typeof r.category !== 'string' || !CATEGORY_IDS.includes(r.category) || (r.status !== 'new' && r.status !== 'validated') ||
    (r.handledAt !== null && typeof r.handledAt !== 'string')
  ) {
    return null
  }
  return {
    id: r.id, username: r.username, category: r.category as FeedbackCategory, message: r.message, context,
    status: r.status, createdAt: r.createdAt, handledAt: r.handledAt,
  }
}

export interface FeedbackFilter {
  status?: FeedbackStatus
  category?: FeedbackCategory
  limit?: number
  offset?: number
}

export async function fetchFeedback(token: string, filter: FeedbackFilter = {}, fetchImpl: FetchFn = defaultFetch): Promise<FeedbackPage> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filter)) if (value !== undefined) query.set(key, String(value))
  const suffix = query.size > 0 ? `?${query}` : ''
  const { status, body } = await callApi(fetchImpl, `/api/admin/feedback${suffix}`, { headers: bearer(token) })
  const b = (body ?? {}) as Record<string, unknown>
  if (!Array.isArray(b.items) || typeof b.total !== 'number' || typeof b.pending !== 'number') throw unexpected(status)
  const items = b.items.map(parseItem)
  if (items.some((item) => item === null)) throw unexpected(status)
  return { items: items as FeedbackItem[], total: b.total, pending: b.pending }
}

// « Lu et pris en compte ».
export async function validateFeedback(token: string, id: string, fetchImpl: FetchFn = defaultFetch): Promise<FeedbackItem> {
  const { status, body } = await callApi(fetchImpl, `/api/admin/feedback/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { ...json, ...bearer(token) },
    body: JSON.stringify({ status: 'validated' }),
  })
  const item = parseItem(body)
  if (!item) throw unexpected(status)
  return item
}

// Suppression définitive.
export async function deleteFeedback(token: string, id: string, fetchImpl: FetchFn = defaultFetch): Promise<void> {
  await callApi(fetchImpl, `/api/admin/feedback/${encodeURIComponent(id)}`, { method: 'DELETE', headers: bearer(token) }, [204])
}
