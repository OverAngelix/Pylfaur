// Lecteur des modèles : /model (liste) et /model/<identifiant>. Toute autre adresse appartient au jeu.
export type ModelRoute = { page: 'list' } | { page: 'model'; id: string }

export function parseModelPath(pathname: string): ModelRoute | null {
  const match = /^\/model(?:\/([^/]*))?\/?$/.exec(pathname)
  if (!match) return null
  return match[1] ? { page: 'model', id: match[1] } : { page: 'list' }
}
