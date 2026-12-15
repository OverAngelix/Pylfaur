import {
  AmbientLight, AnimationMixer, Box3, BoxGeometry, BufferAttribute, BufferGeometry, Color, DirectionalLight, EdgesGeometry, Group, InstancedMesh, LineBasicMaterial,
  LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Scene,
} from 'three'
import type { Material, Object3D, Texture } from 'three'
import { DEFAULT_HERO, GUARDIAN_BY_CHAR, GUARDIAN_KINDS, ROOM_H, ROOM_W, TRAPS, TRAP_BY_CHAR, TRAP_KINDS, gridOf, roomLayout, roomSlotAt, slotOrigin } from '@pylfaur/sim'
import type { GuardianKind, HeroId, RoomSlot, TrapKind } from '@pylfaur/sim'
import { GAME_MOOD, bakeParts, guardianModelId } from '../scene/game-models.ts'
import type { BakedPart, ModelSet } from '../scene/game-models.ts'
import { GuardianFigure } from '../scene/guardian-view.ts'
import { heroModel, instantiateHero, loadHero } from '../scene/hero-models.ts'
import { HERO_SCALE } from '../scene/hero-view.ts'
import { COLORS } from '../scene/room-scene.ts'
import { TOKEN_BACK, TOKEN_BACK_TONE, TOKEN_TONE, hatchTexture, iconTexture, tokenGeometries, tokenTexture } from '../scene/tokens.ts'
import type { TokenShape } from '../scene/tokens.ts'
import { TRAP_STYLE } from '../scene/trap-style.ts'
import { createTrapView, poseTrap } from '../scene/trap-views.ts'
import { TOOL_ICON } from './tool-icons.ts'
import type { IconName } from '../ui/icons.ts'
import type { ViewMode } from './view.ts'

// En vue 3D, les murs sont baissés à mi-hauteur : ils ne cachent plus les cases derrière eux.
export const TILT_WALL_SCALE = 0.45
// Gardiens et héros posés, grossis en 3D pour qu'on les repère d'un coup d'œil dans le château.
export const PLACED_SCALE = 1.25
const WALL_DIM = 0.32
const MAX_SLOTS = 32

// Éclaircit une couleur d'une part de ce qui lui manque pour être blanche, calculé sur les teintes affichées (sRGB).
function lighter(color: Color, share: number): number {
  const mix = (channel: number) => Math.round((channel + (1 - channel) * share) * 255)
  const { r, g, b } = color.clone().convertLinearToSRGB()
  return (mix(r) << 16) | (mix(g) << 8) | mix(b)
}

// Pièges montrés déclenchés (vue 3D), pour qu'on les reconnaisse ; le brasier sans ses flammes, qui cacheraient ses voisins.
function editorTrap(models: ModelSet, kind: TrapKind): BakedPart[] {
  const view = createTrapView(models, kind)
  poseTrap(view, { look: kind === 'fire' ? 'inactive' : 'active', tick: 0, offset: { x: 0, z: 0 }, spent: false })
  return bakeParts(view.root)
}

type SyncArgs = Parameters<EditorScene['sync']>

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
  // Vue de dessus : le jeton ambre octogonal qui remplace la barricade (son modèle ne sert qu'en 3D).
  readonly barricadeTokens: InstancedMesh
  // Murs ajoutés par le joueur (payants) : les mêmes que ceux des salles, marqués de hachures.
  readonly extraWalls: InstancedMesh
  // Hachures ambre posées sur le dessus de chaque mur ajouté.
  readonly extraWallHatch: InstancedMesh
  // Cases de salle où l'on peut ajouter (vert) ou déposer (bleu) une salle : un plan au sol et un « + » par case.
  readonly ghostFloor: InstancedMesh
  readonly ghostPlus: InstancedMesh
  // Course des lames (une case de part et d'autre, sauf contre un mur) : un rail au sol sous leur jeton.
  readonly rails: { h: InstancedMesh; v: InstancedMesh }
  // Les cases que brûle un brasier, au-delà de la sienne, murs compris (un voile rouge et le contour de l'ensemble), en vue de dessus comme en 3D.
  readonly fireZone: { fill: InstancedMesh; edge: InstancedMesh }
  // Vue 3D : une plaque colorée et son liseré sous chaque piège (rouge), gardien (violet), héros (sa couleur) et sous le trésor (or).
  readonly standMarks: { fill: InstancedMesh; edge: InstancedMesh }
  // Emplacements de salle encore vides : une plaque un peu plus claire que le fond et son cadre, pour qu'on voie où bâtir.
  readonly emptySlots: { fill: InstancedMesh; frame: InstancedMesh }
  // Quadrillage discret sur le sol des salles posées, pour compter les cases.
  readonly grid: LineSegments
  private readonly wallHeight: number
  // Jeton du héros sur la case de départ.
  readonly startMarker: Group
  readonly treasureMarker: Group
  private readonly treasureModel: Object3D
  private readonly treasureToken: Group
  // Vue 3D : pièges en modèles (sinon null, et les jetons restent), case visée sous le curseur.
  readonly trapModels: Record<TrapKind, InstancedMesh> | null
  readonly hover: LineSegments
  private mode: ViewMode = 'top'
  // Fond et image des jetons : cachés en 3D quand les modèles sont là (le liseré reste, en anneau au sol).
  private readonly faces: InstancedMesh[] = []
  private readonly figures = new Map<GuardianKind, GuardianFigure[]>()
  private placed: { kind: GuardianKind; x: number; z: number }[] = []
  private hero: { root: Object3D; mixer: AnimationMixer } | null = null
  private lastSync: SyncArgs | null = null
  private readonly disposables: { dispose(): void }[] = []
  private readonly modelled: boolean
  // Un modèle a plusieurs maillages : les suivants recopient les places du premier.
  private readonly followers: [InstancedMesh, InstancedMesh][] = []

  constructor(
    private readonly width: number,
    private readonly height: number,
    private readonly models: ModelSet | null = null,
    private readonly heroId: HeroId = DEFAULT_HERO,
  ) {
    const hero = heroId
    const max = width * height
    this.modelled = models !== null
    this.wallHeight = models ? new Box3().setFromObject(models.wall.root).max.y : 1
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
    // Les murs du jeu, un ton plus sombre : ils ne doivent pas écraser ce qu'on pose entre eux.
    const dimmed = (part: BakedPart): BakedPart => {
      const material = part.material.clone()
      if ('color' in material) (material.color as Color).multiplyScalar(WALL_DIM)
      this.disposables.push(material)
      return { geometry: part.geometry, material }
    }
    this.walls = models ? fromModel(bakeParts(models.wall.root).map(dimmed)) : instanced(new BoxGeometry(1, 1, 1), COLORS.wall)
    // Le sol reste en aplats : ses teintes disent la salle, la salle désignée et le départ.
    this.floor = instanced(new BoxGeometry(1, 0.1, 1), 0xffffff)
    // Les murs payants gardent leur teinte à part.
    this.extraWalls = models ? fromModel(bakeParts(models.wall.root).map(dimmed)) : instanced(new BoxGeometry(1, 1, 1), COLORS.wall)
    // Pièges et gardiens en jetons : vus de dessus, des modèles se liraient mal. Un fond, l'icône du panneau, un liseré, à la couleur
    // de leur famille. En 3D, tout le jeton se cache : le modèle suffit.
    const token = (icon: IconName, tone: string, shape: TokenShape, backing: number): InstancedMesh => {
      const texture = iconTexture(icon, tone)
      const ring = new Color(tone).getHex()
      const shapes = tokenGeometries(shape)
      const back = instanced(shapes.back, backing, new MeshBasicMaterial({ color: backing }))
      const image = instanced(shapes.image, 0xffffff, new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }))
      const border = instanced(shapes.border, ring, new MeshBasicMaterial({ color: ring }))
      this.followers.push([back, image], [back, border])
      this.faces.push(back, image, border)
      return back
    }
    this.trapMeshes = Object.fromEntries(
      TRAP_KINDS.map((kind) => [kind, token(TOOL_ICON[kind], TOKEN_TONE.trap, 'disc', TOKEN_BACK_TONE.trap)]),
    ) as Record<TrapKind, InstancedMesh>
    this.guardianMeshes = Object.fromEntries(
      GUARDIAN_KINDS.map((kind) => [kind, token(TOOL_ICON[kind], TOKEN_TONE.guardian, 'hex', TOKEN_BACK_TONE.guardian)]),
    ) as Record<GuardianKind, InstancedMesh>
    this.trapModels = models
      ? (Object.fromEntries(TRAP_KINDS.map((kind) => [kind, fromModel(editorTrap(models, kind))])) as Record<TrapKind, InstancedMesh>)
      : null
    this.barricadeTokens = token('barricade', TOKEN_TONE.build, 'oct', TOKEN_BACK_TONE.build)
    const rail = TRAP_STYLE['blade-h'].color
    this.rails = {
      h: instanced(new BoxGeometry(1, 0.02, 0.08).translate(0, 0.03, 0), rail, new MeshBasicMaterial({ color: rail })),
      v: instanced(new BoxGeometry(0.08, 0.02, 1).translate(0, 0.03, 0), rail, new MeshBasicMaterial({ color: rail })),
    }
    const zone = (geometry: BufferGeometry, material: MeshBasicMaterial, capacity: number): InstancedMesh => {
      const mesh = new InstancedMesh(geometry, material, capacity)
      mesh.count = 0
      mesh.frustumCulled = false
      this.disposables.push(geometry, material)
      this.scene.add(mesh)
      return mesh
    }
    const red = new Color(TOKEN_TONE.trap).getHex()
    this.fireZone = {
      fill: zone(new BoxGeometry(1, 0.004, 1).translate(0, 0.012, 0), new MeshBasicMaterial({ color: red, transparent: true, opacity: 0.3, depthWrite: false }), max),
      edge: zone(new BoxGeometry(1.08, 0.008, 0.08).translate(0, 0.022, 0), new MeshBasicMaterial({ color: red }), max * 4),
    }
    this.standMarks = {
      fill: zone(new BoxGeometry(1, 0.004, 1).translate(0, 0.016, 0), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }), max),
      edge: zone(new BoxGeometry(1.08, 0.008, 0.08).translate(0, 0.026, 0), new MeshBasicMaterial({ color: 0xffffff }), max * 4),
    }
    const background = new Color(models ? GAME_MOOD.background : COLORS.background)
    const plate = lighter(background, 0.07)
    const frame = lighter(background, 0.3)
    this.emptySlots = {
      fill: zone(new BoxGeometry(1, 0.02, 1).translate(0, -0.06, 0), new MeshBasicMaterial({ color: plate }), MAX_SLOTS),
      frame: zone(new BoxGeometry(1, 0.01, 1).translate(0, -0.04, 0), new MeshBasicMaterial({ color: frame }), MAX_SLOTS * 4),
    }
    const gridGeometry = new BufferGeometry()
    gridGeometry.setAttribute('position', new BufferAttribute(new Float32Array(max * 4 * 2 * 3), 3))
    gridGeometry.setDrawRange(0, 0)
    const gridMaterial = new LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 })
    this.grid = new LineSegments(gridGeometry, gridMaterial)
    this.grid.frustumCulled = false
    this.scene.add(this.grid)
    this.disposables.push(gridGeometry, gridMaterial)
    const hatch = new MeshBasicMaterial({ map: hatchTexture(TOKEN_TONE.build), transparent: true, opacity: 0.8, depthWrite: false })
    this.extraWallHatch = zone(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.01, 0), hatch, max)
    this.barricades = models ? fromModel(bakeParts(models.barricade.root)) : instanced(new BoxGeometry(0.9, 0.8, 0.9), COLORS.barricade)
    this.ghostFloor = instanced(new BoxGeometry(ROOM_W - 0.4, 0.06, ROOM_H - 0.4), 0xffffff)
    this.ghostPlus = instanced(new BoxGeometry(1, 0.08, 1), 0xffffff)

    const treasureMaterial = new MeshLambertMaterial({ color: COLORS.treasure, emissive: COLORS.treasure, emissiveIntensity: 0.35 })
    const treasureGeometry = new BoxGeometry(0.6, 0.5, 0.6)
    // Le coffre (modèle en 3D, boîte sans modèles) et, vu de dessus, son jeton doré carré.
    this.treasureModel = models ? models.chest.root.clone(true) : new Mesh(treasureGeometry, treasureMaterial)
    if (!models) this.treasureModel.position.y = 0.25
    const gold = new Color(TOKEN_TONE.treasure).getHex()
    const squares = tokenGeometries('square')
    const treasureMaterials = [
      new MeshBasicMaterial({ color: TOKEN_BACK_TONE.treasure }),
      new MeshBasicMaterial({ map: iconTexture('chest', TOKEN_TONE.treasure), transparent: true, depthWrite: false }),
      new MeshBasicMaterial({ color: gold }),
    ]
    this.treasureToken = new Group()
    this.treasureToken.add(new Mesh(squares.back, treasureMaterials[0]), new Mesh(squares.image, treasureMaterials[1]), new Mesh(squares.border, treasureMaterials[2]))
    this.treasureMarker = new Group()
    this.treasureMarker.add(this.treasureModel, this.treasureToken)
    this.disposables.push(...treasureMaterials, squares.back, squares.image, squares.border)
    const shapes = tokenGeometries()
    const heroMaterials = [
      new MeshBasicMaterial({ color: TOKEN_BACK }),
      new MeshBasicMaterial({ map: tokenTexture(`hero-${hero}`), transparent: true, depthWrite: false }),
      new MeshBasicMaterial({ color: COLORS.hero[hero] }),
    ]
    this.startMarker = new Group()
    this.startMarker.add(new Mesh(shapes.back, heroMaterials[0]), new Mesh(shapes.image, heroMaterials[1]), new Mesh(shapes.border, heroMaterials[2]))
    this.disposables.push(treasureMaterial, treasureGeometry, ...heroMaterials, shapes.back, shapes.image, shapes.border)
    this.treasureMarker.visible = false
    this.startMarker.visible = false
    this.scene.add(this.treasureMarker, this.startMarker)

    const hoverGeometry = new EdgesGeometry(new BoxGeometry(0.96, 0.02, 0.96))
    const hoverMaterial = new LineBasicMaterial({ color: 0xffffff })
    this.hover = new LineSegments(hoverGeometry, hoverMaterial)
    this.hover.visible = false
    this.scene.add(this.hover)
    this.disposables.push(hoverGeometry, hoverMaterial)
    this.applyMode()
  }

  get viewMode(): ViewMode {
    return this.mode
  }

  // Vue de dessus (jetons) ou 3D (modèles, murs baissés) : la scène se redessine avec le dernier plan reçu.
  setMode(mode: ViewMode): void {
    this.mode = mode
    if (this.lastSync) this.sync(...this.lastSync)
    this.applyMode()
  }

  // Case visée sous le curseur, ou null.
  setHover(cell: { x: number; y: number } | null): void {
    this.hover.visible = cell !== null
    if (cell) this.hover.position.set(cell.x + 0.5, 0.03, cell.y + 0.5)
  }

  // Vue 3D : les gardiens et le héros respirent dans leur attente.
  animate(seconds: number): void {
    if (this.mode !== 'tilt' || !this.models) return
    const used = new Map<GuardianKind, number>()
    for (const { kind, x, z } of this.placed) {
      const index = used.get(kind) ?? 0
      used.set(kind, index + 1)
      this.figure(kind, index).idleAt(x, z, seconds)
    }
    for (const [kind, list] of this.figures) list.forEach((figure, i) => (figure.anchor.visible = i < (used.get(kind) ?? 0)))
    this.hero?.mixer.update(seconds)
  }

  private figure(kind: GuardianKind, index: number): GuardianFigure {
    const list = this.figures.get(kind) ?? []
    this.figures.set(kind, list)
    while (list.length <= index) {
      const figure = new GuardianFigure(kind, this.models![guardianModelId(kind)])
      figure.anchor.scale.setScalar(PLACED_SCALE)
      this.scene.add(figure.anchor)
      list.push(figure)
    }
    return list[index]!
  }

  private applyMode(): void {
    const tilt = this.mode === 'tilt' && this.models !== null
    for (const face of this.faces) face.visible = !tilt
    this.standMarks.fill.visible = tilt
    this.standMarks.edge.visible = tilt
    this.treasureModel.visible = tilt
    this.treasureToken.visible = !tilt
    this.startMarker.children[0]!.visible = !tilt
    this.startMarker.children[1]!.visible = !tilt
    const modelMeshes = [...Object.values(this.trapModels ?? {}), this.barricades]
    for (const mesh of modelMeshes) mesh.visible = tilt
    for (const [leader, follower] of this.followers) if (modelMeshes.includes(leader)) follower.visible = tilt
    for (const list of this.figures.values()) for (const figure of list) figure.anchor.visible = tilt && figure.anchor.visible
    if (tilt) this.showHero()
    if (this.hero) this.hero.root.visible = tilt
    this.animate(0)
  }

  // Le héros sur le départ, en 3D : son modèle se charge s'il manque, le jeton le remplace en attendant.
  private showHero(): void {
    if (this.hero) return
    const model = heroModel(this.heroId)
    if (!model) {
      void loadHero(this.heroId).then((loaded) => {
        if (loaded && this.mode === 'tilt' && !this.hero) this.showHero()
      })
      return
    }
    const copy = instantiateHero(model)
    copy.root.scale.setScalar(HERO_SCALE * PLACED_SCALE)
    const mixer = new AnimationMixer(copy.root)
    const idle = copy.clips.find((clip) => clip.name === 'idle')
    if (idle) mixer.clipAction(idle).play()
    this.hero = { root: copy.root, mixer }
    this.startMarker.add(copy.root)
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
    this.lastSync = [rows, rooms, focusSlot, targets]
    const tilt = this.mode === 'tilt'
    const wallScale = tilt ? TILT_WALL_SCALE : 1
    const placed: { kind: GuardianKind; x: number; z: number }[] = []
    const layout = rooms ? roomLayout(rooms) : null
    let extraWalls = 0
    const matrix = new Matrix4()
    const color = new Color()
    let walls = 0
    let floor = 0
    const trapCounts = Object.fromEntries(TRAP_KINDS.map((k) => [k, 0])) as Record<TrapKind, number>
    const railCounts = { h: 0, v: 0 }
    const wallAt = (x: number, y: number) => x < 0 || y < 0 || x >= this.width || y >= this.height || rows[y]?.[x] === '#'
    const guardianCounts = Object.fromEntries(GUARDIAN_KINDS.map((k) => [k, 0])) as Record<GuardianKind, number>
    let barricades = 0
    const stands: { x: number; y: number; hex: number }[] = []
    const burning = new Set<number>()
    // Une case du plan, hors du vide d'une salle non posée.
    const drawn = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false
      const slot = rooms ? roomSlotAt(x, y, rooms.length) : -1
      return slot < 0 || rooms![slot] !== null
    }
    const floorAt = (x: number, y: number) => drawn(x, y) && rows[y]?.[x] !== '#'
    // Hauteur du dessus d'une case : un mur porte le voile du brasier à son sommet.
    const topAt = (x: number, y: number) => {
      if (rows[y]?.[x] !== '#') return 0
      return this.wallHeight * wallScale
    }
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
          if (info && (info.kind === 'floor' || info.kind === 'door')) {
            this.extraWallHatch.setMatrixAt(extraWalls, matrix.makeTranslation(cx, this.wallHeight * wallScale, cz))
            this.extraWalls.setMatrixAt(extraWalls++, matrix.makeScale(1, wallScale, 1).setPosition(cx, this.modelled ? 0 : 0.5 * wallScale, cz))
          } else this.walls.setMatrixAt(walls++, matrix.makeScale(1, wallScale, 1).setPosition(cx, this.modelled ? 0 : 0.5 * wallScale, cz))
          continue
        }
        this.floor.setMatrixAt(floor, matrix.makeTranslation(cx, -0.05, cz))
        const tint = info && info.slot >= 0 ? (info.slot === focusSlot ? COLORS.slotFocus : COLORS.slotTint[((info.slot % 4) + Math.floor(info.slot / 4)) % 4]!) : null
        this.floor.setColorAt(floor++, color.setHex(tile === 'S' ? COLORS.start : tint ?? ((x + y) % 2 === 0 ? COLORS.floorA : COLORS.floorB)))
        if (tint !== null && tile !== 'S' && (x + y) % 2 === 1) color.multiplyScalar(0.92)
        const trap = TRAP_BY_CHAR[tile]
        const guardian = GUARDIAN_BY_CHAR[tile]
        if (guardian) {
          this.guardianMeshes[guardian].setMatrixAt(guardianCounts[guardian]++, matrix.makeTranslation(cx, 0, cz))
          placed.push({ kind: guardian, x: cx, z: cz })
          stands.push({ x, y, hex: new Color(TOKEN_TONE.guardian).getHex() })
        } else if (trap) {
          stands.push({ x, y, hex: new Color(TOKEN_TONE.trap).getHex() })
          if (trap === 'fire') {
            const { area } = TRAPS.fire
            for (let dy = -area; dy <= area; dy++) {
              // Comme la simulation, les murs n'arrêtent pas les flammes.
              for (let dx = -area; dx <= area; dx++) if (drawn(x + dx, y + dy)) burning.add((y + dy) * this.width + x + dx)
            }
          }
          this.trapModels?.[trap].setMatrixAt(trapCounts[trap], matrix.makeTranslation(cx, 0, cz))
          this.trapMeshes[trap].setMatrixAt(trapCounts[trap]++, matrix.makeTranslation(cx, 0, cz))
          if (trap === 'blade-h' || trap === 'blade-v') {
            // Même règle que la simulation (bladeCenter) : une case de chaque côté, sauf si un mur l'arrête.
            const axis = trap === 'blade-h' ? 'h' : 'v'
            const [dx, dy] = axis === 'h' ? [1, 0] : [0, 1]
            const before = wallAt(x - dx, y - dy) ? 0 : 1
            const after = wallAt(x + dx, y + dy) ? 0 : 1
            const length = before + after + 0.3
            const shift = (after - before) / 2
            const placed = axis === 'h' ? matrix.makeScale(length, 1, 1).setPosition(cx + shift, 0, cz) : matrix.makeScale(1, 1, length).setPosition(cx, 0, cz + shift)
            this.rails[axis].setMatrixAt(railCounts[axis]++, placed)
          }
        }
        else if (tile === 'B') {
          this.barricadeTokens.setMatrixAt(barricades, matrix.makeTranslation(cx, 0, cz))
          this.barricades.setMatrixAt(barricades++, matrix.makeTranslation(cx, this.modelled ? 0 : 0.4, cz))
          stands.push({ x, y, hex: new Color(TOKEN_TONE.build).getHex() })
        }
        else if (tile === 'S') {
          this.startMarker.position.set(cx, 0, cz)
          this.startMarker.visible = true
          stands.push({ x, y, hex: COLORS.hero[this.heroId] })
        } else if (tile === 'T') {
          this.treasureMarker.position.set(cx, 0, cz)
          this.treasureMarker.visible = true
          stands.push({ x, y, hex: new Color(TOKEN_TONE.treasure).getHex() })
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

    // Une case brûlée par deux brasiers n'est teintée qu'une fois ; le contour ne suit que le bord de l'ensemble.
    let burnt = 0
    let edges = 0
    for (const cell of burning) {
      const x = cell % this.width
      const y = Math.floor(cell / this.width)
      const top = topAt(x, y)
      this.fireZone.fill.setMatrixAt(burnt++, matrix.makeTranslation(x + 0.5, top, y + 0.5))
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const [nx, ny] = [x + dx, y + dy]
        if (nx >= 0 && nx < this.width && burning.has(ny * this.width + nx)) continue
        matrix.makeRotationY(dx === 0 ? 0 : Math.PI / 2).setPosition(x + 0.5 + dx * 0.5, top, y + 0.5 + dy * 0.5)
        this.fireZone.edge.setMatrixAt(edges++, matrix)
      }
    }

    let empties = 0
    let frames = 0
    rooms?.forEach((room, slot) => {
      if (room !== null) return
      const origin = slotOrigin(slot, cols)
      const cx = origin.x + ROOM_W / 2
      const cz = origin.y + ROOM_H / 2
      this.emptySlots.fill.setMatrixAt(empties++, matrix.makeScale(ROOM_W - 0.16, 1, ROOM_H - 0.16).setPosition(cx, 0, cz))
      for (const [sx, sz, px, pz] of [
        [ROOM_W, 0.08, cx, cz - ROOM_H / 2 + 0.04], [ROOM_W, 0.08, cx, cz + ROOM_H / 2 - 0.04],
        [0.08, ROOM_H, cx - ROOM_W / 2 + 0.04, cz], [0.08, ROOM_H, cx + ROOM_W / 2 - 0.04, cz],
      ] as const) this.emptySlots.frame.setMatrixAt(frames++, matrix.makeScale(sx, 1, sz).setPosition(px, 0, pz))
    })

    const positions = this.grid.geometry.getAttribute('position') as BufferAttribute
    let vertices = 0
    const segment = (x1: number, z1: number, x2: number, z2: number) => {
      positions.setXYZ(vertices++, x1, 0.005, z1)
      positions.setXYZ(vertices++, x2, 0.005, z2)
    }
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (!floorAt(x, y)) continue
        segment(x, y, x + 1, y)
        segment(x, y, x, y + 1)
        if (!floorAt(x + 1, y)) segment(x + 1, y, x + 1, y + 1)
        if (!floorAt(x, y + 1)) segment(x, y + 1, x + 1, y + 1)
      }
    }
    positions.needsUpdate = true
    this.grid.geometry.setDrawRange(0, vertices)

    let stood = 0
    let rims = 0
    for (const { x, y, hex } of stands) {
      this.standMarks.fill.setMatrixAt(stood, matrix.makeTranslation(x + 0.5, 0, y + 0.5))
      this.standMarks.fill.setColorAt(stood++, color.setHex(hex))
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        matrix.makeRotationY(dx === 0 ? 0 : Math.PI / 2).setPosition(x + 0.5 + dx * 0.5, 0, y + 0.5 + dy * 0.5)
        this.standMarks.edge.setMatrixAt(rims, matrix)
        this.standMarks.edge.setColorAt(rims++, color.setHex(hex))
      }
    }

    const meshes: [InstancedMesh, number][] = [[this.ghostFloor, ghosts.length], [this.ghostPlus, plus],
      [this.walls, walls], [this.floor, floor], [this.barricades, barricades], [this.barricadeTokens, barricades], [this.extraWalls, extraWalls], [this.extraWallHatch, extraWalls],
      [this.rails.h, railCounts.h], [this.rails.v, railCounts.v], [this.fireZone.fill, burnt], [this.fireZone.edge, edges], [this.standMarks.fill, stood], [this.standMarks.edge, rims], [this.emptySlots.fill, empties], [this.emptySlots.frame, frames],
    ]
    for (const kind of TRAP_KINDS) meshes.push([this.trapMeshes[kind], trapCounts[kind]])
    if (this.trapModels) for (const kind of TRAP_KINDS) meshes.push([this.trapModels[kind], trapCounts[kind]])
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
    this.placed = placed
    this.animate(0)
  }

  dispose(): void {
    for (const list of this.figures.values()) for (const figure of list) figure.dispose()
    this.hero?.mixer.stopAllAction()
    for (const mesh of [this.walls, this.floor, this.barricades, this.barricadeTokens, this.extraWalls, this.extraWallHatch, this.ghostFloor, this.ghostPlus, this.rails.h, this.rails.v, this.fireZone.fill, this.fireZone.edge, this.standMarks.fill, this.standMarks.edge, this.emptySlots.fill, this.emptySlots.frame, ...Object.values(this.trapMeshes), ...Object.values(this.trapModels ?? {}), ...Object.values(this.guardianMeshes), ...this.followers.map(([, follower]) => follower)]) mesh.dispose()
    for (const item of this.disposables) item.dispose()
  }
}
