import { HEROES, SKILL_COUNT, TICK_RATE } from '@castle-raid/sim'
import type { HeroId, RaidState } from '@castle-raid/sim'
import { HERO_INFO } from '../hero-info.ts'
import { iconSvg } from './icon-dom.ts'

// Barre des trois compétences : touches 1, 2, 3 au clavier, boutons au doigt ou à la souris.
// Elle montre aussi la recharge de chacune. Quand plusieurs boutons sont tenus, le dernier appuyé l'emporte.
export class SkillBar {
  readonly element: HTMLElement
  private readonly buttons: HTMLButtonElement[] = []
  private readonly timers: HTMLElement[] = []
  // pointeur → compétence tenue, dans l'ordre d'appui
  private readonly held = new Map<number, number>()
  // Dernier appui pas encore vu par la simulation : un toucher plus court qu'un tick ne se perd pas.
  private pending = 0

  constructor(parent: HTMLElement, private readonly hero: HeroId) {
    this.element = document.createElement('div')
    this.element.className = 'skills'
    for (let i = 0; i < SKILL_COUNT; i++) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'skill-button'
      button.dataset.skill = String(i + 1)
      button.dataset.ready = 'true'
      const key = document.createElement('span')
      key.className = 'skill-key'
      key.textContent = String(i + 1)
      const info = HERO_INFO[hero].skills[i]
      const icon = document.createElement('span')
      icon.className = 'skill-icon'
      if (info) icon.append(iconSvg(info.icon))
      const name = document.createElement('span')
      name.className = 'skill-name'
      name.textContent = info?.name ?? ''
      const timer = document.createElement('span')
      timer.className = 'skill-timer'
      button.append(key, icon, name, timer)
      button.addEventListener('pointerdown', (e) => this.press(e, i + 1, button))
      for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
        button.addEventListener(type, (e) => this.held.delete(e.pointerId))
      }
      this.element.append(button)
      this.buttons.push(button)
      this.timers.push(timer)
    }
    parent.append(this.element)
  }

  private press(e: PointerEvent, skill: number, button: HTMLElement): void {
    e.preventDefault()
    button.setPointerCapture?.(e.pointerId)
    this.held.delete(e.pointerId)
    this.held.set(e.pointerId, skill)
    this.pending = skill
  }

  // Compétence demandée par les boutons (0 = aucune) : le dernier appui encore tenu, sinon un appui bref en attente.
  read(): number {
    let last = 0
    for (const skill of this.held.values()) last = skill
    return last || this.pending
  }

  // La simulation a traité au moins un tick avec ce qui a été lu : l'appui en attente est consommé.
  acknowledge(): void {
    this.pending = 0
  }

  update(state: RaidState): void {
    const def = HEROES[this.hero]
    for (let i = 0; i < SKILL_COUNT; i++) {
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

  dispose(): void {
    this.element.remove()
  }
}
