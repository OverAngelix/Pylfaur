// Table des modèles 3D : un identifiant → un fichier de client/public/models/, remplaçable.
// Les fichiers de départ sont fabriqués par engine/tools/models (npm run models).

export type StyleId = 'a' | 'b' | 'c' | 'd' | 'e'
export type ObjectId = 'room' | 'chest' | 'wall' | 'floor' | 'barricade'
export type ModelId = `${StyleId}-${ObjectId}`

// Ambiance du lecteur : le donjon sombre et le béton surnaturel se jugent sous leur lumière.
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

// Lumière du jeu (scene/room-scene.ts) : ce que l'on voit ici sera ce que l'on verra en raid.
const GAME_MOOD: Mood = { background: 0x14161c, ambient: { color: 0xffffff, intensity: 1.4 }, sun: { color: 0xffffff, intensity: 2.2 } }

export const STYLES: readonly ModelStyle[] = [
  { id: 'a', name: 'Figurine', summary: 'Formes rondes et trapues, couleurs franches', mood: GAME_MOOD },
  { id: 'b', name: 'Facettes', summary: 'Low-poly anguleux, pierre, bois et fer', mood: GAME_MOOD },
  { id: 'c', name: 'Carton découpé', summary: 'Décors de théâtre en papier', mood: GAME_MOOD },
  {
    id: 'd',
    name: 'Donjon sombre',
    summary: 'Pierre foncée, fer noir, torches',
    mood: { background: 0x0b0a10, ambient: { color: 0x8f96c8, intensity: 0.9 }, sun: { color: 0xbfc8ff, intensity: 1.0 }, lamp: { color: 0xff8a3a, intensity: 9 } },
  },
  {
    id: 'e',
    name: 'Béton surnaturel',
    summary: 'Brutalisme, blocs en lévitation, lueurs rouges, contour encré',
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
