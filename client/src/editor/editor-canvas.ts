import { WebGLRenderer } from 'three'
import type { OrthographicCamera } from 'three'
import { modelSet } from '../scene/game-models.ts'
import { onTokenLoaded } from '../scene/tokens.ts'
import { applyViewToCamera, createEditorCamera } from './camera.ts'
import type { CastleEditor } from './castle-editor.ts'
import { EditorScene } from './editor-scene.ts'
import { EditorGestures } from './gestures.ts'
import { bindPointerEvents } from './pointer-binding.ts'
import { EditorView } from './view.ts'

export interface EditorCanvasOptions {
  isHandMode: () => boolean
}

// Rendu et pointeurs de l'éditeur dans un conteneur : la scène se redessine seulement quand le château
// ou la vue changent (pas de boucle continue : on ménage la batterie du téléphone).
export class EditorCanvas {
  readonly view: EditorView
  private readonly renderer: WebGLRenderer
  private readonly camera: OrthographicCamera
  private readonly scene: EditorScene
  private readonly unbindPointers: () => void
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

    this.view = new EditorView({ width: editor.width, height: editor.height }, this.size())
    this.camera = createEditorCamera(this.view)
    this.scene = new EditorScene(editor.width, editor.height, modelSet())
    this.sync()

    this.unbindPointers = bindPointerEvents(this.renderer.domElement, new EditorGestures(editor, this.view), options)
    this.unsubscribe = [
      editor.subscribe(() => {
        this.sync()
        this.schedule()
      }),
      this.view.subscribe(() => {
        applyViewToCamera(this.view, this.camera)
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

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    window.removeEventListener('resize', this.resize)
    this.observer?.disconnect()
    this.unbindPointers()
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
      if (!this.disposed) this.renderer.render(this.scene.scene, this.camera)
    })
  }
}
