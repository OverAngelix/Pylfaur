import { INPUT_AXIS_MAX } from '@castle-raid/sim'
import type { RaidInput } from '@castle-raid/sim'

// `code` désigne la touche physique : WASD ici correspond à ZQSD sur un clavier AZERTY.
const LEFT = ['KeyA', 'ArrowLeft']
const RIGHT = ['KeyD', 'ArrowRight']
const UP = ['KeyW', 'ArrowUp']
const DOWN = ['KeyS', 'ArrowDown']
const ATTACK = ['Space']
// Compétences 1, 2, 3 : rangée de chiffres (la touche physique, donc aussi sur AZERTY) et pavé numérique.
const SKILL_KEYS = [['Digit1', 'Numpad1'], ['Digit2', 'Numpad2'], ['Digit3', 'Numpad3']]
const HANDLED = [...LEFT, ...RIGHT, ...UP, ...DOWN, ...ATTACK, ...SKILL_KEYS.flat()]

// Numéro de compétence (1 à 3) d'une touche, ou 0.
export function skillOfKey(code: string): number {
  return SKILL_KEYS.findIndex((codes) => codes.includes(code)) + 1
}

export function axesFromKeys(pressed: ReadonlySet<string>): RaidInput {
  const any = (codes: string[]) => codes.some((c) => pressed.has(c))
  const axis = (negative: string[], positive: string[]) =>
    (any(positive) ? INPUT_AXIS_MAX : 0) - (any(negative) ? INPUT_AXIS_MAX : 0)
  // Plusieurs compétences tenues : la première par numéro (KeyboardInput, lui, retient la dernière appuyée).
  const skill = SKILL_KEYS.findIndex((codes) => any(codes)) + 1
  return { mx: axis(LEFT, RIGHT), my: axis(UP, DOWN), attack: any(ATTACK), skill }
}

export class KeyboardInput {
  private readonly pressed = new Set<string>()
  // Compétences tenues, dans l'ordre d'appui : la dernière gagne.
  private skillOrder: number[] = []
  // Dernière compétence appuyée et pas encore vue par la simulation : un appui plus court qu'un tick ne se perd pas.
  private pendingSkill = 0
  private readonly onDown = (e: KeyboardEvent) => {
    if (HANDLED.includes(e.code)) e.preventDefault()
    this.pressed.add(e.code)
    const skill = skillOfKey(e.code)
    if (skill > 0) {
      this.skillOrder = [...this.skillOrder.filter((s) => s !== skill), skill]
      if (!e.repeat) this.pendingSkill = skill
    }
  }
  private readonly onUp = (e: KeyboardEvent) => {
    this.pressed.delete(e.code)
    const skill = skillOfKey(e.code)
    // Deux touches pour une même compétence (chiffre et pavé) : elle reste tenue tant que l'une des deux l'est.
    if (skill > 0 && axesFromKeys(this.pressed).skill !== skill && !SKILL_KEYS[skill - 1]?.some((c) => this.pressed.has(c))) {
      this.skillOrder = this.skillOrder.filter((s) => s !== skill)
    }
  }
  private readonly onBlur = () => {
    this.pressed.clear()
    this.skillOrder = []
    this.pendingSkill = 0
  }

  constructor(private readonly target: Window = window) {
    target.addEventListener('keydown', this.onDown)
    target.addEventListener('keyup', this.onUp)
    target.addEventListener('blur', this.onBlur)
  }

  read(): RaidInput {
    return { ...axesFromKeys(this.pressed), skill: this.skillOrder[this.skillOrder.length - 1] ?? this.pendingSkill }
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
