import { OrthographicCamera } from 'three'
import type { EditorView } from './view.ts'

// Aligne une caméra orthographique de dessus sur la vue : un point du monde se projette exactement
// où `view.worldToScreen` le prévoit, donc les clics retombent sur la bonne case.
export function applyViewToCamera(view: EditorView, camera: OrthographicCamera): void {
  const { width, height } = view.viewport
  const halfWidth = width / (2 * view.zoom)
  const halfHeight = height / (2 * view.zoom)
  camera.left = -halfWidth
  camera.right = halfWidth
  camera.top = halfHeight
  camera.bottom = -halfHeight
  camera.near = 0.1
  camera.far = 100
  // La caméra regarde vers le bas ; « haut de l'écran » = z décroissant (nord de la grille).
  camera.up.set(0, 0, -1)
  camera.position.set(view.center.x, 50, view.center.z)
  camera.lookAt(view.center.x, 0, view.center.z)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
}

export function createEditorCamera(view: EditorView): OrthographicCamera {
  const camera = new OrthographicCamera()
  applyViewToCamera(view, camera)
  return camera
}
