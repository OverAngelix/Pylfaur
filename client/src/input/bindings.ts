export const ACTIONS = ['attack', 'skill1', 'skill2', 'skill3'] as const
export type Action = typeof ACTIONS[number]
export const SKILLS = ['skill1', 'skill2', 'skill3'] as const
export const ACTION_NAMES = { attack: 'Attaquer', skill1: 'Compétence 1', skill2: 'Compétence 2', skill3: 'Compétence 3' }
export interface Binding { code: string; label: string }
export type Bindings = Partial<Record<Action, Binding>>

const defaults = { attack: ['Space'], skill1: ['Digit1', 'Numpad1'], skill2: ['Digit2', 'Numpad2'], skill3: ['Digit3', 'Numpad3'] }
const labels = { attack: 'Espace', skill1: '1', skill2: '2', skill3: '3' }
export const movement = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
}
export const movementCodes = Object.values(movement).flat()

export function matches(bindings: Bindings, action: Action, code: string): boolean {
  const custom = bindings[action]
  return custom ? custom.code === code : defaults[action].includes(code)
}

export function keyLabel(bindings: Bindings, action: Action): string {
  return bindings[action]?.label ?? labels[action]
}

export function conflict(bindings: Bindings, action: Action, code: string): string {
  if (movementCodes.includes(code)) return 'Cette touche sert déjà au déplacement.'
  const other = ACTIONS.find(a => a !== action && matches(bindings, a, code))
  if (other) return 'Cette touche sert déjà à « ' + ACTION_NAMES[other] + ' ».'
  return ''
}

function allowed(code: string): boolean {
  return /^(Key[A-Z]|Digit[0-9]|Space|Enter|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|IntlBackslash|Numpad([0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter))$/.test(code)
}

export function captureKey(event: KeyboardEvent): Binding | string {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return 'Appuie sur une seule touche, sans combinaison.'
  if (!allowed(event.code)) return 'Cette touche est indisponible. Choisis-en une autre.'
  const names: Record<string, string> = { Space: 'Espace', Enter: 'Entrée', Backspace: 'Retour arrière', Delete: 'Suppr' }
  const label = names[event.code] ?? (event.key.length === 1 ? event.key.toLocaleUpperCase('fr') : event.code)
  return { code: event.code, label: event.code.startsWith('Numpad') ? 'Pavé ' + label : label }
}

export function parseBindings(raw: unknown): Bindings {
  if (!raw || typeof raw !== 'object') return {}
  const bindings: Bindings = {}
  for (const action of ACTIONS) {
    const value = (raw as Record<string, Partial<Binding> | null>)[action]
    if (value && typeof value.code === 'string' && allowed(value.code) && typeof value.label === 'string' && value.label.length && value.label.length <= 32)
      bindings[action] = { code: value.code, label: value.label }
  }
  for (const action of ACTIONS) {
    const binding = bindings[action]
    if (binding && conflict(bindings, action, binding.code)) return {}
  }
  return bindings
}
