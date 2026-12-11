import { INPUT_AXIS_MAX } from '@castle-raid/sim'
import type { RaidInput } from '@castle-raid/sim'
import { iconSvg } from '../ui/icon-dom.ts'

// Convertit un déplacement du doigt (en pixels, depuis le centre) en axes entiers.
// Une zone morte évite que le joystick dérive quand on le touche à peine.
export function joystickAxes(dx: number, dy: number, radius: number, deadzone = 0.15): Pick<RaidInput, 'mx' | 'my'> {
  const length = Math.hypot(dx, dy)
  if (length === 0 || radius <= 0) return { mx: 0, my: 0 }
  const ratio = Math.min(1, length / radius)
  if (ratio < deadzone) return { mx: 0, my: 0 }
  const strength = (ratio - deadzone) / (1 - deadzone)
  return {
    mx: Math.round((dx / length) * strength * INPUT_AXIS_MAX),
    my: Math.round((dy / length) * strength * INPUT_AXIS_MAX),
  }
}

// Mélange deux sources (clavier et tactile) : l'axe le plus fort gagne, l'attaque est un « ou »,
// et une compétence demandée par le tactile prime sur celle du clavier.
export function combineInputs(a: RaidInput, b: RaidInput): RaidInput {
  const stronger = Math.abs(a.mx) + Math.abs(a.my) >= Math.abs(b.mx) + Math.abs(b.my) ? a : b
  return { mx: stronger.mx, my: stronger.my, attack: a.attack || b.attack, skill: b.skill || a.skill || 0 }
}

export class TouchControls {
  readonly element: HTMLElement
  private readonly joy: HTMLElement
  private readonly knob: HTMLElement
  private readonly button: HTMLButtonElement
  private joyPointer: number | null = null
  private attackPointers = new Set<number>()
  private axes = { mx: 0, my: 0 }

  constructor(parent: HTMLElement) {
    this.element = document.createElement('div')
    this.element.className = 'touch-controls'
    this.joy = document.createElement('div')
    this.joy.className = 'joystick'
    this.knob = document.createElement('div')
    this.knob.className = 'joystick-knob'
    this.joy.append(this.knob)
    this.button = document.createElement('button')
    this.button.className = 'attack-button'
    this.button.type = 'button'
    this.button.setAttribute('aria-label', 'Attaque')
    this.button.append(iconSvg('swords'))
    this.element.append(this.joy, this.button)
    parent.append(this.element)

    this.joy.addEventListener('pointerdown', this.onJoyDown)
    this.joy.addEventListener('pointermove', this.onJoyMove)
    this.joy.addEventListener('pointerup', this.onJoyEnd)
    this.joy.addEventListener('pointercancel', this.onJoyEnd)
    this.button.addEventListener('pointerdown', this.onAttackDown)
    this.button.addEventListener('pointerup', this.onAttackEnd)
    this.button.addEventListener('pointercancel', this.onAttackEnd)
    this.button.addEventListener('pointerleave', this.onAttackEnd)
  }

  read(): RaidInput {
    return { ...this.axes, attack: this.attackPointers.size > 0, skill: 0 }
  }

  dispose(): void {
    this.element.remove()
  }

  private updateAxes(e: PointerEvent): void {
    const rect = this.joy.getBoundingClientRect()
    const radius = rect.width / 2
    const dx = e.clientX - (rect.left + radius)
    const dy = e.clientY - (rect.top + rect.height / 2)
    this.axes = joystickAxes(dx, dy, radius)
    const reach = Math.min(1, Math.hypot(dx, dy) / (radius || 1)) * radius * 0.6
    const angle = Math.atan2(dy, dx)
    this.knob.style.transform = `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach}px)`
  }

  private readonly onJoyDown = (e: PointerEvent) => {
    if (this.joyPointer !== null) return
    this.joyPointer = e.pointerId
    this.joy.setPointerCapture?.(e.pointerId)
    this.updateAxes(e)
  }
  private readonly onJoyMove = (e: PointerEvent) => {
    if (e.pointerId === this.joyPointer) this.updateAxes(e)
  }
  private readonly onJoyEnd = (e: PointerEvent) => {
    if (e.pointerId !== this.joyPointer) return
    this.joyPointer = null
    this.axes = { mx: 0, my: 0 }
    this.knob.style.transform = ''
  }
  private readonly onAttackDown = (e: PointerEvent) => {
    this.attackPointers.add(e.pointerId)
    this.button.setPointerCapture?.(e.pointerId)
  }
  private readonly onAttackEnd = (e: PointerEvent) => {
    this.attackPointers.delete(e.pointerId)
  }
}
