import { INPUT_AXIS_MAX } from '@pylfaur/sim'
import type { RaidInput } from '@pylfaur/sim'

import { getSettings } from '../settings.ts'
import { matches, movement, movementCodes, SKILLS, type Bindings } from './bindings.ts'

// Numéro de compétence (1 à 3) d'une touche, ou 0.
export function skillOfKey(code: string, bindings: Bindings = {}): number {
  return SKILLS.findIndex(action => matches(bindings, action, code)) + 1
}

export function axesFromKeys(pressed: ReadonlySet<string>, bindings: Bindings = {}): RaidInput {
  const any = (codes: string[]) => codes.some((c) => pressed.has(c))
  const axis = (negative: string[], positive: string[]) =>
    (any(positive) ? INPUT_AXIS_MAX : 0) - (any(negative) ? INPUT_AXIS_MAX : 0)
  // Plusieurs compétences tenues : la première par numéro (KeyboardInput, lui, retient la dernière appuyée).
  const skill = SKILLS.findIndex(action => Array.from(pressed).some(code => matches(bindings, action, code))) + 1
  return { mx: axis(movement.left, movement.right), my: axis(movement.up, movement.down), attack: Array.from(pressed).some(code => matches(bindings, 'attack', code)), skill }
}

export class KeyboardInput {
  private readonly pressed = new Set<string>()
  // Compétences tenues, dans l'ordre d'appui : la dernière gagne.
  private skillOrder: number[] = []
  // Dernière compétence appuyée et pas encore vue par la simulation : un appui plus court qu'un tick ne se perd pas.
  private pendingSkill = 0
  private readonly onDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const skill = skillOfKey(e.code, this.bindings)
    if (!skill && !movementCodes.includes(e.code) && !matches(this.bindings, 'attack', e.code)) return
    e.preventDefault()
    this.pressed.add(e.code)
    if (skill > 0) {
      this.skillOrder = [...this.skillOrder.filter((s) => s !== skill), skill]
      if (!e.repeat) this.pendingSkill = skill
    }
  }
  private readonly onUp = (e: KeyboardEvent) => {
    this.pressed.delete(e.code)
    const skill = skillOfKey(e.code, this.bindings)
    // Deux touches pour une même compétence (chiffre et pavé) : elle reste tenue tant que l'une des deux l'est.
    if (skill > 0 && !Array.from(this.pressed).some(code => skillOfKey(code, this.bindings) === skill)) {
      this.skillOrder = this.skillOrder.filter((s) => s !== skill)
    }
  }
  private readonly onBlur = () => {
    this.pressed.clear()
    this.skillOrder = []
    this.pendingSkill = 0
  }

  constructor(private readonly target: Window = window, private readonly bindings = getSettings().get().bindings) {
    target.addEventListener('keydown', this.onDown)
    target.addEventListener('keyup', this.onUp)
    target.addEventListener('blur', this.onBlur)
  }

  read(): RaidInput {
    return { ...axesFromKeys(this.pressed, this.bindings), skill: this.skillOrder[this.skillOrder.length - 1] ?? this.pendingSkill }
  }

  // La simulation a traité au moins un tick avec ce qui a été lu : l'appui en attente est consommé.
  acknowledge(): void {
    this.pendingSkill = 0
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onDown)
    this.target.removeEventListener('keyup', this.onUp)
    this.target.removeEventListener('blur', this.onBlur)
  }
}
