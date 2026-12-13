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

// Rectangle qui contient tout le sol, mur d'enceinte compris : les emplacements de salle restés vides n'en font pas partie.
export function floorBounds(room: { width: number; height: number; walls: readonly boolean[] }): { x: number; y: number; width: number; height: number } {
  let [left, top, right, bottom] = [room.width, room.height, -1, -1]
  room.walls.forEach((wall, i) => {
    if (wall) return
    const x = i % room.width
    const y = Math.floor(i / room.width)
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  })
  if (right < 0) return { x: 0, y: 0, width: room.width, height: room.height }
  const x = Math.max(0, left - 1)
  const y = Math.max(0, top - 1)
  return { x, y, width: Math.min(room.width, right + 2) - x, height: Math.min(room.height, bottom + 2) - y }
}

// Vue d'ensemble d'un château (replay du défenseur), cadrée sur ses salles.
export function fitOverviewCamera(camera: PerspectiveCamera, room: { width: number; height: number; walls: readonly boolean[] }, aspect: number): void {
  const bounds = floorBounds(room)
  fitCamera(camera, bounds, aspect)
  camera.position.x += bounds.x
  camera.position.z += bounds.y
  camera.updateMatrixWorld(true)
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
