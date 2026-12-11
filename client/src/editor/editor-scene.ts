import {
  AmbientLight, BoxGeometry, BufferGeometry, Color, CylinderGeometry, DirectionalLight, InstancedMesh, Matrix4, Mesh,
  MeshLambertMaterial, Scene,
} from 'three'
import { GUARDIAN_BY_CHAR, GUARDIAN_KINDS, TRAP_BY_CHAR, TRAP_KINDS, roomLayout } from '@castle-raid/sim'
import type { GuardianKind, RoomTemplateId, TrapKind } from '@castle-raid/sim'
import { GUARDIAN_STYLE, guardianGeometry } from '../scene/guardian-style.ts'
import { COLORS } from '../scene/room-scene.ts'
import { TRAP_STYLE } from '../scene/trap-style.ts'

// Scène 3D de la grille en cours d'édition. Contrairement à la salle de jeu, elle accepte un plan incomplet
// ou invalide (pas de départ, pas de trésor…) : on dessine ce qu'il y a.
export class EditorScene {
  readonly scene = new Scene()
  readonly walls: InstancedMesh
  readonly floor: InstancedMesh
  // Un ensemble d'instances par type de piège.
  readonly trapMeshes: Record<TrapKind, InstancedMesh>
  // Un ensemble d'instances par type de gardien.
  readonly guardianMeshes: Record<GuardianKind, InstancedMesh>
  readonly barricades: InstancedMesh
  // Murs ajoutés par le joueur (payants), d'une autre teinte que ceux des salles.
  readonly extraWalls: InstancedMesh
  // Repères au sol des emplacements encore libres.
  readonly slotMarkers: InstancedMesh
  readonly startMarker: Mesh
  readonly treasureMarker: Mesh
  private readonly disposables: { dispose(): void }[] = []

  constructor(
    private readonly width: number,
    private readonly height: number,
  ) {
    const max = width * height
    this.scene.background = new Color(COLORS.background)
    this.scene.add(new AmbientLight(0xffffff, 1.4))
    const sun = new DirectionalLight(0xffffff, 2.2)
    sun.position.set(width * 0.3, 12, height * 1.2)
    this.scene.add(sun)

    const instanced = (geometry: BufferGeometry, color: number): InstancedMesh => {
      const material = new MeshLambertMaterial({ color })
      const mesh = new InstancedMesh(geometry, material, max)
      mesh.count = 0
      // Three.js calcule la boîte englobante d'un InstancedMesh une seule fois, au premier rendu : si l'ensemble est
      // vide à ce moment-là (aucun piège posé), il serait écarté de l'affichage pour toujours. La scène est minuscule.
      mesh.frustumCulled = false
      this.disposables.push(geometry, material)
      this.scene.add(mesh)
      return mesh
    }
    this.walls = instanced(new BoxGeometry(1, 1, 1), COLORS.wall)
    this.floor = instanced(new BoxGeometry(1, 0.1, 1), 0xffffff)
    this.extraWalls = instanced(new BoxGeometry(1, 0.8, 1), COLORS.extraWall)
    this.slotMarkers = instanced(new BoxGeometry(0.5, 0.04, 0.5), COLORS.slotMarker)
    this.trapMeshes = Object.fromEntries(
      TRAP_KINDS.map((kind) => [kind, instanced(new BoxGeometry(...TRAP_STYLE[kind].size), TRAP_STYLE[kind].color)]),
    ) as Record<TrapKind, InstancedMesh>
    this.guardianMeshes = Object.fromEntries(
      GUARDIAN_KINDS.map((kind) => [kind, instanced(guardianGeometry(kind), GUARDIAN_STYLE[kind].color)]),
    ) as Record<GuardianKind, InstancedMesh>
    this.barricades = instanced(new BoxGeometry(0.9, 0.8, 0.9), COLORS.barricade)

    const treasureMaterial = new MeshLambertMaterial({ color: COLORS.treasure, emissive: COLORS.treasure, emissiveIntensity: 0.35 })
    const treasureGeometry = new BoxGeometry(0.6, 0.5, 0.6)
    this.treasureMarker = new Mesh(treasureGeometry, treasureMaterial)
    const heroMaterial = new MeshLambertMaterial({ color: COLORS.hero.sword })
    const heroGeometry = new CylinderGeometry(0.3, 0.3, 0.7, 20)
    this.startMarker = new Mesh(heroGeometry, heroMaterial)
    this.disposables.push(treasureMaterial, treasureGeometry, heroMaterial, heroGeometry)
    this.treasureMarker.visible = false
    this.startMarker.visible = false
    this.scene.add(this.treasureMarker, this.startMarker)
  }

  // Aligne la scène sur les lignes du plan (légende : # mur, . sol, S départ, T trésor, B barricade, un caractère par piège, un chiffre par gardien).
  // Avec les modèles des salles : repères d'emplacements, murs payants distingués, teinte par salle et salle désignée en clair.
  sync(rows: readonly string[], rooms?: readonly RoomTemplateId[], focusSlot: number | null = null): void {
    const layout = rooms ? roomLayout(rooms) : null
    let extraWalls = 0
    let markers = 0
    const matrix = new Matrix4()
    const color = new Color()
    let walls = 0
    let floor = 0
    const trapCounts = Object.fromEntries(TRAP_KINDS.map((k) => [k, 0])) as Record<TrapKind, number>
    const guardianCounts = Object.fromEntries(GUARDIAN_KINDS.map((k) => [k, 0])) as Record<GuardianKind, number>
    let barricades = 0
    this.startMarker.visible = false
    this.treasureMarker.visible = false

    for (let y = 0; y < this.height; y++) {
      const row = rows[y] ?? ''
      for (let x = 0; x < this.width; x++) {
        const tile = row[x] ?? '.'
        const cx = x + 0.5
        const cz = y + 0.5
        const info = layout?.[y]?.[x]
        if (tile === '#') {
          // Un mur sur un sol ou une porte du modèle est un mur ajouté (payant).
          if (info && (info.kind === 'floor' || info.kind === 'slot' || info.kind === 'door')) this.extraWalls.setMatrixAt(extraWalls++, matrix.makeTranslation(cx, 0.4, cz))
          else this.walls.setMatrixAt(walls++, matrix.makeTranslation(cx, 0.5, cz))
          continue
        }
        this.floor.setMatrixAt(floor, matrix.makeTranslation(cx, -0.05, cz))
        const tint = info && info.slot >= 0 ? (info.slot === focusSlot ? COLORS.slotFocus : COLORS.slotTint[info.slot % 4]!) : null
        this.floor.setColorAt(floor++, color.setHex(tile === 'S' ? COLORS.start : tint ?? ((x + y) % 2 === 0 ? COLORS.floorA : COLORS.floorB)))
        if (tint !== null && tile !== 'S' && (x + y) % 2 === 1) color.multiplyScalar(0.92)
        if (info?.kind === 'slot' && tile === '.') this.slotMarkers.setMatrixAt(markers++, matrix.makeTranslation(cx, 0.02, cz))
        const trap = TRAP_BY_CHAR[tile]
        const guardian = GUARDIAN_BY_CHAR[tile]
        if (guardian) {
          this.guardianMeshes[guardian].setMatrixAt(guardianCounts[guardian]++, matrix.makeTranslation(cx, GUARDIAN_STYLE[guardian].height / 2, cz))
        } else if (trap) this.trapMeshes[trap].setMatrixAt(trapCounts[trap]++, matrix.makeTranslation(cx, TRAP_STYLE[trap].size[1] / 2, cz))
        else if (tile === 'B') this.barricades.setMatrixAt(barricades++, matrix.makeTranslation(cx, 0.4, cz))
        else if (tile === 'S') {
          this.startMarker.position.set(cx, 0.35, cz)
          this.startMarker.visible = true
        } else if (tile === 'T') {
          this.treasureMarker.position.set(cx, 0.25, cz)
          this.treasureMarker.visible = true
        }
      }
    }

    const meshes: [InstancedMesh, number][] = [
      [this.walls, walls], [this.floor, floor], [this.barricades, barricades], [this.extraWalls, extraWalls], [this.slotMarkers, markers],
    ]
    for (const kind of TRAP_KINDS) meshes.push([this.trapMeshes[kind], trapCounts[kind]])
    for (const kind of GUARDIAN_KINDS) meshes.push([this.guardianMeshes[kind], guardianCounts[kind]])
    for (const [mesh, count] of meshes) {
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  dispose(): void {
    for (const mesh of [this.walls, this.floor, this.barricades, this.extraWalls, this.slotMarkers, ...Object.values(this.trapMeshes), ...Object.values(this.guardianMeshes)]) mesh.dispose()
    for (const item of this.disposables) item.dispose()
  }
}
