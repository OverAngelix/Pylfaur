import { GUARDIANS, GUARDIAN_KINDS, TILE_COSTS, TRAPS, TRAP_KINDS } from '@castle-raid/sim'
import { GUARDIAN_LABEL } from '../scene/guardian-style.ts'
import { TRAP_LABEL } from '../scene/trap-style.ts'
import type { CastleEditor, PaintResult, Tool } from './castle-editor.ts'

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
  { tool: 'wall', label: 'Mur', hint: 'Bloque le passage', cost: 0, group: 'base' },
  { tool: 'barricade', label: 'Barricade', hint: 'Se détruit en deux coups', cost: TILE_COSTS.B ?? 0, group: 'base' },
  { tool: 'start', label: 'Départ', hint: 'Où le pilleur entre', cost: 0, group: 'base' },
  { tool: 'treasure', label: 'Trésor', hint: 'Ce qu’il vient chercher', cost: 0, group: 'base' },
  { tool: 'erase', label: 'Gomme', hint: 'Efface une case', cost: 0, group: 'base' },
  ...TRAP_KINDS.map((kind): ToolInfo => ({ tool: kind, label: TRAP_LABEL[kind].label, hint: TRAP_LABEL[kind].hint, cost: TRAPS[kind].cost, group: 'trap' })),
  ...GUARDIAN_KINDS.map(
    (kind): ToolInfo => ({ tool: kind, label: GUARDIAN_LABEL[kind].label, hint: GUARDIAN_LABEL[kind].hint, cost: GUARDIANS[kind].cost, group: 'guardian' }),
  ),
]

type Refusal = Exclude<PaintResult, 'changed' | 'unchanged' | 'outside'>

export const REFUSAL_MESSAGES: Readonly<Record<Refusal, string>> = {
  border: 'Le contour du château ne se modifie pas.',
  protected: 'Pour déplacer le départ ou le trésor, utilise l’outil Départ ou Trésor.',
  budget: 'Budget de défense épuisé : efface un piège, un gardien ou une barricade pour en poser un autre.',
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
  }
}
