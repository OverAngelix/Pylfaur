import { DOOR_CLOSE_COST, GUARDIANS, GUARDIAN_KINDS, ROOM_TEMPLATES, ROOM_TEMPLATE_IDS, TILE_COSTS, TRAPS, TRAP_KINDS, WALL_COST, freeCellsPerRoom, roomFloorCells } from '@castle-raid/sim'
import type { RoomTemplateId } from '@castle-raid/sim'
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
}

export const TOOL_LIST: readonly ToolInfo[] = [
  { tool: 'room', label: 'Salle', hint: 'Touche une salle pour changer son modèle', cost: 0, group: 'base' },
  { tool: 'wall', label: 'Mur', hint: `Ajoute un mur : ${WALL_COST} pts, ${DOOR_CLOSE_COST} pts pour fermer une porte`, cost: WALL_COST, group: 'base' },
  { tool: 'barricade', label: 'Barricade', hint: 'Se détruit en deux coups', cost: TILE_COSTS.B ?? 0, group: 'base' },
  { tool: 'treasure', label: 'Trésor', hint: 'Ce qu’il vient chercher (pas dans la première salle)', cost: 0, group: 'base' },
  { tool: 'erase', label: 'Gomme', hint: 'Efface une case', cost: 0, group: 'base' },
  ...TRAP_KINDS.map((kind): ToolInfo => ({ tool: kind, label: TRAP_LABEL[kind].label, hint: TRAP_LABEL[kind].hint, cost: TRAPS[kind].cost, group: 'trap' })),
  ...GUARDIAN_KINDS.map(
    (kind): ToolInfo => ({ tool: kind, label: GUARDIAN_LABEL[kind].label, hint: GUARDIAN_LABEL[kind].hint, cost: GUARDIANS[kind].cost, group: 'guardian' }),
  ),
]

export const REFUSAL_MESSAGES: Readonly<Record<Refusal, string>> = {
  border: 'Le contour du château ne se modifie pas.',
  protected: 'Le départ est fixe. Pour déplacer le trésor, utilise l’outil Trésor.',
  fixed: 'Ce mur fait partie de la salle : il ne se retire pas.',
  floor: 'Pose ça sur le sol d’une salle, pas sur une porte.',
  zone: 'Le trésor se pose dans l’une des trois dernières salles, pas sur une porte.',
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
  // Les modèles de chaque salle et la salle désignée (outil « Salle »).
  rooms: RoomTemplateId[]
  // Cases de sol encore vides dans chaque salle.
  freeCells: number[]
  focusSlot: number | null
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
    freeCells: freeCellsPerRoom(editor.roomTemplates, editor.plan.rows),
    focusSlot: editor.focusSlot,
  }
}

// Modèles proposés pour une salle : identifiant, nom et nombre de cases de sol libres à l'origine.
export const ROOM_CHOICES = ROOM_TEMPLATE_IDS.map((id) => ({
  id,
  label: ROOM_TEMPLATES[id].label,
  cells: roomFloorCells(id),
}))

export const SLOT_NAMES = ['Haut gauche', 'Haut droite', 'Bas gauche', 'Bas droite'] as const
