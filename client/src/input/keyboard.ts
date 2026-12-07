import { INPUT_AXIS_MAX } from '@castle-raid/sim'
import type { RaidInput } from '@castle-raid/sim'

// `code` désigne la touche physique : WASD ici correspond à ZQSD sur un clavier AZERTY.
const LEFT = ['KeyA', 'ArrowLeft']
const RIGHT = ['KeyD', 'ArrowRight']
const UP = ['KeyW', 'ArrowUp']
const DOWN = ['KeyS', 'ArrowDown']
const ATTACK = ['Space']
const HANDLED = [...LEFT, ...RIGHT, ...UP, ...DOWN, ...ATTACK]

export function axesFromKeys(pressed: ReadonlySet<string>): RaidInput {
  const any = (codes: string[]) => codes.some((c) => pressed.has(c))
  const axis = (negative: string[], positive: string[]) =>
    (any(positive) ? INPUT_AXIS_MAX : 0) - (any(negative) ? INPUT_AXIS_MAX : 0)
  return { mx: axis(LEFT, RIGHT), my: axis(UP, DOWN), attack: any(ATTACK) }
}

export class KeyboardInput {
  private readonly pressed = new Set<string>()
  private readonly onDown = (e: KeyboardEvent) => {
    if (HANDLED.includes(e.code)) e.preventDefault()
    this.pressed.add(e.code)
  }
  private readonly onUp = (e: KeyboardEvent) => {
    this.pressed.delete(e.code)
  }
  private readonly onBlur = () => this.pressed.clear()

  constructor(private readonly target: Window = window) {
    target.addEventListener('keydown', this.onDown)
    target.addEventListener('keyup', this.onUp)
    target.addEventListener('blur', this.onBlur)
  }

  read(): RaidInput {
    return axesFromKeys(this.pressed)
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onDown)
    this.target.removeEventListener('keyup', this.onUp)
    this.target.removeEventListener('blur', this.onBlur)
  }
}
