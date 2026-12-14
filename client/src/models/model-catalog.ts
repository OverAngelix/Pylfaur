// Table des modèles 3D : un identifiant → un fichier de client/public/models/, remplaçable.
// Les fichiers de départ sont fabriqués par engine/tools/models (npm run models).

export type StyleId = 'a' | 'b' | 'c' | 'd' | 'e'
export type ObjectId = 'room' | 'chest' | 'wall' | 'floor' | 'barricade'
export type ModelId = `${StyleId}-${ObjectId}`

// Ambiance du lecteur : un style se juge sous sa lumière.
export interface Mood {
  background: number
  ambient: { color: number; intensity: number }
  sun: { color: number; intensity: number }
  lamp?: { color: number; intensity: number }
}

export interface ModelStyle {
  id: StyleId
  name: string
  summary: string
  mood: Mood
}

export interface ModelObject {
  id: ObjectId
  name: string
  // Au-delà, le modèle pèserait trop sur téléphone (vérifié par les tests).
  maxTriangles: number
}

export interface ModelEntry {
  id: ModelId
  style: ModelStyle
  object: ModelObject
  url: string
}

export const STYLES: readonly ModelStyle[] = [
  {
    id: 'a',
    name: 'Station orbitale',
    summary: 'Panneaux blancs, hublots, bandes de danger',
    mood: { background: 0x0d111a, ambient: { color: 0xdfe8ff, intensity: 1.3 }, sun: { color: 0xffffff, intensity: 2.1 }, lamp: { color: 0x5ab8ff, intensity: 2 } },
  },
  {
    id: 'b',
    name: 'Carte mère',
    summary: 'Le château est un circuit : pistes de cuivre, puces, condensateurs',
    mood: { background: 0x07120e, ambient: { color: 0xd8f0ff, intensity: 1.2 }, sun: { color: 0xffffff, intensity: 2.2 }, lamp: { color: 0x46e8ff, intensity: 2.5 } },
  },
  {
    id: 'c',
    name: 'Néon arcade',
    summary: 'Noir profond, arêtes magenta et cyan',
    mood: { background: 0x07060f, ambient: { color: 0xb9a8ff, intensity: 1.2 }, sun: { color: 0xffffff, intensity: 1.2 } },
  },
  {
    id: 'd',
    name: 'Vivant et mécanique',
    summary: 'Os, câbles, membranes et lueurs vertes',
    mood: { background: 0x100b0e, ambient: { color: 0xffe4e0, intensity: 1.2 }, sun: { color: 0xfff2e8, intensity: 1.9 }, lamp: { color: 0x6bff9a, intensity: 2.5 } },
  },
  {
    id: 'e',
    name: 'Béton futuriste',
    summary: 'Brutalisme, métal, lueurs rouges, contour encré',
    mood: { background: 0x1a1718, ambient: { color: 0xffe9e4, intensity: 1.2 }, sun: { color: 0xffffff, intensity: 2.0 }, lamp: { color: 0xff6a52, intensity: 3 } },
  },
]

export const OBJECTS: readonly ModelObject[] = [
  { id: 'room', name: 'Coin de salle', maxTriangles: 40_000 },
  { id: 'chest', name: 'Coffre', maxTriangles: 2_000 },
  { id: 'wall', name: 'Mur', maxTriangles: 2_000 },
  { id: 'floor', name: 'Sol', maxTriangles: 300 },
  { id: 'barricade', name: 'Barricade', maxTriangles: 2_000 },
]

export const MODELS: readonly ModelEntry[] = STYLES.flatMap((style) =>
  OBJECTS.map((object): ModelEntry => {
    const id: ModelId = `${style.id}-${object.id}`
    return { id, style, object, url: `/models/${id}.glb` }
  }),
)

export const findModel = (id: string): ModelEntry | undefined => MODELS.find((m) => m.id === id)
