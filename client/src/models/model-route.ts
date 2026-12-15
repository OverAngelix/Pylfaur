// Lecteur des modèles : /model (liste), /model/effets (effets en situation) et /model/<identifiant>. Toute autre
// adresse appartient au jeu.
export type ModelRoute = { page: 'list' } | { page: 'effects' } | { page: 'model'; id: string }

export function parseModelPath(pathname: string): ModelRoute | null {
  const match = /^\/model(?:\/([^/]*))?\/?$/.exec(pathname)
  if (!match) return null
  if (match[1] === 'effets') return { page: 'effects' }
  return match[1] ? { page: 'model', id: match[1] } : { page: 'list' }
}
