import type { UiSoundId } from './sound-manifest.ts'
import type { SoundOutput } from './sound-player.ts'

// Un clic sur n'importe quel bouton des menus et de l'éditeur. Les commandes du raid, posées sur la scène, ont leurs propres sons.
export function listenForClicks(sounds: Pick<SoundOutput, 'play'>, target: Document = document): () => void {
  const click = (event: Event) => {
    const button = (event.target as Element | null)?.closest?.('button')
    if (!button || button.disabled || button.closest('.screen-canvas')) return
    sounds.play('click')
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
