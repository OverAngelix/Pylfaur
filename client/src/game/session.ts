import { DEFAULT_HERO, REPLAY_VERSION, createInputRecorder, createRaid, hashState, step } from '@castle-raid/sim'
import type { HeroId, RaidInput, RaidResult, RaidState, Replay, Room } from '@castle-raid/sim'

// Un raid en cours côté client : la simulation, l'enregistreur d'entrées et la position
// précédente du héros (le rendu s'en sert pour interpoler entre deux ticks).
export class RaidSession {
  readonly state: RaidState
  prevHero: { x: number; y: number }
  private readonly recorder = createInputRecorder()

  constructor(
    readonly room: Room,
    readonly seed: number,
    readonly hero: HeroId = DEFAULT_HERO,
  ) {
    this.state = createRaid(room, seed, hero)
    this.prevHero = { x: this.state.hero.x, y: this.state.hero.y }
  }

  get finished(): boolean {
    return this.state.status !== 'running'
  }

  tick(input: RaidInput): void {
    if (this.finished) return
    this.prevHero = { x: this.state.hero.x, y: this.state.hero.y }
    this.recorder.record(this.state.tick, input)
    step(this.room, this.state, input)
  }

  replay(): Replay {
    return { version: REPLAY_VERSION, hero: this.hero, seed: this.seed, inputs: this.recorder.changes() }
  }

  // Résultat tel que le client le voit ; le serveur le recalcule pour le confirmer.
  claimedResult(): RaidResult | null {
    const { status } = this.state
    if (status === 'running') return null
    return { status, ticks: this.state.tick, hp: this.state.hero.hp, hash: hashState(this.state) }
  }
}
