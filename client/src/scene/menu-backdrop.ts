import {
  DataTexture, BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute, Group,
  HemisphereLight, IcosahedronGeometry, InstancedMesh, MathUtils, Matrix4, Mesh, MeshLambertMaterial, Object3D, PerspectiveCamera,
  PlaneGeometry, Points, PointsMaterial, Scene, WebGLRenderer,
} from 'three'

// Décor du menu : une île flottante avec son château en blocs, des nuages, des oiseaux et du pollen. Formes primitives et
// couleurs unies, comme le reste du client : un identifiant d'asset → un modèle pourra remplacer chaque `build…` plus tard.
// Purement décoratif : aucune dépendance à la simulation, un petit générateur à graine garde la disposition stable.

export const BACKDROP_COLORS = {
  grass: 0x84cc5c,
  grassDark: 0x62b24b,
  dirt: 0x9a6f45,
  rock: 0xa89580,
  stone: 0xf0e7d0,
  stoneShade: 0xd8ccb0,
  roofRed: 0xd9534f,
  roofBlue: 0x4a86d9,
  gold: 0xffc83d,
  wood: 0x8b5a2b,
  dark: 0x3d3350,
  cloud: 0xffffff,
  leaf: 0x4caf50,
  leafLight: 0x7ccf5a,
  trunk: 0x7a5230,
  path: 0xe6d3a3,
  window: 0x4b6fa8,
  bird: 0x3b3b4f,
  pollen: 0xfff0a8,
} as const

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const materials = new Map<number, MeshLambertMaterial>()
function lambert(color: number, flat = true): MeshLambertMaterial {
  const key = color * 2 + (flat ? 1 : 0)
  let material = materials.get(key)
  if (!material) {
    material = new MeshLambertMaterial({ color, flatShading: flat })
    materials.set(key, material)
  }
  return material
}

// Nuages : assez d'émission pour rester blancs à l'ombre.
const cloudMaterial = new MeshLambertMaterial({ color: BACKDROP_COLORS.cloud, emissive: 0xb8cdea, flatShading: true })

function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(new BoxGeometry(w, h, d), lambert(color))
  mesh.position.set(x, y + h / 2, z)
  return mesh
}

function tower(radius: number, height: number, roofColor: number, x: number, z: number): Group {
  const group = new Group()
  const body = new Mesh(new CylinderGeometry(radius, radius * 1.08, height, 10), lambert(BACKDROP_COLORS.stone))
  body.position.y = height / 2
  const ring = new Mesh(new CylinderGeometry(radius * 1.18, radius * 1.18, 0.3, 10), lambert(BACKDROP_COLORS.stoneShade))
  ring.position.y = height
  const roof = new Mesh(new ConeGeometry(radius * 1.35, radius * 2.4, 10), lambert(roofColor))
  roof.position.y = height + 0.15 + radius * 1.2
  const window = box(radius * 0.45, radius * 0.8, 0.1, BACKDROP_COLORS.window, 0, height * 0.55, radius * 0.98)
  group.add(body, ring, roof, window)
  group.position.set(x, 0, z)
  return group
}

function flag(color: number, x: number, y: number, z: number): { group: Group; cloth: Mesh } {
  const group = new Group()
  const pole = box(0.12, 2.2, 0.12, BACKDROP_COLORS.wood, 0, 0, 0)
  const cloth = new Mesh(new PlaneGeometry(1.3, 0.8, 4, 1), new MeshLambertMaterial({ color, side: DoubleSide, flatShading: true }))
  cloth.position.set(0.7, 1.7, 0)
  group.add(pole, cloth)
  group.position.set(x, y, z)
  return { group, cloth }
}

function buildCastle(): { group: Group; cloths: Mesh[] } {
  const group = new Group()
  const cloths: Mesh[] = []
  const half = 5
  const wallH = 3
  // Remparts : quatre pans, ouverture pour la porte au sud (z+).
  group.add(box(2 * half, wallH, 0.9, BACKDROP_COLORS.stone, 0, 0, -half))
  group.add(box(0.9, wallH, 2 * half, BACKDROP_COLORS.stone, -half, 0, 0))
  group.add(box(0.9, wallH, 2 * half, BACKDROP_COLORS.stone, half, 0, 0))
  group.add(box(half - 1.4, wallH, 0.9, BACKDROP_COLORS.stone, -(half + 1.4) / 2, 0, half))
  group.add(box(half - 1.4, wallH, 0.9, BACKDROP_COLORS.stone, (half + 1.4) / 2, 0, half))
  group.add(box(2.8, 0.9, 0.9, BACKDROP_COLORS.stoneShade, 0, wallH - 0.9, half))
  const gate = box(2.2, 2, 0.5, BACKDROP_COLORS.wood, 0, 0, half - 0.1)
  gate.scale.set(1, 1, 0.5)
  group.add(gate)
  for (const [x, z, roof] of [[-half, -half, BACKDROP_COLORS.roofRed], [half, -half, BACKDROP_COLORS.roofBlue], [-half, half, BACKDROP_COLORS.roofBlue], [half, half, BACKDROP_COLORS.roofRed]] as const) {
    group.add(tower(1.25, 5.2, roof, x, z))
  }
  // Créneaux : un seul maillage instancié pour tous.
  const merlonsAt: [number, number][] = []
  for (let i = -4; i <= 4; i += 2) {
    merlonsAt.push([i, -half], [-half, i], [half, i])
    if (Math.abs(i) > 1.5) merlonsAt.push([i, half])
  }
  const merlons = new InstancedMesh(new BoxGeometry(0.8, 0.55, 1.0), lambert(BACKDROP_COLORS.stoneShade), merlonsAt.length)
  const m = new Matrix4()
  merlonsAt.forEach(([x, z], i) => {
    const alongX = Math.abs(z) === half
    m.makeRotationY(alongX ? 0 : Math.PI / 2).setPosition(x, wallH + 0.27, z)
    merlons.setMatrixAt(i, m)
  })
  group.add(merlons)
  // Donjon central.
  group.add(box(4, 6.5, 4, BACKDROP_COLORS.stone, 0, 0, -0.6))
  group.add(box(4.6, 0.5, 4.6, BACKDROP_COLORS.stoneShade, 0, 6.5, -0.6))
  const roof = new Mesh(new ConeGeometry(3.6, 3.6, 4), lambert(BACKDROP_COLORS.roofBlue))
  roof.position.set(0, 6.75 + 1.8, -0.6)
  roof.rotation.y = Math.PI / 4
  group.add(roof)
  for (const [x, y] of [[-1, 3.4], [1, 3.4], [0, 5.2]] as const) group.add(box(0.7, 0.9, 0.1, BACKDROP_COLORS.window, x, y, 1.45))
  const donjonFlag = flag(BACKDROP_COLORS.roofRed, 0, 6.75 + 3.4, -0.6)
  donjonFlag.group.scale.setScalar(0.9)
  group.add(donjonFlag.group)
  cloths.push(donjonFlag.cloth)
  // Bannières sur les remparts.
  for (const x of [-3, 3]) {
    const banner = box(0.9, 1.6, 0.06, x < 0 ? BACKDROP_COLORS.roofRed : BACKDROP_COLORS.roofBlue, x, 0.9, half + 0.5)
    group.add(banner)
  }
  return { group, cloths }
}

function buildTree(random: () => number, x: number, z: number): Group {
  const group = new Group()
  const scale = 0.8 + random() * 0.7
  const trunk = new Mesh(new CylinderGeometry(0.18, 0.26, 1.2, 6), lambert(BACKDROP_COLORS.trunk))
  trunk.position.y = 0.6
  group.add(trunk)
  if (random() < 0.5) {
    for (let i = 0; i < 3; i++) {
      const cone = new Mesh(new ConeGeometry(1.15 - i * 0.28, 1.5, 7), lambert(i % 2 ? BACKDROP_COLORS.leafLight : BACKDROP_COLORS.leaf))
      cone.position.y = 1.7 + i * 0.95
      group.add(cone)
    }
  } else {
    const crown = new Mesh(new IcosahedronGeometry(1.25, 0), lambert(BACKDROP_COLORS.leafLight))
    crown.position.y = 2.1
    group.add(crown)
  }
  group.scale.setScalar(scale)
  group.position.set(x, 0, z)
  group.rotation.y = random() * Math.PI * 2
  return group
}

function buildHouse(x: number, z: number, roofColor: number, turn: number): Group {
  const group = new Group()
  group.add(box(2, 1.4, 1.6, BACKDROP_COLORS.stone, 0, 0, 0))
  const roof = new Mesh(new ConeGeometry(1.7, 1.2, 4), lambert(roofColor))
  roof.position.y = 2
  roof.rotation.y = Math.PI / 4
  roof.scale.set(1, 1, 0.85)
  group.add(roof, box(0.45, 0.8, 0.1, BACKDROP_COLORS.wood, 0, 0, 0.8))
  group.position.set(x, 0, z)
  group.rotation.y = turn
  return group
}

function buildIsland(): Group {
  const island = new Group()
  const top = new Mesh(new CylinderGeometry(15, 15.6, 1.4, 28), lambert(BACKDROP_COLORS.grass))
  top.position.y = -0.7
  const edge = new Mesh(new CylinderGeometry(15.7, 15.4, 0.5, 28), lambert(BACKDROP_COLORS.dirt))
  edge.position.y = -1.55
  const bottom = new Mesh(new ConeGeometry(15.4, 11, 9), lambert(BACKDROP_COLORS.rock))
  bottom.position.y = -1.8 - 5.5
  bottom.rotation.x = Math.PI
  island.add(top, edge, bottom)
  // Chemin de dalles de la porte au bord de l'île.
  for (let i = 0; i < 6; i++) {
    const tile = box(1.9 - i * 0.05, 0.12, 1.3, i % 2 ? BACKDROP_COLORS.path : BACKDROP_COLORS.stoneShade, Math.sin(i * 0.9) * 0.5, 0, 6.4 + i * 1.5)
    island.add(tile)
  }
  // Pelouse plus sombre par plaques.
  const random = rng(7)
  for (let i = 0; i < 9; i++) {
    const a = random() * Math.PI * 2
    const r = 9 + random() * 5
    const patch = new Mesh(new CylinderGeometry(1 + random() * 1.4, 1 + random() * 1.4, 0.08, 7), lambert(BACKDROP_COLORS.grassDark))
    patch.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r)
    island.add(patch)
  }
  return island
}

function buildCloud(random: () => number): Group {
  const cloud = new Group()
  const puffs = 4 + Math.floor(random() * 3)
  for (let i = 0; i < puffs; i++) {
    const r = 1.2 + random() * 1.2
    const puff = new Mesh(new IcosahedronGeometry(r, 1), cloudMaterial)
    puff.position.set((i - puffs / 2) * 1.6, random() * 0.6, (random() - 0.5) * 1.4)
    puff.scale.y = 0.7
    cloud.add(puff)
  }
  return cloud
}

function buildBird(): Group {
  const bird = new Group()
  const wing = () => new Mesh(new BoxGeometry(0.9, 0.05, 0.32), lambert(BACKDROP_COLORS.bird))
  const left = new Object3D()
  const right = new Object3D()
  const l = wing()
  l.position.x = -0.45
  left.add(l)
  const r = wing()
  r.position.x = 0.45
  right.add(r)
  bird.add(left, right, box(0.22, 0.2, 0.5, BACKDROP_COLORS.bird, 0, -0.1, 0))
  bird.userData.wings = [left, right]
  return bird
}

// Pastille ronde et douce, sans passer par le DOM (donc utilisable dans les tests).
function softDot(): DataTexture {
  const size = 16
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) / (size / 2)
      const alpha = Math.max(0, Math.min(1, (1 - d) * 2.2))
      data.set([255, 255, 255, Math.round(alpha * 255)], (y * size + x) * 4)
    }
  }
  const texture = new DataTexture(data, size, size)
  texture.needsUpdate = true
  return texture
}

const HOUSES = [[-9.5, 5], [9.8, 4.6]] as const

const POLLEN_COUNT = 140
const POLLEN_RADIUS = 20
const POLLEN_HEIGHT = 14

export interface BackdropScene {
  scene: Scene
  // Anime la scène à l'instant `time` (secondes, dérivé de l'horloge de rendu, jamais de la simulation).
  update(time: number): void
  // Libère géométries et matériaux.
  dispose(): void
  readonly stats: { meshes: number }
}

export function buildBackdropScene(): BackdropScene {
  const scene = new Scene()
  scene.add(new HemisphereLight(0xcfe9ff, 0xa6d680, 1.15))
  const sun = new DirectionalLight(0xfff0cf, 2.1)
  sun.position.set(-14, 22, 12)
  scene.add(sun)

  const island = buildIsland()
  const { group: castle, cloths } = buildCastle()
  island.add(castle)
  const random = rng(2026)
  // Arbres hors des remparts, en évitant le chemin au sud.
  let placed = 0
  for (let tries = 0; placed < 16 && tries < 200; tries++) {
    const a = random() * Math.PI * 2
    const r = 9.5 + random() * 4.2
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (Math.abs(x) < 2.6 && z > 0) continue
    if (HOUSES.some(([hx, hz]) => Math.hypot(x - hx, z - hz) < 3)) continue
    island.add(buildTree(random, x, z))
    placed++
  }
  island.add(buildHouse(HOUSES[0][0], HOUSES[0][1], BACKDROP_COLORS.roofRed, 0.5), buildHouse(HOUSES[1][0], HOUSES[1][1], BACKDROP_COLORS.roofBlue, -0.6))
  scene.add(island)

  // Petits rochers qui flottent autour de l'île.
  const rocks: Mesh[] = []
  for (let i = 0; i < 5; i++) {
    const rock = new Mesh(new IcosahedronGeometry(0.7 + random() * 0.9, 0), lambert(BACKDROP_COLORS.rock))
    const a = (i / 5) * Math.PI * 2 + 0.4
    rock.position.set(Math.cos(a) * (19 + random() * 3), -3 + random() * 6, Math.sin(a) * (19 + random() * 3))
    rock.userData.base = rock.position.y
    rock.userData.phase = random() * 6
    rocks.push(rock)
    scene.add(rock)
  }

  const clouds: { group: Group; angle: number; radius: number; speed: number; height: number }[] = []
  for (let i = 0; i < 7; i++) {
    const group = buildCloud(random)
    const radius = 28 + random() * 16
    // Mer de nuages sous l'île ou nuages en altitude : jamais dans l'axe de vue du château.
    const height = i % 2 === 0 ? -9 + random() * 5 : 17 + random() * 6
    group.scale.setScalar(1.1 + random() * 1.2)
    clouds.push({ group, angle: random() * Math.PI * 2, radius, speed: 0.012 + random() * 0.02, height })
    scene.add(group)
  }

  const birds: { group: Group; radius: number; speed: number; phase: number; height: number }[] = []
  for (let i = 0; i < 4; i++) {
    const group = buildBird()
    birds.push({ group, radius: 12 + random() * 6, speed: 0.22 + random() * 0.12, phase: random() * Math.PI * 2, height: 9 + random() * 4 })
    scene.add(group)
  }

  // Pollen doré qui monte doucement.
  const positions = new Float32Array(POLLEN_COUNT * 3)
  const seeds: number[] = []
  for (let i = 0; i < POLLEN_COUNT; i++) {
    const a = random() * Math.PI * 2
    const r = Math.sqrt(random()) * POLLEN_RADIUS
    positions.set([Math.cos(a) * r, random() * POLLEN_HEIGHT, Math.sin(a) * r], i * 3)
    seeds.push(random() * 10)
  }
  const pollenGeometry = new BufferGeometry()
  pollenGeometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  const pollenTexture = softDot()
  const pollen = new Points(pollenGeometry, new PointsMaterial({ color: BACKDROP_COLORS.pollen, size: 0.55, map: pollenTexture, transparent: true, opacity: 0.95, depthWrite: false }))
  pollen.frustumCulled = false
  scene.add(pollen)

  let meshes = 0
  scene.traverse((o) => { if ((o as Mesh).isMesh) meshes++ })

  const update = (time: number): void => {
    island.position.y = Math.sin(time * 0.5) * 0.35
    cloths.forEach((cloth, k) => {
      const position = cloth.geometry.getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i)
        position.setZ(i, Math.sin(time * 3 + x * 2.4 + k) * 0.12 * (x + 0.65))
      }
      position.needsUpdate = true
    })
    for (const rock of rocks) {
      rock.position.y = (rock.userData.base as number) + Math.sin(time * 0.6 + (rock.userData.phase as number)) * 0.5
      rock.rotation.y = time * 0.15
    }
    for (const c of clouds) {
      const a = c.angle + time * c.speed
      c.group.position.set(Math.cos(a) * c.radius, c.height, Math.sin(a) * c.radius)
    }
    for (const b of birds) {
      const a = b.phase + time * b.speed
      b.group.position.set(Math.cos(a) * b.radius, b.height + Math.sin(time * 1.3 + b.phase) * 0.6, Math.sin(a) * b.radius)
      b.group.rotation.y = -a
      const flap = Math.sin(time * 9 + b.phase) * 0.55
      const [left, right] = b.group.userData.wings as Object3D[]
      if (left && right) {
        left.rotation.z = flap
        right.rotation.z = -flap
      }
    }
    const attribute = pollenGeometry.getAttribute('position')
    for (let i = 0; i < POLLEN_COUNT; i++) {
      const seed = seeds[i] ?? 0
      const base = i * 3
      const y = (positions[base + 1]! + time * (0.25 + (seed % 1) * 0.3)) % POLLEN_HEIGHT
      attribute.setXYZ(i, positions[base]! + Math.sin(time * 0.6 + seed) * 0.6, y, positions[base + 2]! + Math.cos(time * 0.5 + seed) * 0.6)
    }
    attribute.needsUpdate = true
  }

  const dispose = (): void => {
    scene.traverse((object) => {
      const mesh = object as Mesh
      if (mesh.geometry) mesh.geometry.dispose()
    })
    for (const material of materials.values()) material.dispose()
    materials.clear()
    cloudMaterial.dispose()
    cloths.forEach((cloth) => (cloth.material as MeshLambertMaterial).dispose())
    ;(pollen.material as PointsMaterial).dispose()
    pollenTexture.dispose()
  }

  return { scene, update, dispose, stats: { meshes } }
}

// --- Caméra : orbite lente, léger décalage selon le pointeur, cadrage adapté à l'écran. ---

export interface CameraPose {
  // Position du pointeur, entre -1 et 1.
  pointerX: number
  pointerY: number
  aspect: number
}

export function placeCamera(camera: PerspectiveCamera, time: number, pose: CameraPose): void {
  // Écran étroit : on recule pour garder le château entier dans le champ horizontal.
  const fit = MathUtils.clamp(1.25 / Math.max(pose.aspect, 0.3), 1, 2.4)
  const radius = 38 * fit
  const angle = 0.5 + time * 0.04 + pose.pointerX * 0.22
  const height = 11 * Math.min(fit, 1.6) + pose.pointerY * 1.6 + Math.sin(time * 0.3) * 0.5
  camera.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius)
  camera.lookAt(0, 3.2, 0)
}

export type BackdropFocus = 'center' | 'left' | 'top'

// Fraction du cadre dont on décale l'image pour laisser la place à l'interface : décor à gauche quand le panneau est à droite
// (écran large, largeur du panneau = celle de menu.css), en haut quand les cartes sont en bas (écran étroit).
export function focusShift(focus: BackdropFocus, aspect: number, width: number): { x: number; y: number } {
  if (focus === 'top') return { x: 0, y: 0.12 }
  if (focus === 'center') return { x: 0, y: 0 }
  if (aspect <= 1.1) return { x: 0, y: 0.36 }
  const panel = Math.min(560, width)
  const margin = width >= 860 ? MathUtils.clamp(width * 0.06, 16, 110) : 8
  const freeCenter = (width - panel - margin) / 2
  return { x: MathUtils.clamp((width / 2 - freeCenter) / width, 0, 0.36), y: 0 }
}

export interface MenuBackdropOptions {
  reducedMotion?: boolean
}

// Rendu du décor dans un conteneur. Tout ce qu'il crée est retiré par dispose().
export class MenuBackdrop {
  private readonly renderer: WebGLRenderer
  private readonly backdrop = buildBackdropScene()
  private readonly camera = new PerspectiveCamera(42, 1, 0.5, 200)
  private reducedMotion: boolean
  private readonly resizeObserver: ResizeObserver | null = null
  private frameId = 0
  private disposed = false
  private blurred = false
  private focus: BackdropFocus = 'center'
  private shift = { x: 0, y: 0 }
  private pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 }
  private readonly start = performance.now()
  private lastRender = 0
  private width = 1
  private height = 1

  constructor(private readonly container: HTMLElement, options: MenuBackdropOptions = {}) {
    this.reducedMotion = options.reducedMotion ?? false
    // Lève une erreur si WebGL est indisponible : l'appelant garde alors le dégradé de ciel CSS.
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setClearColor(0x000000, 0)
    container.append(this.renderer.domElement)
    this.resize()
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize())
      this.resizeObserver.observe(container)
    } else {
      window.addEventListener('resize', this.onResize)
    }
    window.addEventListener('pointermove', this.onPointer, { passive: true })
    // Mouvement réduit : resize() a déjà dessiné l'image fixe.
    if (!this.reducedMotion) this.frame(this.start)
  }

  // Écran à effet de flou : image réduite (le flou la cache) et moins d'images par seconde.
  setBlurred(blurred: boolean): void {
    if (this.blurred === blurred) return
    this.blurred = blurred
    this.resize()
  }

  // Bascule en cours de route (réglage du joueur) : image fixe d'un côté, boucle d'animation de l'autre.
  setReducedMotion(reduced: boolean): void {
    if (this.disposed || this.reducedMotion === reduced) return
    this.reducedMotion = reduced
    if (reduced) {
      cancelAnimationFrame(this.frameId)
      this.renderOnce()
    } else {
      this.frameId = requestAnimationFrame(this.frame)
    }
  }

  setFocus(focus: BackdropFocus): void {
    this.focus = focus
    if (this.reducedMotion) this.renderOnce()
  }

  private readonly onResize = (): void => this.resize()

  private readonly onPointer = (event: PointerEvent): void => {
    this.pointer.x = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1
    this.pointer.y = 1 - (event.clientY / Math.max(window.innerHeight, 1)) * 2
  }

  private resize(): void {
    if (this.disposed) return
    this.width = Math.max(this.container.clientWidth, 1)
    this.height = Math.max(this.container.clientHeight, 1)
    this.renderer.setPixelRatio(this.blurred ? 1 : Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(this.width, this.height, false)
    this.camera.aspect = this.width / this.height
    if (this.reducedMotion) this.renderOnce()
  }

  private renderOnce(): void {
    this.draw(6)
  }

  private draw(time: number): void {
    const target = focusShift(this.blurred ? 'center' : this.focus, this.camera.aspect, this.width)
    const ease = this.reducedMotion ? 1 : 0.06
    this.shift.x += (target.x - this.shift.x) * ease
    this.shift.y += (target.y - this.shift.y) * ease
    this.pointer.smoothX += (this.pointer.x - this.pointer.smoothX) * 0.04
    this.pointer.smoothY += (this.pointer.y - this.pointer.smoothY) * 0.04
    this.backdrop.update(time)
    placeCamera(this.camera, time, { pointerX: this.reducedMotion ? 0 : this.pointer.smoothX, pointerY: this.reducedMotion ? 0 : this.pointer.smoothY, aspect: this.camera.aspect })
    if (this.shift.x !== 0 || this.shift.y !== 0) {
      this.camera.setViewOffset(this.width, this.height, this.shift.x * this.width, this.shift.y * this.height, this.width, this.height)
    } else {
      this.camera.clearViewOffset()
    }
    this.camera.updateProjectionMatrix()
    this.renderer.render(this.backdrop.scene, this.camera)
  }

  private readonly frame = (now: number): void => {
    if (this.disposed || this.reducedMotion) return
    this.frameId = requestAnimationFrame(this.frame)
    if (this.blurred && now - this.lastRender < 33) return
    this.lastRender = now
    this.draw((now - this.start) / 1000)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    this.resizeObserver?.disconnect()
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('pointermove', this.onPointer)
    this.backdrop.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
