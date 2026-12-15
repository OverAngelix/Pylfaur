import type { UiSoundId } from './sound-manifest.ts'
import type { SoundOutput } from './sound-player.ts'

// Le son d'un bouton dépend de ce qu'il fait ; le premier sélecteur qui correspond l'emporte, sinon c'est un simple clic.
const BUTTON_SOUNDS: readonly (readonly [selector: string, sound: UiSoundId])[] = [
  ['[aria-disabled="true"]', 'error'],
  // Lancer un raid : un château de la liste, ou le test de son propre château.
  ['.list-item, [data-action="test"]', 'raid'],
  ['[role="switch"]', 'toggle'],
  ['.tool, .hero-card, [role="tab"]', 'select'],
]

export function buttonSound(button: Element): UiSoundId {
  return BUTTON_SOUNDS.find(([selector]) => button.matches(selector))?.[1] ?? 'click'
}

// Un son sur n'importe quel bouton des menus et de l'éditeur, au toucher comme au clic (rien au survol). Les commandes du raid,
// posées sur la scène, ont leurs propres sons.
export function listenForClicks(sounds: Pick<SoundOutput, 'play'>, target: Document = document): () => void {
  const click = (event: Event) => {
    const button = (event.target as Element | null)?.closest?.('button')
    if (!button || button.disabled || button.closest('.screen-canvas')) return
    sounds.play(buttonSound(button))
  }
  target.addEventListener('click', click, true)
  return () => target.removeEventListener('click', click, true)
}

export interface EditorMoment {
  cost: number
  roomCount: number
  refusal: string | null
}

// Ce qu'un changement dans l'éditeur fait entendre : une pose, un effacement, un refus, ou rien.
export function editorSound(before: EditorMoment, after: EditorMoment): UiSoundId | null {
  if (after.refusal && after.refusal !== before.refusal) return 'error'
  if (after.roomCount !== before.roomCount) return after.roomCount > before.roomCount ? 'place' : 'erase'
  if (after.cost !== before.cost) return after.cost > before.cost ? 'place' : 'erase'
  return null
}
