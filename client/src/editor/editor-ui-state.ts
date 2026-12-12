import { CONTENT_UNLOCKS, DOOR_CLOSE_COST, GUARDIANS, GUARDIAN_KINDS, ROOM_TEMPLATES, ROOM_TEMPLATE_IDS, TILE_COSTS, TRAPS, TRAP_KINDS, WALL_COST, freeCellsPerRoom, roomFloorCells } from '@castle-raid/sim'
import type { RoomSlot } from '@castle-raid/sim'
import { GUARDIAN_LABEL } from '../scene/guardian-style.ts'
import { TRAP_LABEL } from '../scene/trap-style.ts'
import type { CastleEditor, Refusal, Tool } from './castle-editor.ts'

export interface ToolInfo {
  tool: Tool
  label: string
  hint: string
  // Points de défense consommés par case (0 : gratuit).
  cost: number
  // Les pièges et les gardiens ont chacun leur rangée dans le panneau.
  group: 'base' | 'trap' | 'guardian'
  // Niveau de château qui débloque l'outil (1 : dès le départ).
  unlockLevel: number
}

export const TOOL_LIST: readonly ToolInfo[] = [
  { tool: 'room', label: 'Salle', hint: 'Touche une salle pour changer son modèle', cost: 0, group: 'base', unlockLevel: 1 },
  { tool: 'wall', label: 'Mur', hint: `Ajoute un mur : ${WALL_COST} pts, ${DOOR_CLOSE_COST} pts pour fermer une porte`, cost: WALL_COST, group: 'base', unlockLevel: 1 },
  { tool: 'barricade', label: 'Barricade', hint: 'Se détruit en deux coups', cost: TILE_COSTS.B ?? 0, group: 'base', unlockLevel: CONTENT_UNLOCKS.B?.level ?? 1 },
  { tool: 'treasure', label: 'Trésor', hint: 'Ce qu’il vient chercher (pas dans la première salle)', cost: 0, group: 'base', unlockLevel: 1 },
  { tool: 'erase', label: 'Gomme', hint: 'Efface une case', cost: 0, group: 'base', unlockLevel: 1 },
  ...TRAP_KINDS.map((kind): ToolInfo => ({ tool: kind, label: TRAP_LABEL[kind].label, hint: TRAP_LABEL[kind].hint, cost: TRAPS[kind].cost, group: 'trap', unlockLevel: CONTENT_UNLOCKS[TRAPS[kind].char]?.level ?? 1 })),
  ...GUARDIAN_KINDS.map(
    (kind): ToolInfo => ({ tool: kind, label: GUARDIAN_LABEL[kind].label, hint: GUARDIAN_LABEL[kind].hint, cost: GUARDIANS[kind].cost, group: 'guardian', unlockLevel: CONTENT_UNLOCKS[GUARDIANS[kind].char]?.level ?? 1 }),
  ),
]

export const REFUSAL_MESSAGES: Readonly<Record<Refusal, string>> = {
  border: 'Le contour du château ne se modifie pas.',
  protected: 'Le départ est fixe. Pour déplacer le trésor, utilise l’outil Trésor.',
  fixed: 'Ce mur fait partie de la salle : il ne se retire pas.',
  floor: 'Pose ça sur le sol d’une salle, pas sur une porte.',
  zone: 'Le trésor se pose dans une autre salle que celle du départ, pas sur une porte.',
  locked: 'Pas encore débloqué : monte ton château de niveau à l’Atelier.',
  'rooms-max': 'Ton château a déjà toutes les salles que son niveau permet.',
  'rooms-min': 'Il faut au moins deux salles : le départ et le trésor.',
  'rooms-apart': 'Une salle se pose contre une autre salle, sur une case marquée +.',
  'rooms-cut': 'Les salles doivent rester d’un seul bloc : cela couperait le château en deux.',
  budget: 'Budget de défense épuisé : efface un mur, un piège, un gardien ou une barricade pour en poser un autre.',
}

// Ce que l'interface affiche, lu d'un coup : un instantané simple à comparer et à rendre.
export interface EditorUiState {
  tool: Tool
  cost: number
  budget: number
  remaining: number
  valid: boolean
  errors: string[]
  canUndo: boolean
  canRedo: boolean
  refusal: string | null
  // Les salles de la grille de 4 × 3 (null : case vide), leur nombre et le maximum permis.
  rooms: RoomSlot[]
  roomCount: number
  maxRooms: number
  // Cases de sol encore vides dans chaque salle (0 pour une case vide).
  freeCells: number[]
  // Outils de contenu verrouillés par le niveau.
  lockedTools: Tool[]
  // Salle désignée (outil « Salle »), si on peut la retirer, et salle en cours de déplacement.
  focusSlot: number | null
  canRemoveFocus: boolean
  movingSlot: number | null
}

export function readEditorState(editor: CastleEditor): EditorUiState {
  const validation = editor.validation
  return {
    tool: editor.tool,
    cost: editor.cost,
    budget: editor.budget,
    remaining: editor.remaining,
    valid: validation.ok,
    errors: validation.errors.map((e) => e.message),
    canUndo: editor.canUndo,
    canRedo: editor.canRedo,
    refusal: editor.lastRefusal ? REFUSAL_MESSAGES[editor.lastRefusal] : null,
    rooms: [...editor.roomTemplates],
    roomCount: editor.roomCount,
    maxRooms: editor.maxRooms,
    freeCells: freeCellsPerRoom(editor.roomTemplates, editor.plan.rows),
    lockedTools: TOOL_LIST.filter((t) => editor.isLocked(t.tool)).map((t) => t.tool),
    focusSlot: editor.focusSlot,
    canRemoveFocus: editor.focusSlot !== null && editor.canRemove(editor.focusSlot),
    movingSlot: editor.movingSlot,
  }
}

// Modèles proposés pour une salle : identifiant, nom et nombre de cases de sol libres à l'origine.
export const ROOM_CHOICES = ROOM_TEMPLATE_IDS.map((id) => ({
  id,
  label: ROOM_TEMPLATES[id].label,
  cells: roomFloorCells(id),
}))

// Nom d'une case de la grille de salles, pour l'interface : colonne et ligne, à partir de 1.
export const slotName = (slot: number): string => `colonne ${(slot % 4) + 1}, ligne ${Math.floor(slot / 4) + 1}`
