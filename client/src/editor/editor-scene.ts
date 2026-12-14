import {
  AmbientLight, BoxGeometry, BufferGeometry, Color, CylinderGeometry, DirectionalLight, InstancedMesh, Matrix4, Mesh,
  MeshLambertMaterial, Scene,
} from 'three'
import type { Material, Object3D } from 'three'
import { GUARDIAN_BY_CHAR, GUARDIAN_KINDS, ROOM_H, ROOM_W, TRAP_BY_CHAR, TRAP_KINDS, gridOf, roomLayout, roomSlotAt, slotOrigin } from '@pylfaur/sim'
import type { GuardianKind, RoomSlot, TrapKind } from '@pylfaur/sim'
import { GAME_MOOD, bakeParts } from '../scene/game-models.ts'
import type { BakedPart, ModelSet } from '../scene/game-models.ts'
import { GUARDIAN_STYLE, guardianGeometry } from '../scene/guardian-style.ts'
import { COLORS } from '../scene/room-scene.ts'
import { TRAP_STYLE } from '../scene/trap-style.ts'
import { createTrapView, poseTrap } from '../scene/trap-views.ts'

// Pièges montrés déclenchés, pour qu'on les reconnaisse ; le brasier sans ses flammes, qui cacheraient ses voisins.
function editorTrap(models: ModelSet, kind: TrapKind): BakedPart[] {
  const view = createTrapView(models, kind)
  poseTrap(view, { look: kind === 'fire' ? 'inactive' : 'active', tick: 0, offset: { x: 0, z: 0 }, spent: false })
  return bakeParts(view.root)
}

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
  // Cases de salle où l'on peut ajouter (vert) ou déposer (bleu) une salle : un plan au sol et un « + » par case.
  readonly ghostFloor: InstancedMesh
  readonly ghostPlus: InstancedMesh
  readonly startMarker: Mesh
  readonly treasureMarker: Object3D
  private readonly disposables: { dispose(): void }[] = []
  private readonly modelled: boolean
  // Un modèle a plusieurs maillages : les suivants recopient les places du premier.
  private readonly followers: [InstancedMesh, InstancedMesh][] = []

  constructor(
    private readonly width: number,
    private readonly height: number,
    models: ModelSet | null = null,
  ) {
    const max = width * height
    this.modelled = models !== null
    this.scene.background = new Color(models ? GAME_MOOD.background : COLORS.background)
    this.scene.add(new AmbientLight(models ? GAME_MOOD.ambient.color : 0xffffff, models ? GAME_MOOD.ambient.intensity : 1.4))
    const sun = new DirectionalLight(models ? GAME_MOOD.sun.color : 0xffffff, models ? GAME_MOOD.sun.intensity : 2.2)
    sun.position.set(width * 0.3, 12, height * 1.2)
    this.scene.add(sun)

    const instanced = (geometry: BufferGeometry, color: number, shared?: Material): InstancedMesh => {
      const material = shared ?? new MeshLambertMaterial({ color })
      const mesh = new InstancedMesh(geometry, material, max)
      mesh.count = 0
      // Three.js calcule la boîte englobante d'un InstancedMesh une seule fois, au premier rendu : si l'ensemble est
      // vide à ce moment-là (aucun piège posé), il serait écarté de l'affichage pour toujours. La scène est minuscule.
      mesh.frustumCulled = false
      this.disposables.push(geometry, material)
      this.scene.add(mesh)
      return mesh
    }
    const fromModel = (parts: readonly BakedPart[]): InstancedMesh => {
      const meshes = parts.map((part) => instanced(part.geometry, 0xffffff, part.material))
      for (const follower of meshes.slice(1)) this.followers.push([meshes[0]!, follower])
      return meshes[0]!
    }
    this.walls = models ? fromModel(bakeParts(models.wall.root)) : instanced(new BoxGeometry(1, 1, 1), COLORS.wall)
    // Le sol reste en aplats : ses teintes disent la salle, la salle désignée et le départ.
    this.floor = instanced(new BoxGeometry(1, 0.1, 1), 0xffffff)
    // Les murs payants gardent leur teinte à part.
    this.extraWalls = instanced(new BoxGeometry(1, 0.8, 1), COLORS.extraWall)
    this.trapMeshes = Object.fromEntries(
      TRAP_KINDS.map((kind) => [kind, models ? fromModel(editorTrap(models, kind)) : instanced(new BoxGeometry(...TRAP_STYLE[kind].size), TRAP_STYLE[kind].color)]),
    ) as Record<TrapKind, InstancedMesh>
    this.guardianMeshes = Object.fromEntries(
      GUARDIAN_KINDS.map((kind) => [kind, instanced(guardianGeometry(kind), GUARDIAN_STYLE[kind].color)]),
    ) as Record<GuardianKind, InstancedMesh>
    this.barricades = models ? fromModel(bakeParts(models.barricade.root)) : instanced(new BoxGeometry(0.9, 0.8, 0.9), COLORS.barricade)
    this.ghostFloor = instanced(new BoxGeometry(ROOM_W - 0.4, 0.06, ROOM_H - 0.4), 0xffffff)
    this.ghostPlus = instanced(new BoxGeometry(1, 0.08, 1), 0xffffff)

    const treasureMaterial = new MeshLambertMaterial({ color: COLORS.treasure, emissive: COLORS.treasure, emissiveIntensity: 0.35 })
    const treasureGeometry = new BoxGeometry(0.6, 0.5, 0.6)
    this.treasureMarker = models ? models.chest.root.clone(true) : new Mesh(treasureGeometry, treasureMaterial)
    const heroMaterial = new MeshLambertMaterial({ color: COLORS.hero.sword })
    const heroGeometry = new CylinderGeometry(0.3, 0.3, 0.7, 20)
    this.startMarker = new Mesh(heroGeometry, heroMaterial)
    this.disposables.push(treasureMaterial, treasureGeometry, heroMaterial, heroGeometry)
    this.treasureMarker.visible = false
    this.startMarker.visible = false
    this.scene.add(this.treasureMarker, this.startMarker)
  }

  // Aligne la scène sur les lignes du plan (légende : # mur, . sol, S départ, T trésor, B barricade, un caractère par piège, un chiffre par gardien).
  // Avec les modèles des salles : murs payants distingués, teinte par salle, salle désignée en clair, cases de salle vides
  // non dessinées et, sur celles où l'on peut poser une salle, un repère « + » (ajout en vert, déplacement en bleu).
  sync(
    rows: readonly string[],
    rooms?: readonly RoomSlot[],
    focusSlot: number | null = null,
    targets: { add?: readonly number[]; move?: readonly number[] } = {},
  ): void {
    const layout = rooms ? roomLayout(rooms) : null
    let extraWalls = 0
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
        // L'intérieur d'une case de salle vide n'est ni mur ni sol : rien à dessiner.
        if (rooms) {
          const slot = roomSlotAt(x, y, rooms.length)
          if (slot >= 0 && rooms[slot] === null) continue
        }
        if (tile === '#') {
          // Un mur sur un sol ou une porte du modèle est un mur ajouté (payant).
          if (info && (info.kind === 'floor' || info.kind === 'door')) this.extraWalls.setMatrixAt(extraWalls++, matrix.makeTranslation(cx, 0.4, cz))
          else this.walls.setMatrixAt(walls++, matrix.makeTranslation(cx, this.modelled ? 0 : 0.5, cz))
          continue
        }
        this.floor.setMatrixAt(floor, matrix.makeTranslation(cx, -0.05, cz))
        const tint = info && info.slot >= 0 ? (info.slot === focusSlot ? COLORS.slotFocus : COLORS.slotTint[((info.slot % 4) + Math.floor(info.slot / 4)) % 4]!) : null
        this.floor.setColorAt(floor++, color.setHex(tile === 'S' ? COLORS.start : tint ?? ((x + y) % 2 === 0 ? COLORS.floorA : COLORS.floorB)))
        if (tint !== null && tile !== 'S' && (x + y) % 2 === 1) color.multiplyScalar(0.92)
        const trap = TRAP_BY_CHAR[tile]
        const guardian = GUARDIAN_BY_CHAR[tile]
        if (guardian) {
          this.guardianMeshes[guardian].setMatrixAt(guardianCounts[guardian]++, matrix.makeTranslation(cx, GUARDIAN_STYLE[guardian].height / 2, cz))
        } else if (trap) this.trapMeshes[trap].setMatrixAt(trapCounts[trap]++, matrix.makeTranslation(cx, this.modelled ? 0 : TRAP_STYLE[trap].size[1] / 2, cz))
        else if (tile === 'B') this.barricades.setMatrixAt(barricades++, matrix.makeTranslation(cx, this.modelled ? 0 : 0.4, cz))
        else if (tile === 'S') {
          this.startMarker.position.set(cx, 0.35, cz)
          this.startMarker.visible = true
        } else if (tile === 'T') {
          this.treasureMarker.position.set(cx, this.modelled ? 0 : 0.25, cz)
          this.treasureMarker.visible = true
        }
      }
    }

    const ghosts: [number, number][] = [...(targets.add ?? []).map((slot): [number, number] => [slot, COLORS.ghostAdd]), ...(targets.move ?? []).map((slot): [number, number] => [slot, COLORS.ghostMove])]
    const cols = rooms ? (gridOf(rooms.length)?.cols ?? 1) : 1
    let plus = 0
    ghosts.forEach(([slot, hex], i) => {
      const origin = slotOrigin(slot, cols)
      const cx = origin.x + ROOM_W / 2
      const cz = origin.y + ROOM_H / 2
      this.ghostFloor.setMatrixAt(i, matrix.makeTranslation(cx, 0.03, cz))
      this.ghostFloor.setColorAt(i, color.setHex(hex))
      for (const [sx, sz] of [[3, 0.5], [0.5, 3]] as const) {
        this.ghostPlus.setMatrixAt(plus, matrix.makeScale(sx, 1, sz).setPosition(cx, 0.07, cz))
        this.ghostPlus.setColorAt(plus++, color.setHex(0xffffff))
      }
    })

    const meshes: [InstancedMesh, number][] = [[this.ghostFloor, ghosts.length], [this.ghostPlus, plus],
      [this.walls, walls], [this.floor, floor], [this.barricades, barricades], [this.extraWalls, extraWalls],
    ]
    for (const kind of TRAP_KINDS) meshes.push([this.trapMeshes[kind], trapCounts[kind]])
    for (const kind of GUARDIAN_KINDS) meshes.push([this.guardianMeshes[kind], guardianCounts[kind]])
    for (const [mesh, count] of meshes) {
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    for (const [leader, follower] of this.followers) {
      follower.count = leader.count
      follower.instanceMatrix.copyArray(leader.instanceMatrix.array)
      follower.instanceMatrix.needsUpdate = true
    }
  }

  dispose(): void {
    for (const mesh of [this.walls, this.floor, this.barricades, this.extraWalls, this.ghostFloor, this.ghostPlus, ...Object.values(this.trapMeshes), ...Object.values(this.guardianMeshes), ...this.followers.map(([, follower]) => follower)]) mesh.dispose()
    for (const item of this.disposables) item.dispose()
  }
}
