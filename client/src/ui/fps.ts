// Mesure sur une fenêtre glissante : FPS moyens et pire image récente.
export class FpsMeter {
  private readonly times: number[] = []

  constructor(private readonly windowMs = 1000) {}

  frame(nowMs: number): void {
    this.times.push(nowMs)
    while (this.times.length > 2 && nowMs - (this.times[0] ?? nowMs) > this.windowMs) this.times.shift()
  }

  fps(): number {
    const first = this.times[0]
    const last = this.times[this.times.length - 1]
    if (first === undefined || last === undefined || this.times.length < 2 || last === first) return 0
    return ((this.times.length - 1) * 1000) / (last - first)
  }

  // FPS de l'image la plus lente de la fenêtre : repère les à-coups que la moyenne cache.
  minFps(): number {
    let worst = 0
    for (let i = 1; i < this.times.length; i++) worst = Math.max(worst, (this.times[i] ?? 0) - (this.times[i - 1] ?? 0))
    return worst > 0 ? 1000 / worst : 0
  }
}

export class FpsCounter {
  private readonly node = document.createElement('div')
  private lastRefresh = Number.NEGATIVE_INFINITY

  constructor(
    parent: HTMLElement,
    private readonly meter = new FpsMeter(),
    private readonly refreshMs = 250,
  ) {
    this.node.className = 'fps'
    this.node.hidden = true
    parent.append(this.node)
  }

  setVisible(visible: boolean): void {
    this.node.hidden = !visible
  }

  dispose(): void {
    this.node.remove()
  }

  // `slowFrames` : nombre de fois où la simulation a pris du retard (appareil trop lent).
  frame(nowMs: number, slowFrames = 0): void {
    this.meter.frame(nowMs)
    if (nowMs - this.lastRefresh < this.refreshMs) return
    this.lastRefresh = nowMs
    const base = `${Math.round(this.meter.fps())} FPS · min ${Math.round(this.meter.minFps())}`
    this.node.textContent = slowFrames > 0 ? `${base} · retard ×${slowFrames}` : base
  }
}
