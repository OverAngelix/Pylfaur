import { TICK_RATE, createReplayPlayer, hashState } from '@pylfaur/sim'
import type { Replay, ReplayPlayer, RaidState, Room } from '@pylfaur/sim'
import { FixedStepClock } from './loop.ts'
import { raidEvents, snapshotRaid } from './raid-events.ts'
import type { RaidEvent } from './raid-events.ts'
import type { RoomFog } from '../scene/room-fog.ts'

export const SPEEDS = [1, 2, 4] as const
export type Speed = (typeof SPEEDS)[number]

// Lecture d'un replay : avance, pause, vitesse et déplacement dans le temps, sans rien afficher.
export class ReplayPlayback {
  playing = true
  speed: Speed = 1
  prevHero: { x: number; y: number }
  // Fraction du tick suivant déjà écoulée, pour l'interpolation du rendu.
  alpha = 1
  // Brouillard de la scène : il note à chaque tick où passe le héros, même sur les ticks que `seek` saute.
  fog: RoomFog | null = null
  private player: ReplayPlayer
  // Plus de ticks par image qu'en jeu : à ×4 sur un appareil lent, on ne veut pas perdre la cadence.
  private readonly clock = new FixedStepClock(1000 / TICK_RATE, 20)

  constructor(
    private readonly room: Room,
    private readonly replay: Replay,
    // Longueur du raid en ticks, telle que le serveur l'a enregistrée.
    readonly duration: number,
  ) {
    this.player = createReplayPlayer(room, replay)
    this.prevHero = this.heroPosition()
  }

  get state(): RaidState {
    return this.player.state
  }

  get finished(): boolean {
    return this.state.status !== 'running'
  }

  get hash(): number {
    return hashState(this.state)
  }

  // Relancer une lecture terminée la reprend au début.
  toggle(): void {
    if (this.finished) {
      this.restart()
      return
    }
    this.playing = !this.playing
    this.clock.reset()
  }

  restart(): void {
    this.seek(0)
    this.playing = true
  }

  // Avancer se calcule depuis la position courante ; reculer oblige à rejouer depuis le début.
  seek(tick: number): void {
    const target = Math.max(0, Math.min(this.duration, Math.round(tick)))
    if (target < this.state.tick) this.player = createReplayPlayer(this.room, this.replay)
    while (this.state.tick < target && !this.finished) this.stepOnce()
    this.prevHero = this.heroPosition()
    this.alpha = 1
    this.clock.reset()
  }

  // `observe` reçoit les événements de chaque tick lu (pas ceux sautés par `seek`).
  advance(deltaMs: number, observe?: (events: RaidEvent[]) => void): void {
    if (!this.playing || this.finished) return
    const { steps, alpha } = this.clock.advance(deltaMs * this.speed)
    for (let i = 0; i < steps && !this.finished; i++) {
      this.prevHero = this.heroPosition()
      const before = observe ? snapshotRaid(this.state) : null
      this.stepOnce()
      if (before) observe?.(raidEvents(before, this.state))
    }
    this.alpha = this.finished ? 1 : alpha
    if (this.finished) this.playing = false
  }

  private stepOnce(): void {
    this.player.step()
    this.fog?.visitAt(this.state.hero.x, this.state.hero.y, this.state.tick)
  }

  private heroPosition(): { x: number; y: number } {
    return { x: this.state.hero.x, y: this.state.hero.y }
  }
}
