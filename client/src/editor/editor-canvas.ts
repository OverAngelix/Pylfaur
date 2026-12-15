import { WebGLRenderer } from 'three'
import type { Camera, OrthographicCamera } from 'three'
import { modelSet } from '../scene/game-models.ts'
import { onTokenLoaded } from '../scene/tokens.ts'
import { cellLabel } from './cell-label.ts'
import { applyViewToCamera, createEditorCamera } from './camera.ts'
import type { HeroId } from '@pylfaur/sim'
import type { CastleEditor } from './castle-editor.ts'
import { EditorScene } from './editor-scene.ts'
import { EditorGestures } from './gestures.ts'
import { bindPointerEvents } from './pointer-binding.ts'
import { EditorView } from './view.ts'
import type { ViewMode } from './view.ts'

export interface EditorCanvasOptions {
  isHandMode: () => boolean
  // Héros choisi, montré sur le départ en vue 3D.
  hero?: HeroId
}

// Rendu et pointeurs de l'éditeur dans un conteneur : la scène se redessine seulement quand le château
// ou la vue changent (pas de boucle continue : on ménage la batterie du téléphone).
export class EditorCanvas {
  readonly view: EditorView
  private readonly renderer: WebGLRenderer
  private readonly topCamera: OrthographicCamera
  private readonly scene: EditorScene
  private readonly unbindPointers: () => void
  private unbindHover: () => void = () => {}
  private toggle: HTMLButtonElement | null = null
  private hoverCell: { x: number; y: number } | null = null
  // Nom de l'élément sous la souris, près du curseur.
  private readonly label = document.createElement('div')
  private looping = false
  private readonly unsubscribe: (() => void)[]
  private readonly observer: ResizeObserver | null
  private frameId = 0
  private disposed = false

  constructor(
    private readonly container: HTMLElement,
    private readonly editor: CastleEditor,
    options: EditorCanvasOptions,
  ) {
    // Lève une erreur si WebGL est indisponible : l'écran appelant l'affiche.
    this.renderer = new WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.domElement.className = 'editor-canvas'
    container.append(this.renderer.domElement)
    this.label.className = 'editor-hover-label'
    this.label.hidden = true
    container.append(this.label)

    this.view = new EditorView({ width: editor.width, height: editor.height }, this.size())
    this.topCamera = createEditorCamera(this.view)
    this.scene = new EditorScene(editor.width, editor.height, modelSet(), options.hero)
    this.sync()
    // Sans modèles, pas de vue 3D : le bouton n'existe pas.
    if (modelSet()) this.makeToggle(container)

    this.unbindPointers = bindPointerEvents(this.renderer.domElement, new EditorGestures(editor, this.view), options)
    const hover = (e: PointerEvent) => this.hover(e)
    this.renderer.domElement.addEventListener('pointermove', hover)
    this.renderer.domElement.addEventListener('pointerleave', this.clearHover)
    this.unbindHover = () => {
      this.renderer.domElement.removeEventListener('pointermove', hover)
      this.renderer.domElement.removeEventListener('pointerleave', this.clearHover)
    }
    this.unsubscribe = [
      editor.subscribe(() => {
        this.sync()
        this.schedule()
      }),
      this.view.subscribe(() => {
        applyViewToCamera(this.view, this.topCamera)
        this.schedule()
      }),
      onTokenLoaded(() => this.schedule()),
    ]

    // Le panneau d'édition peut changer la taille du conteneur (rotation, clavier) : on suit le conteneur, pas la fenêtre.
    this.observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.resize())
    this.observer?.observe(container)
    window.addEventListener('resize', this.resize)
    this.resize()
  }

  private sync(): void {
    this.scene.sync(this.editor.plan.rows, this.editor.roomTemplates, this.editor.focusSlot, {
      add: this.editor.movingSlot === null && this.editor.tool === 'room' ? this.editor.addTargets : [],
      move: this.editor.moveTargets,
    })
  }

  // Recentre et recadre toute la grille.
  fit(): void {
    this.view.fit()
  }

  get mode(): ViewMode {
    return this.view.mode
  }

  // Bascule entre la vue de dessus (jetons, précise) et la vue 3D (modèles, caméra libre).
  setMode(mode: ViewMode): void {
    if (mode === 'tilt' && !modelSet()) return
    this.view.setMode(mode)
    this.scene.setMode(mode)
    if (this.toggle) {
      this.toggle.dataset.mode = mode
      this.toggle.textContent = mode === 'top' ? '3D' : 'Dessus'
      this.toggle.setAttribute('aria-label', mode === 'top' ? 'Passer en vue 3D' : 'Passer en vue de dessus')
    }
    this.hoverCell = null
    this.label.hidden = true
    this.scene.setHover(null)
    this.schedule()
    if (mode === 'tilt') this.loop()
  }

  private makeToggle(container: HTMLElement): void {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'editor-view-toggle'
    button.dataset.action = 'view-mode'
    button.dataset.mode = 'top'
    button.textContent = '3D'
    button.setAttribute('aria-label', 'Passer en vue 3D')
    button.addEventListener('click', () => this.setMode(this.view.mode === 'top' ? 'tilt' : 'top'))
    container.append(button)
    this.toggle = button
  }

  // Case visée sous le curseur (souris) : surlignée pour voir où l'élément va tomber.
  private hover(e: PointerEvent): void {
    if (e.pointerType === 'touch') return
    if (e.buttons !== 0) {
      this.label.hidden = true
      return
    }
    const rect = this.renderer.domElement.getBoundingClientRect()
    const cell = this.view.cellAt(e.clientX - rect.left, e.clientY - rect.top)
    if (cell?.x === this.hoverCell?.x && cell?.y === this.hoverCell?.y) return
    this.hoverCell = cell
    this.scene.setHover(this.view.mode === 'tilt' ? cell : null)
    this.showLabel(cell ? this.labelAt(cell.x, cell.y) : null, e.clientX - rect.left, e.clientY - rect.top)
    this.schedule()
  }

  private labelAt(x: number, y: number): string | null {
    const tile = this.editor.tileAt(x, y)
    const kind = tile === '#' ? this.editor.cellInfo(x, y)?.kind : null
    return cellLabel(tile, kind === 'floor' || kind === 'door')
  }

  private showLabel(text: string | null, x: number, y: number): void {
    this.label.hidden = text === null
    if (text === null) return
    this.label.textContent = text
    this.label.style.left = `${x + 14}px`
    this.label.style.top = `${y + 16}px`
  }

  private readonly clearHover = (): void => {
    this.hoverCell = null
    this.label.hidden = true
    this.scene.setHover(null)
    this.schedule()
  }

  // En 3D, les personnages bougent : on redessine à chaque image tant que la vue reste inclinée.
  private loop(): void {
    if (this.looping) return
    this.looping = true
    let last = performance.now()
    const frame = (now: number) => {
      if (this.disposed || this.view.mode !== 'tilt') {
        this.looping = false
        return
      }
      this.scene.animate(Math.min(0.1, (now - last) / 1000))
      last = now
      this.renderer.render(this.scene.scene, this.camera())
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }

  private camera(): Camera {
    return this.view.mode === 'tilt' ? this.view.perspective : this.topCamera
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    window.removeEventListener('resize', this.resize)
    this.observer?.disconnect()
    this.unbindPointers()
    this.unbindHover()
    this.toggle?.remove()
    this.label.remove()
    for (const stop of this.unsubscribe) stop()
    this.scene.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private size(): { width: number; height: number } {
    return { width: Math.max(1, this.container.clientWidth), height: Math.max(1, this.container.clientHeight) }
  }

  private readonly resize = (): void => {
    const size = this.size()
    this.renderer.setSize(size.width, size.height)
    this.view.setViewport(size)
  }

  private schedule(): void {
    if (this.frameId || this.disposed) return
    this.frameId = requestAnimationFrame(() => {
      this.frameId = 0
      if (!this.disposed) this.renderer.render(this.scene.scene, this.camera())
    })
  }
}
