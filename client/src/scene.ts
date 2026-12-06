import { BoxGeometry, Mesh, MeshBasicMaterial, Scene } from 'three'

// Scène de départ, remplacée par la vraie salle en 1d.
export function createPlaceholderScene() {
  const scene = new Scene()
  scene.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: 0x4488ff })))
  return scene
}
