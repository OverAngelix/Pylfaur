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
    name: 'Rétro-futur 1979',
    summary: 'Plastique beige et orange, écrans verts, bandes magnétiques',
    mood: { background: 0x1c1712, ambient: { color: 0xfff0d8, intensity: 1.3 }, sun: { color: 0xffffff, intensity: 2.0 }, lamp: { color: 0xffb23e, intensity: 2.5 } },
  },
  {
    id: 'b',
    name: 'Carte mère',
    summary: 'Le château est un circuit : pistes de cuivre, puces, condensateurs',
    mood: { background: 0x07120e, ambient: { color: 0xd8f0ff, intensity: 1.2 }, sun: { color: 0xffffff, intensity: 2.2 }, lamp: { color: 0x46e8ff, intensity: 2.5 } },
  },
  {
    id: 'c',
    name: 'Vitrail',
    summary: 'Verres de couleur lumineux sertis de plomb noir',
    mood: { background: 0x0d0b12, ambient: { color: 0xffffff, intensity: 1.0 }, sun: { color: 0xffffff, intensity: 1.6 } },
  },
  {
    id: 'd',
    name: 'Kintsugi',
    summary: 'Porcelaine et laque noire, fissures réparées à l’or',
    mood: { background: 0x17161b, ambient: { color: 0xffffff, intensity: 1.2 }, sun: { color: 0xfff4e0, intensity: 2.0 }, lamp: { color: 0xffd27a, intensity: 3 } },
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
