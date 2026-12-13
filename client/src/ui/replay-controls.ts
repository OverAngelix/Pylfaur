import { TICK_RATE } from '@pylfaur/sim'
import { SPEEDS } from '../game/replay-playback.ts'
import type { Speed } from '../game/replay-playback.ts'
import { iconSvg } from './icon-dom.ts'
import type { IconName } from './icons.ts'

export interface ReplayControlsOptions {
  title: string
  // Durée du raid, en ticks.
  duration: number
  // La vue d'ensemble n'est proposée qu'au défenseur.
  allowOverview: boolean
  onToggle: () => void
  onRestart: () => void
  onSpeed: (speed: Speed) => void
  onSeek: (tick: number) => void
  onOverview: (overview: boolean) => void
}

export interface ReplayView {
  tick: number
  playing: boolean
  speed: Speed
  overview: boolean
}

export function clockText(tick: number): string {
  const seconds = Math.floor(tick / TICK_RATE)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function button(className: string, label: string, icon: IconName): HTMLButtonElement {
  const node = document.createElement('button')
  node.type = 'button'
  node.className = className
  node.title = label
  node.setAttribute('aria-label', label)
  node.append(iconSvg(icon))
  return node
}

function div(className: string, text = ''): HTMLDivElement {
  const node = document.createElement('div')
  node.className = className
  node.textContent = text
  return node
}

// Barre de lecture d'un replay, en DOM natif comme le reste du raid.
export class ReplayControls {
  readonly element = div('replay-controls')
  // Vrai tant que le doigt ou la souris tient la barre de progression : la lecture ne doit pas la déplacer.
  scrubbing = false
  private readonly playButton = button('replay-play', 'Pause', 'pause')
  private readonly range = document.createElement('input')
  private readonly time = div('replay-time')
  private readonly result = div('replay-result')
  private readonly speedButtons: HTMLButtonElement[] = []
  private readonly cameraButton: HTMLButtonElement | null = null
  private playing = true
  private overview = false

  constructor(parent: HTMLElement, private readonly options: ReplayControlsOptions) {
    this.range.type = 'range'
    this.range.className = 'replay-range'
    this.range.min = '0'
    this.range.max = String(options.duration)
    this.range.step = '1'
    this.range.value = '0'
    this.range.setAttribute('aria-label', 'Position dans le raid')
    this.range.addEventListener('pointerdown', () => (this.scrubbing = true))
    for (const type of ['pointerup', 'pointercancel', 'change']) this.range.addEventListener(type, () => (this.scrubbing = false))
    this.range.addEventListener('input', () => options.onSeek(Number(this.range.value)))

    const restart = button('replay-restart', 'Recommencer', 'refresh')
    restart.addEventListener('click', () => options.onRestart())
    this.playButton.addEventListener('click', () => options.onToggle())

    const speeds = div('replay-speeds')
    speeds.setAttribute('role', 'group')
    speeds.setAttribute('aria-label', 'Vitesse de lecture')
    for (const speed of SPEEDS) {
      const node = document.createElement('button')
      node.type = 'button'
      node.className = 'replay-speed'
      node.dataset.speed = String(speed)
      node.textContent = `×${speed}`
      node.addEventListener('click', () => options.onSpeed(speed))
      this.speedButtons.push(node)
      speeds.append(node)
    }

    const heading = div('replay-heading')
    this.result.hidden = true
    heading.append(div('replay-title', options.title), this.result)
    const progress = div('replay-progress')
    progress.append(this.range, this.time)
    const buttons = div('replay-buttons')
    buttons.append(restart, this.playButton, speeds)
    if (options.allowOverview) {
      this.cameraButton = button('replay-camera', 'Vue d’ensemble', 'fit')
      this.cameraButton.addEventListener('click', () => options.onOverview(!this.overview))
      buttons.append(this.cameraButton)
    }
    this.element.append(heading, progress, buttons)
    parent.append(this.element)
  }

  update(view: ReplayView): void {
    if (view.playing !== this.playing) {
      this.playing = view.playing
      const label = view.playing ? 'Pause' : 'Lecture'
      this.playButton.title = label
      this.playButton.setAttribute('aria-label', label)
      this.playButton.replaceChildren(iconSvg(view.playing ? 'pause' : 'play'))
    }
    if (!this.scrubbing) this.range.value = String(view.tick)
    this.range.style.setProperty('--progress', `${(view.tick / Math.max(1, this.options.duration)) * 100}%`)
    this.time.textContent = `${clockText(view.tick)} / ${clockText(this.options.duration)}`
    for (const node of this.speedButtons) node.setAttribute('aria-pressed', String(Number(node.dataset.speed) === view.speed))
    this.overview = view.overview
    if (this.cameraButton) {
      this.cameraButton.setAttribute('aria-pressed', String(view.overview))
      const label = view.overview ? 'Suivre le héros' : 'Vue d’ensemble'
      this.cameraButton.title = label
      this.cameraButton.setAttribute('aria-label', label)
    }
  }

  // Issue du raid (affichée à la fin) ou avertissement ; null pour l'effacer.
  setResult(text: string | null, tone: 'good' | 'bad' | 'neutral' = 'neutral'): void {
    this.result.hidden = text === null
    this.result.textContent = text ?? ''
    this.result.dataset.tone = tone
  }

  dispose(): void {
    this.element.remove()
  }
}
