import { HERO_MAX_HP, RAID_MAX_TICKS, TICK_RATE } from '@castle-raid/sim'
import type { RaidState, RaidStatus } from '@castle-raid/sim'
import type { Settlement } from '../api.ts'

export type ActionResult = { kind: 'pending' | 'ok' | 'error'; text: string }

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

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')

// Butin et trophées réglés par le serveur, pour le verdict d'un raid sur un château.
export function settlementText(s: Settlement): string {
  const loot = s.loot > 0 ? `Butin : +${s.loot} or` : 'Aucun butin'
  const trophies = s.attackerDelta === 0 ? `Trophées inchangés (${s.attackerTrophies})` : `Trophées : ${signed(s.attackerDelta)} (${s.attackerTrophies} au total)`
  return `${loot} · ${trophies}`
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
  private readonly settlement = el('p', 'verdict-settlement')
  private readonly actionButton = el('button', 'action-button')
  private readonly actionResult = el('p', 'verdict-action-result')
  private readonly replayButton = el('button', 'replay-button', 'Rejouer')
  private readonly exitButton = el('button', 'exit-button')
  private readonly top = el('div', 'hud')

  // `exitLabel` : texte du bouton qui quitte l'écran du raid (« Retour au menu », « Retour à l'éditeur »…).
  constructor(parent: HTMLElement, exitLabel = 'Retour au menu') {
    const bar = el('div', 'hp')
    bar.append(this.hpFill, this.hpText)
    this.top.append(bar, this.time)
    this.replayButton.type = 'button'
    this.exitButton.type = 'button'
    this.exitButton.textContent = exitLabel
    this.actionButton.type = 'button'
    this.actionButton.hidden = true
    this.verdict.append(this.title, this.stats, this.verification, this.settlement, this.actionButton, this.actionResult, this.replayButton, this.exitButton)
    this.verdict.hidden = true
    this.hint.hidden = true
    parent.append(this.top, this.hint, this.verdict)
  }

  dispose(): void {
    this.top.remove()
    this.hint.remove()
    this.verdict.remove()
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
    // Pas de message de vérification tant qu'on n'en a pas : celui d'un raid précédent ne doit pas rester.
    this.verification.textContent = ''
    delete this.verification.dataset.kind
    this.settlement.textContent = ''
    this.setActionResult(null)
    this.setAction(null)
    this.verdict.hidden = false
  }

  setVerification(v: Verification): void {
    this.verification.textContent = verificationText(v)
    this.verification.dataset.kind = v.kind
  }

  setSettlement(text: string | null): void {
    this.settlement.textContent = text ?? ''
  }

  // Un raid lancé par le serveur ne se rejoue pas (sa graine est à usage unique) : il faut en lancer un nouveau.
  setReplayVisible(visible: boolean): void {
    this.replayButton.hidden = !visible
  }

  hideVerdict(): void {
    this.verdict.hidden = true
  }

  onReplay(callback: () => void): void {
    this.replayButton.addEventListener('click', callback)
  }

  // Bouton d'action du verdict (ex. « Publier mon château ») : visible seulement quand un libellé est donné.
  setAction(label: string | null): void {
    this.actionButton.hidden = label === null
    this.actionButton.textContent = label ?? ''
    this.actionButton.disabled = false
  }

  setActionDisabled(disabled: boolean): void {
    this.actionButton.disabled = disabled
  }

  setActionResult(result: ActionResult | null): void {
    this.actionResult.textContent = result?.text ?? ''
    if (result) this.actionResult.dataset.kind = result.kind
    else delete this.actionResult.dataset.kind
  }

  onAction(callback: () => void): void {
    this.actionButton.addEventListener('click', callback)
  }

  onExit(callback: () => void): void {
    this.exitButton.addEventListener('click', callback)
  }
}
