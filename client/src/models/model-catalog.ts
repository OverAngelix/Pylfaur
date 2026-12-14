// Table des modèles 3D : un identifiant → un fichier de client/public/models/, remplaçable.
// Les fichiers de départ sont fabriqués par engine/tools/models (npm run models).

export type StyleId = 'a' | 'b' | 'c' | 'd' | 'e'
export type ObjectId =
  | 'room' | 'chest' | 'wall' | 'floor' | 'entrance' | 'barricade' | 'barricade-broken'
  | 'spikes' | 'fire' | 'glue' | 'gate' | 'blade-h' | 'blade-v' | 'mine'
  | 'hero-sword' | 'hero-archer' | 'hero-mage'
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

export type ObjectGroup = 'castle' | 'trap' | 'hero'

export const GROUPS: readonly { id: ObjectGroup; name: string }[] = [
  { id: 'castle', name: 'Château' },
  { id: 'trap', name: 'Pièges' },
  { id: 'hero', name: 'Héros' },
]

export interface ModelObject {
  id: ObjectId
  name: string
  group: ObjectGroup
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
    id: 'e',
    name: 'Béton futuriste',
    summary: 'Brutalisme, métal, lueurs rouges, contour encré',
    mood: { background: 0x1a1718, ambient: { color: 0xffe9e4, intensity: 1.2 }, sun: { color: 0xffffff, intensity: 2.0 }, lamp: { color: 0xff6a52, intensity: 3 } },
  },
]

export const OBJECTS: readonly ModelObject[] = [
  { id: 'room', name: 'Coin de salle', group: 'castle', maxTriangles: 40_000 },
  { id: 'chest', name: 'Coffre', group: 'castle', maxTriangles: 2_000 },
  { id: 'wall', name: 'Mur', group: 'castle', maxTriangles: 2_000 },
  { id: 'floor', name: 'Sol', group: 'castle', maxTriangles: 300 },
  { id: 'entrance', name: 'Entrée', group: 'castle', maxTriangles: 300 },
  { id: 'barricade', name: 'Barricade', group: 'castle', maxTriangles: 2_000 },
  { id: 'barricade-broken', name: 'Barricade abîmée', group: 'castle', maxTriangles: 2_000 },
  { id: 'spikes', name: 'Pointes', group: 'trap', maxTriangles: 2_000 },
  { id: 'fire', name: 'Brasier', group: 'trap', maxTriangles: 2_000 },
  { id: 'glue', name: 'Toile', group: 'trap', maxTriangles: 2_000 },
  { id: 'gate', name: 'Herse', group: 'trap', maxTriangles: 2_000 },
  { id: 'blade-h', name: 'Lame ↔', group: 'trap', maxTriangles: 2_000 },
  { id: 'blade-v', name: 'Lame ↕', group: 'trap', maxTriangles: 2_000 },
  { id: 'mine', name: 'Mine', group: 'trap', maxTriangles: 2_000 },
  { id: 'hero-sword', name: 'Épéiste', group: 'hero', maxTriangles: 22_000 },
  { id: 'hero-archer', name: 'Archer', group: 'hero', maxTriangles: 22_000 },
  { id: 'hero-mage', name: 'Mage', group: 'hero', maxTriangles: 22_000 },
]

export const MODELS: readonly ModelEntry[] = STYLES.flatMap((style) =>
  OBJECTS.map((object): ModelEntry => {
    const id: ModelId = `${style.id}-${object.id}`
    return { id, style, object, url: `/models/${id}.glb` }
  }),
)

export const findModel = (id: string): ModelEntry | undefined => MODELS.find((m) => m.id === id)
