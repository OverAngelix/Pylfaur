import type { CastleEditor } from './castle-editor.ts'
import type { EditorView } from './view.ts'

type Mode = 'idle' | 'paint' | 'navigate' | 'orbit'

// Rotation (radians par pixel) et inclinaison de la caméra 3D au clic droit glissé.
export const ORBIT_SPEED = 0.008
export const TILT_SPEED = 0.005

interface Point {
  x: number
  y: number
}

export interface PointerOptions {
  // Un seul pointeur qui déplace la vue au lieu de peindre (clic du milieu, outil « main »).
  pan?: boolean
  // Clic droit : déplace la vue de dessus, tourne et incline la caméra en 3D.
  secondary?: boolean
}

// Traduit des pointeurs (doigts, souris) en actions sur l'éditeur et sa vue, sans rien connaître du DOM :
// un doigt peint, deux doigts pincent (zoom) et déplacent la vue. L'interface lui transmet les événements bruts.
export class EditorGestures {
  mode: Mode = 'idle'
  private readonly pointers = new Map<number, Point>()
  // État de la vue au début du pincement : le zoom et le déplacement se calculent depuis cet état, pas pas à pas.
  private pinch: { zoom: number; distance: number; angle: number; yaw: number; world: { x: number; z: number } } | null = null

  constructor(
    private readonly editor: CastleEditor,
    private readonly view: EditorView,
  ) {}

  pointerDown(id: number, x: number, y: number, options: PointerOptions = {}): void {
    this.pointers.set(id, { x, y })

    if (this.mode === 'idle') {
      if (options.secondary && this.view.mode === 'tilt') {
        this.mode = 'orbit'
        return
      }
      if (options.pan || options.secondary) {
        this.mode = 'navigate'
        return
      }
      this.mode = 'paint'
      this.editor.beginStroke()
      this.paintAt(x, y)
      return
    }

    // Un second doigt arrive : le premier ne voulait pas peindre, on défait ce qu'il a posé et on navigue.
    if (this.mode === 'paint') {
      this.editor.cancelStroke()
      this.mode = 'navigate'
    }
    this.startPinch()
  }

  pointerMove(id: number, x: number, y: number): void {
    const pointer = this.pointers.get(id)
    if (!pointer) return
    const dx = x - pointer.x
    const dy = y - pointer.y
    pointer.x = x
    pointer.y = y

    if (this.mode === 'paint') {
      this.paintAt(x, y)
    } else if (this.mode === 'navigate') {
      this.navigate(dx, dy, pointer)
    } else if (this.mode === 'orbit') {
      this.view.orbit(-dx * ORBIT_SPEED, dy * TILT_SPEED)
    }
  }

  pointerUp(id: number): void {
    if (!this.pointers.delete(id)) return
    if (this.mode === 'paint') this.editor.endStroke()
    this.settle()
  }

  // Le système reprend la main (appel, geste système) : on abandonne ce que le geste avait peint.
  pointerCancel(id: number): void {
    if (!this.pointers.delete(id)) return
    if (this.mode === 'paint') this.editor.cancelStroke()
    this.settle()
  }

  wheel(deltaY: number, x: number, y: number): void {
    this.view.zoomAt(Math.exp(-deltaY * 0.0015), x, y)
  }

  private settle(): void {
    if (this.pointers.size === 0) this.mode = 'idle'
    // Un doigt qui reste après un pincement déplace la vue ; il ne peint pas par accident.
    this.startPinch()
  }

  private paintAt(x: number, y: number): void {
    const cell = this.view.cellAt(x, y)
    if (cell) this.editor.paintTo(cell.x, cell.y)
  }

  private startPinch(): void {
    const now = this.mode === 'navigate' ? this.measure() : null
    this.pinch = now
      ? { zoom: this.view.zoom, distance: now.distance, angle: now.angle, yaw: this.view.yaw, world: this.view.screenToWorld(now.mid.x, now.mid.y) }
      : null
  }

  private navigate(dx: number, dy: number, at: Point): void {
    const now = this.measure()
    if (!now) {
      this.view.panBy(dx, dy, at)
      return
    }
    if (!this.pinch) this.startPinch()
    const start = this.pinch
    if (!start) return
    // En 3D, deux doigts qui tournent font pivoter la vue (l'inclinaison reste fixe au doigt).
    if (this.view.mode === 'tilt') this.view.setYaw(start.yaw - (now.angle - start.angle))
    // Le point du monde qui était sous le milieu des deux doigts reste sous leur milieu, à l'échelle de leur écartement.
    const zoom = start.distance > 0 ? start.zoom * (now.distance / start.distance) : start.zoom
    this.view.anchor(start.world, now.mid.x, now.mid.y, zoom)
  }

  // Distance et milieu des deux premiers pointeurs, ou null s'il n'y en a pas deux.
  private measure(): { distance: number; angle: number; mid: Point } | null {
    if (this.pointers.size < 2) return null
    const [a, b] = [...this.pointers.values()] as [Point, Point]
    return { distance: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  }
}
