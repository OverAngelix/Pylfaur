import {
  AmbientLight, AnimationMixer, Box3, Color, DirectionalLight, LoopRepeat, Mesh, PerspectiveCamera, PointLight, Scene, SkeletonHelper, Vector3, WebGLRenderer,
} from 'three'
import type { AnimationAction, AnimationClip, Material, Object3D } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { ModelEntry, Mood } from './model-catalog.ts'
import { applyToon } from './toon.ts'

export type ViewName = 'game' | 'side' | 'front'

export interface ModelInfo {
  clips: string[]
  triangles: number
  drawCalls: number
  kilobytes: number
}

// Plongée et tour de chaque vue, en degrés ; « game » reprend la caméra du raid.
const ANGLES: Record<ViewName, { tilt: number; turn: number }> = { game: { tilt: 62, turn: 0 }, side: { tilt: 32, turn: 32 }, front: { tilt: 12, turn: 0 } }
const FIELD_OF_VIEW = 40
const HERO_BOUNDS = new Box3(new Vector3(-0.36, 0, -0.3), new Vector3(0.36, 1.26, 0.3))
// Les personnages se jugent sous la lumière du jeu, sans la lampe d'appoint du décor qui fausserait leurs teints.
const moodOf = ({ style, object }: ModelEntry): Mood => (object.group === 'hero' ? { ...style.mood, lamp: undefined } : style.mood)

interface Loaded {
  root: Object3D
  clips: AnimationClip[]
  // Volume balayé par le modèle, animations comprises : un couvercle ouvert reste dans le cadre.
  bounds: Box3
  info: ModelInfo
}

function sweptBounds(root: Object3D, clips: readonly AnimationClip[]): Box3 {
  const bounds = new Box3().setFromObject(root)
  const mixer = new AnimationMixer(root)
  for (const clip of clips) {
    const action = mixer.clipAction(clip)
    action.play()
    for (let step = 1; step < 12; step++) {
      mixer.setTime((clip.duration * step) / 12)
      root.updateMatrixWorld(true)
      bounds.expandByObject(root)
    }
    action.stop()
  }
  root.updateMatrixWorld(true)
  return bounds
}

async function loadModel({ url, object }: ModelEntry): Promise<Loaded> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Fichier introuvable : ${url}`)
  const data = await response.arrayBuffer()
  const gltf = await new GLTFLoader().parseAsync(data, '')
  let triangles = 0
  let drawCalls = 0
  gltf.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return
    drawCalls++
    triangles += (object.geometry.index?.count ?? object.geometry.attributes.position!.count) / 3
  })
  const clips = gltf.animations
  const hero = object.group === 'hero'
  if (hero) applyToon(gltf.scene)
  // Un héros se cadre sur sa stature debout : ni son arme au repos ni sa chute ne doivent le faire paraître minuscule.
  const bounds = hero ? HERO_BOUNDS.clone() : sweptBounds(gltf.scene, clips)
  return { root: gltf.scene, clips, bounds, info: { clips: clips.map((c) => c.name), triangles, drawCalls, kilobytes: Math.round(data.byteLength / 1024) } }
}

function lights(scene: Scene, mood: Mood): void {
  scene.background = new Color(mood.background)
  scene.add(new AmbientLight(mood.ambient.color, mood.ambient.intensity))
  const sun = new DirectionalLight(mood.sun.color, mood.sun.intensity)
  sun.position.set(2, 8, 6)
  scene.add(sun)
  if (mood.lamp) {
    const lamp = new PointLight(mood.lamp.color, mood.lamp.intensity, 12)
    lamp.position.set(0.8, 1.6, 0.6)
    scene.add(lamp)
  }
}

// Place la caméra au plus près en gardant les huit coins du volume à l'écran ; renvoie le point visé.
function frame(camera: PerspectiveCamera, bounds: Box3, view: ViewName): Vector3 {
  const center = bounds.getCenter(new Vector3())
  const corners = [bounds.min.x, bounds.max.x].flatMap((x) =>
    [bounds.min.y, bounds.max.y].flatMap((y) => [bounds.min.z, bounds.max.z].map((z) => new Vector3(x, y, z))),
  )
  const tilt = (ANGLES[view].tilt * Math.PI) / 180
  const turn = (ANGLES[view].turn * Math.PI) / 180
  const direction = new Vector3(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt))
  let near = 0.2
  let far = 100
  for (let i = 0; i < 30; i++) {
    const distance = (near + far) / 2
    camera.position.copy(center).addScaledVector(direction, distance)
    camera.lookAt(center)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    const fits = corners.every((corner) => {
      const p = corner.clone().project(camera)
      return Math.abs(p.x) <= 0.92 && Math.abs(p.y) <= 0.92 && p.z < 1
    })
    if (fits) far = distance
    else near = distance
  }
  camera.position.copy(center).addScaledVector(direction, far)
  camera.lookAt(center)
  return center
}

function release(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    for (const material of [object.material].flat() as Material[]) material.dispose()
  })
}

export class ModelViewer {
  private renderer: WebGLRenderer
  private camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 200)
  private controls: OrbitControls
  private scene = new Scene()
  private root: Object3D | null = null
  private bounds = new Box3()
  private mixer: AnimationMixer | null = null
  private actions = new Map<string, AnimationAction>()
  private frameId = 0
  private last = 0
  private request = 0
  private observer: ResizeObserver | null = null
  private view: ViewName = 'game'
  // Aides d'inspection d'un personnage : ses os et les arêtes de son maillage.
  private inspect = { skeleton: false, wireframe: false }
  private bones: SkeletonHelper | null = null

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.resize())
      this.observer.observe(canvas)
    }
    this.resize()
    this.frameId = requestAnimationFrame((time) => this.tick(time))
  }

  // `keepView` : la caméra ne bouge pas, pour comparer le même objet d'un style à l'autre.
  async load(entry: ModelEntry, keepView = false): Promise<ModelInfo | null> {
    const request = ++this.request
    const loaded = await loadModel(entry)
    if (request !== this.request) {
      release(loaded.root)
      return null
    }
    if (this.root) release(this.root)
    this.scene = new Scene()
    lights(this.scene, moodOf(entry))
    this.scene.add(loaded.root)
    this.root = loaded.root
    this.bounds = loaded.bounds
    this.mixer = new AnimationMixer(loaded.root)
    this.actions = new Map(loaded.clips.map((clip) => [clip.name, this.mixer!.clipAction(clip).setLoop(LoopRepeat, Infinity)]))
    // Le décor joue tout ensemble ; un héros n'a qu'une animation à la fois, à commencer par l'attente.
    if (entry.object.group === 'hero') this.actions.get('idle')?.play()
    else for (const action of this.actions.values()) action.play()
    this.bones = null
    this.showSkeleton(this.inspect.skeleton)
    this.showWireframe(this.inspect.wireframe)
    if (!keepView) this.setView(entry.object.id === 'room' ? 'game' : 'side')
    return loaded.info
  }

  setView(view: ViewName): void {
    this.view = view
    if (!this.root) return
    this.controls.target.copy(frame(this.camera, this.bounds, view))
    this.controls.update()
  }

  showSkeleton(on: boolean): void {
    this.inspect.skeleton = on
    if (!this.root) return
    if (!this.bones) {
      this.bones = new SkeletonHelper(this.root)
      // Dessinés par-dessus la peau, sinon on ne les verrait pas.
      const material = this.bones.material as Material
      material.depthTest = false
      this.bones.renderOrder = 10
      this.scene.add(this.bones)
    }
    this.bones.visible = on
  }

  showWireframe(on: boolean): void {
    this.inspect.wireframe = on
    this.root?.traverse((object) => {
      if (!(object instanceof Mesh)) return
      for (const material of [object.material].flat() as (Material & { wireframe?: boolean })[]) {
        // Le trait encré brouillerait le dessin des arêtes.
        if (material.name === 'ink') material.visible = !on
        else material.wireframe = on
      }
    })
  }

  playOnly(name: string): void {
    for (const [other, action] of this.actions) {
      if (other === name) action.reset().play()
      else action.stop()
    }
  }

  // Une animation arrêtée revient à sa pose de départ.
  setClip(name: string, playing: boolean): void {
    const action = this.actions.get(name)
    if (!action) return
    if (playing) action.reset().play()
    else action.stop()
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.canvas
    if (!clientWidth || !clientHeight) return
    this.renderer.setSize(clientWidth, clientHeight, false)
    this.camera.aspect = clientWidth / clientHeight
    this.camera.updateProjectionMatrix()
    this.setView(this.view)
  }

  private tick(time: number): void {
    this.mixer?.update(this.last ? Math.min(0.1, (time - this.last) / 1000) : 0)
    this.last = time
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
    this.frameId = requestAnimationFrame((next) => this.tick(next))
  }

  dispose(): void {
    this.request++
    cancelAnimationFrame(this.frameId)
    this.observer?.disconnect()
    this.controls.dispose()
    if (this.root) release(this.root)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

// Vignettes de la liste : un seul contexte WebGL, libéré aussitôt (le navigateur en limite le nombre).
export async function renderThumbnails(entries: readonly ModelEntry[], done: (id: string, image: string) => void): Promise<void> {
  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(480, 320, false)
  try {
    for (const entry of entries) {
      const loaded = await loadModel(entry)
      const scene = new Scene()
      lights(scene, moodOf(entry))
      scene.add(loaded.root)
      const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1.5, 0.05, 200)
      frame(camera, loaded.bounds, entry.object.group === 'hero' ? 'side' : 'game')
      renderer.render(scene, camera)
      done(entry.id, canvas.toDataURL('image/png'))
      release(loaded.root)
    }
  } finally {
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
