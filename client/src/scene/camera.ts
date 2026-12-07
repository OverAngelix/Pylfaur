import { PerspectiveCamera, Vector3 } from 'three'
import type { Room } from '@castle-raid/sim'

const WALL_HEIGHT = 1

// Caméra fixe en plongée : on recule jusqu'à ce que toute la salle tienne à l'écran,
// quel que soit le format (ordinateur en paysage, téléphone en portrait).
export function fitCamera(camera: PerspectiveCamera, room: Room, aspect: number, tiltDegrees = 62): void {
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

export function createCamera(room: Room, aspect: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(40, aspect, 0.1, 500)
  fitCamera(camera, room, aspect)
  return camera
}
