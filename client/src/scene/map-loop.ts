// Boucle d'animation commune aux cartes 2D de l'Atelier (mine, clairière) : un canevas, sa taille, ses images à 30 par seconde, les animations
// réduites (une image fixe) et la libération. Sans contexte 2D (vieux navigateur, tests), rien n'est dessiné.
export interface MapLoopOptions {
  reducedMotion?: boolean
  // Horloge de l'appareil en millisecondes (temps réel), remplaçable dans les tests.
  now?: () => number
}

const FRAME_SECONDS = 1 / 30

export function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n))
}

export abstract class MapLoop {
  protected readonly ctx: CanvasRenderingContext2D | null
  protected readonly now: () => number
  protected reducedMotion: boolean
  protected width = 0
  protected height = 0
  protected ratio = 1
  private frameId = 0
  private lastDraw = -Infinity
  private disposed = false

  constructor(protected readonly canvas: HTMLCanvasElement, options: MapLoopOptions = {}) {
    this.ctx = canvas.getContext('2d')
    this.reducedMotion = options.reducedMotion ?? false
    this.now = options.now ?? (() => Date.now())
  }

  // Dessine une image. `snap` : ce qui marche se place tout de suite à son but (redimensionnement, animations réduites, premier état).
  protected abstract render(ctx: CanvasRenderingContext2D, seconds: number, snap: boolean): void
  // Faux tant qu'il n'y a rien à dessiner (pas encore d'état du serveur).
  protected abstract ready(): boolean

  resize(): void {
    this.width = this.canvas.clientWidth || 300
    this.height = this.canvas.clientHeight || 300
    this.ratio = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.round(this.width * this.ratio)
    this.canvas.height = Math.round(this.height * this.ratio)
    this.draw(true)
  }

  setReducedMotion(reduced: boolean): void {
    if (reduced === this.reducedMotion || this.disposed) return
    this.reducedMotion = reduced
    this.restart(true)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stop()
  }

  // Après un nouvel état : une image tout de suite, puis la boucle repart.
  protected restart(snap = false): void {
    this.stop()
    this.draw(snap)
    this.schedule()
  }

  protected draw(snap = false): void {
    if (!this.ctx || this.disposed || !this.ready()) return
    this.render(this.ctx, this.now() / 1000, snap || this.reducedMotion)
  }

  private schedule(): void {
    if (this.disposed || this.reducedMotion || !this.ctx || !this.ready()) return
    this.frameId = requestAnimationFrame(this.loop)
  }

  private stop(): void {
    if (this.frameId !== 0) cancelAnimationFrame(this.frameId)
    this.frameId = 0
  }

  private readonly loop = (): void => {
    this.frameId = 0
    const seconds = this.now() / 1000
    if (seconds - this.lastDraw >= FRAME_SECONDS) {
      this.lastDraw = seconds
      this.draw()
    }
    this.schedule()
  }
}
