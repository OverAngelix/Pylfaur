import { PerspectiveCamera, Vector3 } from 'three'

const WALL_HEIGHT = 1

// Caméra fixe en plongée : on recule jusqu'à ce que toute la salle tienne à l'écran,
// quel que soit le format (ordinateur en paysage, téléphone en portrait).
export function fitCamera(camera: PerspectiveCamera, room: { width: number; height: number }, aspect: number, tiltDegrees = 62): void {
  camera.aspect = aspect
  const tilt = (tiltDegrees * Math.PI) / 180
  const target = new Vector3(room.width / 2, 0, room.height / 2)
  const corners = [0, WALL_HEIGHT].flatMap((y) =>
    [0, room.width].flatMap((x) => [0, room.height].map((z) => new Vector3(x, y, z))),
  )

  for (let distance = 4; distance <= 200; distance += 0.25) {
    camera.position.set(target.x, Math.sin(tilt) * distance, target.z + Math.cos(tilt) * distance)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    const fits = corners.every((c) => {
      const p = c.clone().project(camera)
      return Math.abs(p.x) <= 0.92 && Math.abs(p.y) <= 0.92 && p.z < 1
    })
    if (fits) return
  }
}

// Caméra de raid : elle suit le héros de près et ne montre qu'une fenêtre autour de lui, pour que le joueur découvre le château
// (sa disposition, la place du trésor) en avançant. La fenêtre fait VIEW_DEPTH cases de profondeur ; sa largeur suit le format
// de l'écran, bornée pour qu'un écran très large ne montre pas trop et un téléphone en portrait assez.
export const VIEW_DEPTH = 7
export const VIEW_MIN_WIDTH = 6
export const VIEW_MAX_WIDTH = 11

export function viewWindow(aspect: number): { width: number; height: number } {
  return { width: Math.min(VIEW_MAX_WIDTH, Math.max(VIEW_MIN_WIDTH, VIEW_DEPTH * aspect)), height: VIEW_DEPTH }
}

export function createCamera(aspect: number): { camera: PerspectiveCamera; offset: Vector3 } {
  const camera = new PerspectiveCamera(40, aspect, 0.1, 500)
  return { camera, offset: fitFollowCamera(camera, aspect) }
}

// Recule la caméra jusqu'à ce que la fenêtre tienne à l'écran ; renvoie le décalage de la caméra par rapport au héros.
export function fitFollowCamera(camera: PerspectiveCamera, aspect: number, tiltDegrees = 62): Vector3 {
  const window = viewWindow(aspect)
  fitCamera(camera, window, aspect, tiltDegrees)
  return camera.position.clone().sub(new Vector3(window.width / 2, 0, window.height / 2))
}

// Place la caméra sur le héros (coordonnées de la scène : x, z) en gardant le décalage.
export function followHero(camera: PerspectiveCamera, offset: Vector3, x: number, z: number): void {
  camera.position.set(x + offset.x, offset.y, z + offset.z)
  camera.lookAt(x, 0, z)
  camera.updateMatrixWorld(true)
}
