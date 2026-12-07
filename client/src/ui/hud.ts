import { HERO_MAX_HP, RAID_MAX_TICKS, TICK_RATE } from '@castle-raid/sim'
import type { RaidState, RaidStatus } from '@castle-raid/sim'

export type Verification = { kind: 'pending' } | { kind: 'match' } | { kind: 'mismatch' } | { kind: 'error'; message: string }

const TITLES: Record<Exclude<RaidStatus, 'running'>, string> = {
  won: 'Victoire !',
  dead: 'Défaite',
  timeout: 'Temps écoulé',
}

// Temps restant affiché en m:ss, arrondi à la seconde supérieure.
export function formatTime(tick: number): string {
  const seconds = Math.max(0, Math.ceil((RAID_MAX_TICKS - tick) / TICK_RATE))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function verificationText(v: Verification): string {
  switch (v.kind) {
    case 'pending': return 'Vérification par le serveur…'
    case 'match': return '✔ Le serveur a rejoué le raid : résultat identique'
    case 'mismatch': return '✖ Le serveur trouve un résultat différent'
    case 'error': return `⚠ Vérification impossible : ${v.message}`
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

export class Hud {
  private readonly hpFill = el('div', 'hp-fill')
  private readonly hpText = el('span', 'hp-text')
  private readonly time = el('div', 'time')
  private readonly hint = el('div', 'hint')
  private readonly verdict = el('div', 'verdict')
  private readonly title = el('h1', 'verdict-title')
  private readonly stats = el('p', 'verdict-stats')
  private readonly verification = el('p', 'verdict-verification')
  private readonly replayButton = el('button', 'replay-button', 'Rejouer')

  constructor(parent: HTMLElement) {
    const bar = el('div', 'hp')
    bar.append(this.hpFill, this.hpText)
    const top = el('div', 'hud')
    top.append(bar, this.time)
    this.replayButton.type = 'button'
    this.verdict.append(this.title, this.stats, this.verification, this.replayButton)
    this.verdict.hidden = true
    this.hint.hidden = true
    parent.append(top, this.hint, this.verdict)
  }

  update(state: RaidState): void {
    const hp = state.hero.hp
    this.hpFill.style.width = `${(hp / HERO_MAX_HP) * 100}%`
    this.hpText.textContent = `${hp} / ${HERO_MAX_HP}`
    this.time.textContent = formatTime(state.tick)
  }

  setHint(text: string | null): void {
    this.hint.hidden = text === null
    this.hint.textContent = text ?? ''
  }

  showVerdict(status: Exclude<RaidStatus, 'running'>, state: RaidState): void {
    this.title.textContent = TITLES[status]
    this.title.dataset.status = status
    const seconds = (state.tick / TICK_RATE).toFixed(1).replace('.', ',')
    this.stats.textContent = `Durée : ${seconds} s · Points de vie : ${state.hero.hp} / ${HERO_MAX_HP}`
    this.verdict.hidden = false
  }

  setVerification(v: Verification): void {
    this.verification.textContent = verificationText(v)
    this.verification.dataset.kind = v.kind
  }

  hideVerdict(): void {
    this.verdict.hidden = true
  }

  onReplay(callback: () => void): void {
    this.replayButton.addEventListener('click', callback)
  }
}
