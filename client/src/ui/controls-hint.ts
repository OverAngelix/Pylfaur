import { keyLabel, SKILLS, type Bindings } from '../input/bindings.ts'

// Une ligne du rappel de commandes affiché avant le premier geste : « Se déplacer » + ses touches ('/' = « ou »).
export interface HintRow {
  label: string
  keys: readonly string[]
}

// Les commandes du clavier, avec les touches réglées par le joueur. Au tactile, joystick et boutons se voient : pas de liste.
// Ne dit rien de la salle : le trésor se cherche.
export function controlsHint(bindings: Bindings, touch: boolean): HintRow[] {
  if (touch) return []
  return [
    { label: 'Se déplacer', keys: ['↑←↓→', '/', 'ZQSD', '/', 'WASD'] },
    { label: 'Attaquer', keys: [keyLabel(bindings, 'attack')] },
    { label: 'Compétences', keys: SKILLS.map((action) => keyLabel(bindings, action)) },
  ]
}
