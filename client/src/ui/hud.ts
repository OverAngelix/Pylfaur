import { RAID_MAX_TICKS, TICK_RATE } from '@pylfaur/sim'
import type { RaidState, RaidStatus } from '@pylfaur/sim'
import { HERO_INFO } from '../hero-info.ts'
import type { Settlement } from '../api.ts'
import { signed } from '../format.ts'
import type { VerdictCause } from '../game/death-cause.ts'
import type { HintRow } from './controls-hint.ts'
import { iconSvg } from './icon-dom.ts'
import type { IconName } from './icons.ts'

export type ActionResult = { kind: 'pending' | 'ok' | 'error'; text: string }

export type Verification = { kind: 'pending' } | { kind: 'match' } | { kind: 'mismatch' } | { kind: 'error'; message: string }

const TITLES: Record<Exclude<RaidStatus, 'running'>, string> = {
  won: 'Victoire !',
  dead: 'Défaite',
  timeout: 'Temps écoulé',
}

// Il reste ce nombre de secondes ou moins : le chrono passe en alerte.
export const URGENT_SECONDS = 10
// Sous cette part des points de vie, la barre de vie passe en alerte.
export const LOW_HP_RATIO = 0.3

export function secondsLeft(tick: number): number {
  return Math.max(0, Math.ceil((RAID_MAX_TICKS - tick) / TICK_RATE))
}

// Temps restant affiché en m:ss, arrondi à la seconde supérieure.
export function formatTime(tick: number): string {
  const seconds = secondsLeft(tick)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const VERIFICATION_ICON: Record<Verification['kind'], IconName> = { pending: 'hourglass', match: 'check', mismatch: 'cross', error: 'alert' }
const VERDICT_ICON: Record<Exclude<RaidStatus, 'running'>, IconName> = { won: 'trophy', dead: 'cross', timeout: 'hourglass' }

export function verificationText(v: Verification): string {
  switch (v.kind) {
    case 'pending': return 'Vérification par le serveur…'
    case 'match': return 'Le serveur a rejoué le raid : résultat identique'
    case 'mismatch': return 'Le serveur trouve un résultat différent'
    case 'error': return `Vérification impossible : ${v.message}`
  }
}

// Butin et trophées réglés par le serveur, pour le verdict d'un raid sur un château.
export function settlementText(s: Settlement): string {
  const xp = s.xp && s.xp.gained > 0 ? ` · +${s.xp.gained} XP` : ''
  const levelUp = s.xp && s.xp.level > s.xp.levelBefore ? ` · ${HERO_INFO[s.xp.hero].name} niveau ${s.xp.level} !` : ''
  const loot = s.loot > 0 ? `Butin : +${s.loot} or` : 'Aucun butin'
  const trophies = s.attackerDelta === 0 ? `Trophées inchangés (${s.attackerTrophies})` : `Trophées : ${signed(s.attackerDelta)} (${s.attackerTrophies} au total)`
  const wood = s.wood > 0 ? ` · +${s.wood} bois` : ''
  const stone = s.stone > 0 ? ` · +${s.stone} pierre` : ''
  return `${loot}${wood}${stone}${xp}${levelUp} · ${trophies}`
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

// Pastille « icône + texte » : le texte est dans un <span> à part pour pouvoir changer sans effacer l'icône.
function labelled(tag: 'div' | 'p' | 'span', className: string, icon: IconName): { root: HTMLElementTagNameMap[typeof tag]; icon: HTMLElement; text: HTMLElement } {
  const root = el(tag, className)
  const iconBox = el('span', `${className}-icon`)
  iconBox.append(iconSvg(icon))
  const text = el('span', `${className}-text`)
  root.append(iconBox, text)
  return { root, icon: iconBox, text }
}

export class Hud {
  private readonly hp = el('div', 'hp')
  private readonly hpFill = el('div', 'hp-fill')
  private readonly hpText = el('span', 'hp-text')
  private readonly timeBox = labelled('div', 'time', 'hourglass')
  private readonly time = this.timeBox.root
  private readonly hint = el('div', 'hint')
  private readonly verdict = el('div', 'verdict')
  private readonly card = el('div', 'verdict-card')
  private readonly emblem = el('div', 'verdict-emblem')
  private readonly title = el('h1', 'verdict-title')
  private readonly stats = el('div', 'verdict-stats')
  private readonly causeBox = labelled('p', 'verdict-cause', 'skull')
  private readonly cause = this.causeBox.root
  private readonly causeTip = el('p', 'verdict-cause-tip')
  private readonly verificationBox = labelled('p', 'verdict-verification', 'hourglass')
  private readonly verification = this.verificationBox.root
  private readonly settlementBox = labelled('p', 'verdict-settlement', 'coin')
  private readonly settlement = this.settlementBox.root
  private readonly actionButton = el('button', 'action-button btn btn-primary')
  private readonly actionResult = el('p', 'verdict-action-result')
  private readonly replayButton = el('button', 'replay-button btn btn-primary', 'Rejouer')
  private readonly watchButton = el('button', 'watch-button btn', 'Revoir')
  private readonly retryButton = el('button', 'retry-button btn btn-primary', 'Retenter')
  private readonly exitButton = el('button', 'exit-button btn btn-ghost')
  private readonly top = el('div', 'hud')

  // `exitLabel` : texte du bouton qui quitte l'écran du raid (« Retour au menu », « Retour à l'éditeur »…).
  constructor(parent: HTMLElement, exitLabel = 'Retour au menu') {
    const heart = el('span', 'hp-icon')
    heart.append(iconSvg('heart'))
    const track = el('div', 'hp-track')
    track.append(this.hpFill, this.hpText)
    this.hp.append(heart, track)
    this.top.append(this.hp, this.time)
    this.replayButton.type = 'button'
    this.watchButton.type = 'button'
    this.retryButton.type = 'button'
    this.watchButton.hidden = true
    this.retryButton.hidden = true
    this.cause.hidden = true
    this.causeTip.hidden = true
    this.exitButton.type = 'button'
    this.exitButton.textContent = exitLabel
    this.actionButton.type = 'button'
    this.actionButton.hidden = true
    this.settlement.hidden = true
    const buttons = el('div', 'verdict-buttons')
    buttons.append(this.retryButton, this.replayButton, this.watchButton, this.exitButton)
    this.card.append(this.emblem, this.title, this.stats, this.cause, this.causeTip, this.verification, this.settlement, this.actionButton, this.actionResult, buttons)
    this.verdict.append(this.card)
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
    const max = state.def.maxHp
    this.hpFill.style.width = `${(hp / max) * 100}%`
    this.hpText.textContent = `${hp} / ${max}`
    this.hp.dataset.low = String(hp / max < LOW_HP_RATIO)
    this.timeBox.text.textContent = formatTime(state.tick)
    this.time.dataset.urgent = String(secondsLeft(state.tick) <= URGENT_SECONDS)
  }

  // Consigne de départ : un titre et, sur ordinateur, le rappel des touches (une ligne par commande).
  setHint(text: string | null, rows: readonly HintRow[] = []): void {
    this.hint.hidden = text === null
    if (text === null) {
      this.hint.textContent = ''
      return
    }
    const title = el('span', 'hint-title', text)
    if (rows.length === 0) {
      this.hint.replaceChildren(title)
      return
    }
    const list = el('ul', 'hint-keys')
    for (const row of rows) {
      const line = el('li', 'hint-row')
      line.append(el('span', 'hint-label', row.label))
      const keys = el('span', 'hint-key-list')
      for (const key of row.keys) keys.append(key === '/' ? el('span', 'hint-or', 'ou') : el('kbd', 'hint-key', key))
      line.append(keys)
      list.append(line)
    }
    this.hint.replaceChildren(title, list)
  }

  private stat(icon: IconName, text: string): HTMLElement {
    const chip = el('span', 'chip')
    chip.append(iconSvg(icon), document.createTextNode(text))
    return chip
  }

  showVerdict(status: Exclude<RaidStatus, 'running'>, state: RaidState, cause: VerdictCause | null = null): void {
    this.title.textContent = TITLES[status]
    for (const node of [this.card, this.title, this.emblem]) node.dataset.status = status
    this.emblem.replaceChildren(iconSvg(VERDICT_ICON[status]))
    const seconds = (state.tick / TICK_RATE).toFixed(1).replace('.', ',')
    this.stats.replaceChildren(this.stat('hourglass', `Durée : ${seconds} s`), this.stat('heart', `${state.hero.hp} / ${state.def.maxHp} PV`))
    this.causeBox.icon.replaceChildren(iconSvg(status === 'timeout' ? 'hourglass' : 'skull'))
    this.causeBox.text.textContent = cause?.text ?? ''
    this.cause.hidden = !cause
    this.causeTip.textContent = cause?.tip ?? ''
    this.causeTip.hidden = !cause?.tip
    this.watchButton.hidden = true
    this.retryButton.hidden = true
    // Pas de message de vérification tant qu'on n'en a pas : celui d'un raid précédent ne doit pas rester.
    this.verificationBox.text.textContent = ''
    delete this.verification.dataset.kind
    this.setSettlement(null)
    this.setActionResult(null)
    this.setAction(null)
    this.verdict.hidden = false
  }

  setVerification(v: Verification): void {
    this.verificationBox.text.textContent = verificationText(v)
    this.verificationBox.icon.replaceChildren(iconSvg(VERIFICATION_ICON[v.kind]))
    this.verification.dataset.kind = v.kind
  }

  setSettlement(text: string | null): void {
    this.settlementBox.text.textContent = text ?? ''
    this.settlement.hidden = !text
  }

  // Un raid lancé par le serveur ne se rejoue pas (sa graine est à usage unique) : il faut en lancer un nouveau.
  setReplayVisible(visible: boolean): void {
    this.replayButton.hidden = !visible
  }

  // Suites proposées une fois le raid réglé par le serveur : le revoir, ou retenter le même château (après un échec).
  setFollowUps(options: { watch: boolean; retry: boolean }): void {
    this.watchButton.hidden = !options.watch
    this.retryButton.hidden = !options.retry
  }

  onWatch(callback: () => void): void {
    this.watchButton.addEventListener('click', callback)
  }

  onRetry(callback: () => void): void {
    this.retryButton.addEventListener('click', callback)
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
