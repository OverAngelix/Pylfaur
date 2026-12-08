// Session du joueur : jeton de connexion (valable 3 mois côté serveur) conservé dans le navigateur.
const STORAGE_KEY = 'castle-raid:session'

export interface Session {
  token: string
  username: string
  expiresAt: string
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function browserStorage(): Store | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

// Gardée en mémoire quand le stockage est refusé (navigation privée) : la session dure alors le temps de la page.
let memorySession: Session | null = null

function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false
  const s = value as Record<string, unknown>
  return typeof s.token === 'string' && typeof s.username === 'string' && typeof s.expiresAt === 'string'
}

export function loadSession(storage: Store | null = browserStorage(), now: Date = new Date()): Session | null {
  let session: Session | null = memorySession
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (isSession(parsed)) session = parsed
    }
  } catch {
    // stockage illisible ou contenu corrompu : on ignore
  }
  if (!session) return null
  if (new Date(session.expiresAt).getTime() <= now.getTime()) {
    clearSession(storage)
    return null
  }
  return session
}

export function saveSession(session: Session, storage: Store | null = browserStorage()): void {
  memorySession = session
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // écriture refusée : la session reste en mémoire
  }
}

export function clearSession(storage: Store | null = browserStorage()): void {
  memorySession = null
  try {
    storage?.removeItem(STORAGE_KEY)
  } catch {
    // rien à faire
  }
}
