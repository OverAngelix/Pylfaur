// Identifiant anonyme du joueur, tiré au hasard une fois et conservé dans le navigateur, en attendant les comptes.
// Il reconnaît le propriétaire d'un château auprès du serveur : ce n'est pas une authentification.
const STORAGE_KEY = 'castle-raid:player-id'

// Même forme que ce que le serveur accepte (16 à 64 caractères).
const PLAYER_ID = /^[A-Za-z0-9_-]{16,64}$/

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function createPlayerId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function browserStorage(): Store | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

// Identifiant gardé en mémoire seulement quand il n'a pas pu être enregistré (navigation privée) :
// il vit alors le temps de la page, mais reste le même d'un appel à l'autre.
let memoryId: string | null = null

export function getPlayerId(storage: Store | null = browserStorage()): string {
  try {
    const saved = storage?.getItem(STORAGE_KEY)
    if (saved && PLAYER_ID.test(saved)) return saved
  } catch {
    // stockage illisible : on utilise celui de la mémoire ou on en crée un
  }
  const id = memoryId ?? createPlayerId()
  let persisted = false
  try {
    if (storage) {
      storage.setItem(STORAGE_KEY, id)
      persisted = true
    }
  } catch {
    // écriture refusée
  }
  memoryId = persisted ? null : id
  return id
}

// Pour les tests : oublie l'identifiant gardé en mémoire.
export function resetMemoryPlayerId(): void {
  memoryId = null
}
