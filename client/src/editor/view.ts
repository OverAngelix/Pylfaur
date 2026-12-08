export interface Viewport {
  width: number
  height: number
}

export interface GridSize {
  width: number
  height: number
}

// Vue de dessus sur la grille de l'éditeur : centre (en cases), zoom (pixels par case) et taille de l'écran.
// Les conversions écran ⇄ monde sont de simples formules, sans Three.js : la caméra s'aligne dessus (camera.ts).
// Monde : x vers la droite, z vers le bas de l'écran (comme la coordonnée y de la grille).
export class EditorView {
  center: { x: number; z: number }
  zoom: number
  private size: Viewport
  private readonly listeners = new Set<() => void>()

  constructor(
    readonly grid: GridSize,
    viewport: Viewport,
    private readonly margin = 0.92,
  ) {
    this.size = { ...viewport }
    this.center = { x: grid.width / 2, z: grid.height / 2 }
    this.zoom = this.fitZoom
  }

  get viewport(): Viewport {
    return { ...this.size }
  }

  // Zoom auquel toute la grille tient à l'écran, avec une marge.
  get fitZoom(): number {
    return Math.min((this.size.width * this.margin) / this.grid.width, (this.size.height * this.margin) / this.grid.height)
  }

  get minZoom(): number {
    return this.fitZoom * 0.6
  }

  get maxZoom(): number {
    return this.fitZoom * 5
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  // Changement de taille ou rotation de l'écran : on garde le centre et le niveau de zoom relatif.
  setViewport(viewport: Viewport): void {
    const relative = this.zoom / this.fitZoom
    this.size = { ...viewport }
    this.zoom = this.clampZoom(relative * this.fitZoom)
    this.changed()
  }

  fit(): void {
    this.center = { x: this.grid.width / 2, z: this.grid.height / 2 }
    this.zoom = this.fitZoom
    this.changed()
  }

  screenToWorld(sx: number, sy: number): { x: number; z: number } {
    return {
      x: this.center.x + (sx - this.size.width / 2) / this.zoom,
      z: this.center.z + (sy - this.size.height / 2) / this.zoom,
    }
  }

  worldToScreen(x: number, z: number): { x: number; y: number } {
    return {
      x: this.size.width / 2 + (x - this.center.x) * this.zoom,
      y: this.size.height / 2 + (z - this.center.z) * this.zoom,
    }
  }

  // Case sous un point de l'écran, ou null hors de la grille.
  cellAt(sx: number, sy: number): { x: number; y: number } | null {
    const world = this.screenToWorld(sx, sy)
    const x = Math.floor(world.x)
    const y = Math.floor(world.z)
    if (x < 0 || y < 0 || x >= this.grid.width || y >= this.grid.height) return null
    return { x, y }
  }

  // Déplace la vue : le contenu suit le doigt de (dx, dy) pixels.
  panBy(dx: number, dy: number): void {
    this.center = this.clampCenter({ x: this.center.x - dx / this.zoom, z: this.center.z - dy / this.zoom })
    this.changed()
  }

  // Zoome en gardant fixe le point du monde sous (sx, sy), comme un pincement.
  zoomAt(factor: number, sx: number, sy: number): void {
    const anchor = this.screenToWorld(sx, sy)
    this.zoom = this.clampZoom(this.zoom * factor)
    this.center = this.clampCenter({
      x: anchor.x - (sx - this.size.width / 2) / this.zoom,
      z: anchor.z - (sy - this.size.height / 2) / this.zoom,
    })
    this.changed()
  }

  // Fixe le zoom et place le point `world` du monde sous (sx, sy) : l'état ne dépend que de ces valeurs, pas du chemin
  // parcouru, ce qui rend le pincement fiable même quand les doigts bougent un par un.
  anchor(world: { x: number; z: number }, sx: number, sy: number, zoom: number): void {
    this.zoom = this.clampZoom(zoom)
    this.center = this.clampCenter({
      x: world.x - (sx - this.size.width / 2) / this.zoom,
      z: world.z - (sy - this.size.height / 2) / this.zoom,
    })
    this.changed()
  }

  private clampZoom(zoom: number): number {
    return Math.min(this.maxZoom, Math.max(this.minZoom, zoom))
  }

  // Le centre reste dans la grille : on ne peut pas perdre le château hors de l'écran.
  private clampCenter(center: { x: number; z: number }): { x: number; z: number } {
    return {
      x: Math.min(this.grid.width, Math.max(0, center.x)),
      z: Math.min(this.grid.height, Math.max(0, center.z)),
    }
  }

  private changed(): void {
    for (const listener of this.listeners) listener()
  }
}
