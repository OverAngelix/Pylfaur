// Cadence fixe de la simulation, indépendante de la fréquence d'affichage.
// Si l'appareil est trop lent, on abandonne le retard au lieu de s'enfoncer
// (la simulation compte en ticks, jamais en temps réel : le replay n'en souffre pas).
export class FixedStepClock {
  private accumulator = 0
  // Nombre de fois où le retard a été abandonné depuis le dernier reset : signe d'un appareil trop lent.
  slowFrames = 0

  constructor(
    readonly stepMs: number,
    readonly maxStepsPerFrame = 5,
  ) {}

  advance(deltaMs: number): { steps: number; alpha: number } {
    this.accumulator += Math.max(0, deltaMs)
    let steps = Math.floor(this.accumulator / this.stepMs)
    if (steps > this.maxStepsPerFrame) {
      steps = this.maxStepsPerFrame
      this.accumulator = 0
      this.slowFrames++
    } else {
      this.accumulator -= steps * this.stepMs
    }
    return { steps, alpha: this.accumulator / this.stepMs }
  }

  reset(): void {
    this.accumulator = 0
    this.slowFrames = 0
  }
}
