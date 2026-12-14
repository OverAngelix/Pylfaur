import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three'

export interface Viewport {
  width: number
  height: number
}

export interface GridSize {
  width: number
  height: number
}

// Vue de dessus (`top`) ou inclinée en 3D (`tilt`).
export type ViewMode = 'top' | 'tilt'

export const TILT_FIELD_OF_VIEW = 40
export const DEFAULT_PITCH = (55 * Math.PI) / 180
export const MIN_PITCH = (30 * Math.PI) / 180
export const MAX_PITCH = (80 * Math.PI) / 180

// Vue sur la grille de l'éditeur : centre (en cases), zoom (pixels par case) et taille de l'écran. De dessus, les
// conversions écran ⇄ monde sont de simples formules (la caméra orthographique s'aligne dessus, camera.ts). En 3D, une
// caméra en perspective tourne autour du centre (`yaw`), inclinée de `pitch` au-dessus du sol, à une distance tirée du
// zoom ; la case sous un point de l'écran se trouve en lançant un rayon jusqu'au sol.
// Monde : x vers la droite, z vers le bas de l'écran (comme la coordonnée y de la grille).
export class EditorView {
  center: { x: number; z: number }
  zoom: number
  mode: ViewMode = 'top'
  // Rotation autour du centre (0 : le nord de la grille en haut de l'écran) et inclinaison au-dessus du sol.
  yaw = 0
  pitch = DEFAULT_PITCH
  readonly perspective = new PerspectiveCamera(TILT_FIELD_OF_VIEW, 1, 0.1, 400)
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
    this.aim()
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
    this.aim()
    this.zoom = this.clampZoom(relative * this.fitZoom)
    this.changed()
  }

  fit(): void {
    this.center = { x: this.grid.width / 2, z: this.grid.height / 2 }
    this.zoom = this.fitZoom
    this.changed()
  }

  setMode(mode: ViewMode): void {
    this.mode = mode
    this.changed()
  }

  // Tourne la caméra 3D autour du centre et l'incline (bornée : ni à plat, ni tout à fait de dessus).
  orbit(dYaw: number, dPitch = 0): void {
    this.yaw += dYaw
    this.pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, this.pitch + dPitch))
    this.changed()
  }

  setYaw(yaw: number): void {
    this.yaw = yaw
    this.changed()
  }

  screenToWorld(sx: number, sy: number): { x: number; z: number } {
    if (this.mode === 'tilt') return this.pick(sx, sy) ?? { ...this.center }
    return {
      x: this.center.x + (sx - this.size.width / 2) / this.zoom,
      z: this.center.z + (sy - this.size.height / 2) / this.zoom,
    }
  }

  worldToScreen(x: number, z: number): { x: number; y: number } {
    if (this.mode === 'tilt') {
      const point = new Vector3(x, 0, z).project(this.perspective)
      return { x: ((point.x + 1) / 2) * this.size.width, y: ((1 - point.y) / 2) * this.size.height }
    }
    return {
      x: this.size.width / 2 + (x - this.center.x) * this.zoom,
      y: this.size.height / 2 + (z - this.center.z) * this.zoom,
    }
  }

  // Point du sol sous un point de l'écran, en 3D ; null si le rayon passe au-dessus de l'horizon.
  private pick(sx: number, sy: number): { x: number; z: number } | null {
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2((sx / this.size.width) * 2 - 1, 1 - (sy / this.size.height) * 2), this.perspective)
    const hit = ray.ray.intersectPlane(GROUND, new Vector3())
    return hit ? { x: hit.x, z: hit.z } : null
  }

  // Place la caméra 3D : sa distance donne, au centre, autant de pixels par case que le zoom de la vue de dessus.
  private aim(): void {
    const camera = this.perspective
    camera.aspect = this.size.width / Math.max(1, this.size.height)
    const distance = this.size.height / this.zoom / (2 * Math.tan(((TILT_FIELD_OF_VIEW / 2) * Math.PI) / 180))
    const flat = Math.cos(this.pitch) * distance
    camera.position.set(this.center.x + Math.sin(this.yaw) * flat, Math.sin(this.pitch) * distance, this.center.z + Math.cos(this.yaw) * flat)
    camera.up.set(0, 1, 0)
    camera.lookAt(this.center.x, 0, this.center.z)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }

  // Met le point `world` du monde sous (sx, sy). En 3D, quelques corrections successives suffisent (la perspective
  // change un peu à chaque déplacement du centre).
  private place(world: { x: number; z: number }, sx: number, sy: number): void {
    if (this.mode === 'top') {
      this.center = this.clampCenter({
        x: world.x - (sx - this.size.width / 2) / this.zoom,
        z: world.z - (sy - this.size.height / 2) / this.zoom,
      })
      return
    }
    for (let i = 0; i < 4; i++) {
      this.aim()
      const under = this.pick(sx, sy)
      if (!under) return
      this.center = this.clampCenter({ x: this.center.x + world.x - under.x, z: this.center.z + world.z - under.z })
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

  // Déplace la vue : le contenu suit le doigt de (dx, dy) pixels. `at` : où est le doigt maintenant ; en perspective, c'est
  // le point saisi à cet endroit qui doit le suivre (par défaut le milieu de l'écran).
  panBy(dx: number, dy: number, at = { x: this.size.width / 2, y: this.size.height / 2 }): void {
    if (this.mode === 'tilt') this.place(this.screenToWorld(at.x - dx, at.y - dy), at.x, at.y)
    else this.center = this.clampCenter({ x: this.center.x - dx / this.zoom, z: this.center.z - dy / this.zoom })
    this.changed()
  }

  // Zoome en gardant fixe le point du monde sous (sx, sy), comme un pincement.
  zoomAt(factor: number, sx: number, sy: number): void {
    const anchor = this.screenToWorld(sx, sy)
    this.zoom = this.clampZoom(this.zoom * factor)
    this.place(anchor, sx, sy)
    this.changed()
  }

  // Fixe le zoom et place le point `world` du monde sous (sx, sy) : l'état ne dépend que de ces valeurs, pas du chemin
  // parcouru, ce qui rend le pincement fiable même quand les doigts bougent un par un.
  anchor(world: { x: number; z: number }, sx: number, sy: number, zoom: number): void {
    this.zoom = this.clampZoom(zoom)
    this.place(world, sx, sy)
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
    this.aim()
    for (const listener of this.listeners) listener()
  }
}

const GROUND = new Plane(new Vector3(0, 1, 0), 0)
