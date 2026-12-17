import { getSettings } from '../settings.ts'
import { keyLabel, SKILLS, type Bindings } from '../input/bindings.ts'
import { SKILL_COUNT, TICK_RATE } from '@pylfaur/sim'
import type { HeroId, RaidState } from '@pylfaur/sim'
import { HERO_INFO, skillInfo } from '../hero-info.ts'
import { iconSvg } from './icon-dom.ts'

// Barre des compétences et de l’attaque sur PC.
// Elle montre aussi la recharge de chacune. Quand plusieurs boutons sont tenus, le dernier appuyé l'emporte.
export class SkillBar {
  readonly element: HTMLElement
  private readonly buttons: HTMLButtonElement[] = []
  private readonly timers: HTMLElement[] = []
  private readonly icons: HTMLElement[] = []
  private readonly names: HTMLElement[] = []
  // Compétence dessinée sur chaque bouton : elle change quand on en équipe une autre.
  private readonly shown: string[] = []
  // pointeur → compétence tenue, dans l'ordre d'appui
  private readonly held = new Map<number, number>()
  // Dernier appui pas encore vu par la simulation : un toucher plus court qu'un tick ne se perd pas.
  private pending = 0

  private pendingAttack = false

  constructor(parent: HTMLElement, private readonly hero: HeroId, bindings: Bindings = getSettings().get().bindings) {
    this.element = document.createElement('div')
    this.element.className = 'skills'
    const attack = this.addButton(keyLabel(bindings, 'attack'), 'Attaque', 0)
    attack.button.classList.add('raid-attack-tile')
    attack.icon.append(iconSvg('swords'))

    for (let i = 0; i < SKILL_COUNT; i++) {
      const info = HERO_INFO[hero].skills[i]
      const { button, icon, name } = this.addButton(keyLabel(bindings, SKILLS[i]!), info?.name ?? '', i + 1)
      button.dataset.skill = String(i + 1)
      if (info) icon.append(iconSvg(info.icon))
      const timer = document.createElement('span')
      timer.className = 'skill-timer'
      button.append(timer)
      this.icons.push(icon)
      this.names.push(name)
      this.shown.push('')
      this.buttons.push(button)
      this.timers.push(timer)
    }
    parent.append(this.element)
  }

  private addButton(label: string, title: string, skill: number) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'skill-button'
    button.dataset.ready = 'true'
    const key = document.createElement('kbd')
    key.className = 'skill-key'
    key.textContent = label
    const icon = document.createElement('span')
    icon.className = 'skill-icon'
    const name = document.createElement('span')
    name.className = 'skill-name'
    name.textContent = title
    button.append(key, icon, name)
    button.addEventListener('pointerdown', (e) => this.press(e, skill, button))
    for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'] as const) {
      button.addEventListener(type, (e) => this.held.delete((e as PointerEvent).pointerId))
    }
    button.addEventListener('click', (e) => {
      if (e.detail === 0) this.request(skill)
    })
    this.element.append(button)
    return { button, icon, name }
  }

  private request(skill: number): void {
    if (skill === 0) this.pendingAttack = true
    else this.pending = skill
  }

  private press(e: PointerEvent, skill: number, button: HTMLElement): void {
    if (e.button > 0) return
    e.preventDefault()
    button.setPointerCapture?.(e.pointerId)
    this.held.delete(e.pointerId)
    this.held.set(e.pointerId, skill)
    this.request(skill)
  }

  // Compétence demandée par les boutons (0 = aucune) : le dernier appui encore tenu, sinon un appui bref en attente.
  read(): number {
    let last = 0
    for (const skill of this.held.values()) if (skill > 0) last = skill
    return last || this.pending
  }

  readAttack(): boolean {
    return this.pendingAttack || [...this.held.values()].includes(0)
  }

  // La simulation a traité au moins un tick avec ce qui a été lu : l'appui en attente est consommé.
  acknowledge(): void {
    this.pending = 0
    this.pendingAttack = false
  }

  update(state: RaidState): void {
    const def = state.def
    for (let i = 0; i < SKILL_COUNT; i++) {
      this.show(i, def.skills[i]?.id)
      const remaining = state.hero.skillCooldowns[i] ?? 0
      const button = this.buttons[i]
      const timer = this.timers[i]
      if (!button || !timer) continue
      const ready = remaining === 0
      button.dataset.ready = String(ready)
      button.style.setProperty('--cooldown', ready ? '0' : String((remaining / (def.skills[i]?.cooldown ?? 1)).toFixed(3)))
      timer.textContent = ready ? '' : String(Math.ceil(remaining / TICK_RATE))
    }
  }

  // Redessine le bouton quand la compétence équipée n'est plus celle qu'il montre.
  private show(index: number, skillId: string | undefined): void {
    if (!skillId || this.shown[index] === skillId) return
    this.shown[index] = skillId
    const info = skillInfo(this.hero, skillId)
    const icon = this.icons[index]
    const name = this.names[index]
    if (!info || !icon || !name) return
    icon.replaceChildren(iconSvg(info.icon))
    name.textContent = info.name
  }

  dispose(): void {
    this.element.remove()
  }
}
