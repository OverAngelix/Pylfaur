// Vue 3D inclinée de l'éditeur : choix de la case sous le curseur, caméra en orbite, gestes, bascule, scène et modèles.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Matrix4, Vector3 } from 'three'
import { beforeAll, describe, expect, test } from 'vitest'
import { GUARDIAN_KINDS, TRAP_KINDS } from '@pylfaur/sim'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { ORBIT_SPEED, EditorGestures, TILT_SPEED } from '../../client/src/editor/gestures.ts'
import { EditorScene, PLACED_SCALE, TILT_WALL_SCALE } from '../../client/src/editor/editor-scene.ts'
import { EditorView, MAX_PITCH, MIN_PITCH } from '../../client/src/editor/view.ts'
import { loadModelSet } from '../../client/src/scene/game-models.ts'
import type { ModelSet } from '../../client/src/scene/game-models.ts'

const GRID = { width: 15, height: 9 }
const tiltView = (width = 1200, height = 800) => {
  const view = new EditorView(GRID, { width, height })
  view.setMode('tilt')
  return view
}

describe('case sous le curseur en vue inclinée', () => {
  test('le milieu de l’écran est le centre de la grille', () => {
    const view = tiltView()
    const hit = view.screenToWorld(600, 400)
    expect(hit.x).toBeCloseTo(7.5, 3)
    expect(hit.z).toBeCloseTo(4.5, 3)
  })

  test.each([0, 0.7, -1.2, 2.5])('la projection et son inverse retombent sur la même case (rotation %f)', (yaw) => {
    const view = tiltView()
    view.setYaw(yaw)
    for (const [x, z] of [[3.5, 2.5], [11.5, 6.5], [7.5, 4.5], [0.5, 8.5]] as const) {
      const screen = view.worldToScreen(x, z)
      const back = view.screenToWorld(screen.x, screen.y)
      expect(back.x).toBeCloseTo(x, 2)
      expect(back.z).toBeCloseTo(z, 2)
      expect(view.cellAt(screen.x, screen.y)).toEqual({ x: Math.floor(x), y: Math.floor(z) })
    }
  })

  test.each([MIN_PITCH, (50 * Math.PI) / 180, MAX_PITCH])('même chose à l’inclinaison %f', (pitch) => {
    const view = tiltView(390, 844)
    view.orbit(0.4)
    view.orbit(0, pitch - view.pitch)
    expect(view.pitch).toBeCloseTo(pitch)
    const screen = view.worldToScreen(9.5, 3.5)
    expect(view.cellAt(screen.x, screen.y)).toEqual({ x: 9, y: 3 })
  })

  test('hors de la grille : pas de case ; un point loin vers le haut de l’écran reste fini', () => {
    const view = tiltView()
    view.zoomAt(0.01, 600, 400)
    expect(view.cellAt(2, 798)).toBeNull()
    view.orbit(0, MIN_PITCH - view.pitch)
    expect(Number.isFinite(view.screenToWorld(600, 0).x)).toBe(true)
  })

  test('en vue de dessus, les conversions restent celles d’avant', () => {
    const view = new EditorView(GRID, { width: 1200, height: 800 })
    expect(view.mode).toBe('top')
    const p = view.worldToScreen(4.5, 2.5)
    expect(view.screenToWorld(p.x, p.y).x).toBeCloseTo(4.5)
    view.setMode('tilt')
    view.setMode('top')
    expect(view.worldToScreen(4.5, 2.5).x).toBeCloseTo(p.x)
  })
})

describe('caméra en orbite', () => {
  test('l’inclinaison reste bornée, la rotation est libre', () => {
    const view = tiltView()
    view.orbit(0, 10)
    expect(view.pitch).toBe(MAX_PITCH)
    view.orbit(0, -10)
    expect(view.pitch).toBe(MIN_PITCH)
    view.orbit(20)
    expect(view.yaw).toBeCloseTo(20)
  })

  test('la caméra regarde le centre, de plus loin quand on dézoome', () => {
    const view = tiltView()
    const near = view.perspective.position.distanceTo(new Vector3(view.center.x, 0, view.center.z))
    view.zoomAt(0.5, 600, 400)
    const far = view.perspective.position.distanceTo(new Vector3(view.center.x, 0, view.center.z))
    expect(far).toBeGreaterThan(near)
    const look = new Vector3(0, 0, -1).applyQuaternion(view.perspective.quaternion)
    const toCenter = new Vector3(view.center.x, 0, view.center.z).sub(view.perspective.position).normalize()
    expect(look.dot(toCenter)).toBeGreaterThan(0.999)
  })

  test('déplacer la vue garde le point saisi sous le doigt', () => {
    const view = tiltView()
    view.setYaw(0.9)
    const grabbed = view.screenToWorld(500, 300)
    view.panBy(80, -40, { x: 580, y: 260 })
    const now = view.screenToWorld(580, 260)
    expect(now.x).toBeCloseTo(grabbed.x, 1)
    expect(now.z).toBeCloseTo(grabbed.z, 1)
  })

  test('le zoom garde le point sous le curseur', () => {
    const view = tiltView()
    const under = view.screenToWorld(300, 250)
    view.zoomAt(1.6, 300, 250)
    const after = view.screenToWorld(300, 250)
    expect(after.x).toBeCloseTo(under.x, 1)
    expect(after.z).toBeCloseTo(under.z, 1)
  })
})

describe('gestes en vue inclinée', () => {
  const setup = () => {
    const editor = new CastleEditor()
    const view = tiltView()
    return { editor, view, gestures: new EditorGestures(editor, view) }
  }

  test('clic droit glissé : tourne (horizontal) et incline (vertical), sans peindre', () => {
    const { editor, view, gestures } = setup()
    editor.setTool('wall')
    const before = editor.plan.rows.join('\n')
    const pitch = view.pitch
    gestures.pointerDown(1, 600, 400, { secondary: true })
    gestures.pointerMove(1, 700, 440)
    gestures.pointerUp(1)
    expect(view.yaw).toBeCloseTo(-100 * ORBIT_SPEED)
    expect(view.pitch).toBeCloseTo(pitch + 40 * TILT_SPEED)
    expect(editor.plan.rows.join('\n')).toBe(before)
  })

  test('clic droit de dessus : déplace la vue, comme avant', () => {
    const editor = new CastleEditor()
    const view = new EditorView(GRID, { width: 1200, height: 800 })
    const gestures = new EditorGestures(editor, view)
    const x = view.center.x
    gestures.pointerDown(1, 600, 400, { secondary: true })
    gestures.pointerMove(1, 660, 400)
    gestures.pointerUp(1)
    expect(view.center.x).toBeLessThan(x)
    expect(view.yaw).toBe(0)
  })

  test('deux doigts qui tournent pivotent la vue ; l’inclinaison ne bouge pas', () => {
    const { view, gestures } = setup()
    const pitch = view.pitch
    gestures.pointerDown(1, 500, 400, { pan: true })
    gestures.pointerDown(2, 700, 400)
    gestures.pointerMove(2, 700, 500)
    gestures.pointerUp(2)
    gestures.pointerUp(1)
    expect(Math.abs(view.yaw)).toBeGreaterThan(0.2)
    expect(view.pitch).toBe(pitch)
  })

  test('un clic gauche pose l’élément sur la case visée en 3D', () => {
    const { editor, view, gestures } = setup()
    editor.setTool('barricade')
    view.setYaw(0.6)
    const target = view.worldToScreen(6.5, 4.5)
    const cell = view.cellAt(target.x, target.y)!
    expect(cell).toEqual({ x: 6, y: 4 })
    gestures.pointerDown(1, target.x, target.y)
    gestures.pointerUp(1)
    expect(editor.plan.rows[4]![6]).toBe('B')
  })
})

describe('scène de l’éditeur en vue 3D', () => {
  let models: ModelSet
  beforeAll(async () => {
    models = await loadModelSet(async (url) => {
      const bytes = readFileSync(join(__dirname, '../../client/public', url))
      const data = new ArrayBuffer(bytes.length)
      new Uint8Array(data).set(bytes)
      return data
    })
  })
  const rows = ['#########', '#S.1^.4T#', '#.F.5.B.#', '#########']

  test('en 3D, une plaque colorée et son liseré sous chaque piège, gardien, le héros et le trésor ; gardiens et héros grossis', () => {
    const scene = new EditorScene(9, 4, models)
    scene.setMode('tilt')
    scene.sync(rows)
    // 2 pièges (^, F), 3 gardiens (1, 4, 5), la barricade, le départ et le trésor : huit plaques, un liseré de quatre côtés chacune.
    expect(scene.standMarks.fill.count).toBe(8)
    expect(scene.standMarks.edge.count).toBe(32)
    scene.animate(0.1)
    const figure = scene.scene.children.find((child) => child.scale.x === PLACED_SCALE)
    expect(figure).toBeDefined()
    scene.sync(['#########', '#.......#', '#.......#', '#########'])
    expect(scene.standMarks.fill.count).toBe(0)
    expect(scene.standMarks.edge.count).toBe(0)
  })

  test('la barricade : jeton ambre vu de dessus, modèle en 3D', () => {
    const scene = new EditorScene(9, 4, models)
    scene.sync(rows)
    expect(scene.barricadeTokens.count).toBe(1)
    expect([scene.barricades.visible, scene.barricadeTokens.visible]).toEqual([false, true])
    scene.setMode('tilt')
    expect([scene.barricades.visible, scene.barricadeTokens.visible]).toEqual([true, false])
  })

  test('le trésor : jeton doré carré vu de dessus, modèle du coffre en 3D', () => {
    const scene = new EditorScene(9, 4, models)
    scene.sync(rows)
    const [model, token] = scene.treasureMarker.children
    expect(scene.treasureMarker.visible).toBe(true)
    expect([model!.visible, token!.visible]).toEqual([false, true])
    scene.setMode('tilt')
    expect([model!.visible, token!.visible]).toEqual([true, false])
    scene.setMode('top')
    expect([model!.visible, token!.visible]).toEqual([false, true])
  })

  test('de dessus : jetons ; en 3D : modèles de pièges, gardiens animés, murs baissés', () => {
    const scene = new EditorScene(9, 4, models)
    scene.sync(rows)
    const wall = new Matrix4()
    scene.walls.getMatrixAt(0, wall)
    expect(new Vector3().setFromMatrixPosition(wall).y).toBe(0)
    expect(scene.trapMeshes.spikes.visible).toBe(true)
    expect(scene.trapModels!.spikes.visible).toBe(false)
    expect(scene.fireZone.fill.visible).toBe(true)
    expect(scene.standMarks.fill.visible).toBe(false)

    scene.setMode('tilt')
    // La zone du brasier se lit dans les deux vues ; les plaques sous les personnages seulement en 3D.
    expect(scene.fireZone.fill.visible).toBe(true)
    expect(scene.fireZone.edge.visible).toBe(true)
    expect(scene.standMarks.fill.visible).toBe(true)
    expect(scene.standMarks.edge.visible).toBe(true)
    // Le jeton se cache en entier (aucun cercle au sol sous le modèle), et le modèle prend sa place.
    expect(scene.trapMeshes.spikes.visible).toBe(false)
    expect(scene.trapModels!.spikes.visible).toBe(true)
    expect(scene.trapModels!.spikes.count).toBe(1)
    scene.walls.getMatrixAt(0, wall)
    expect(new Vector3().setFromMatrixPosition(wall).y).toBe(0)
    expect(new Vector3().setFromMatrixScale(wall).y).toBeCloseTo(TILT_WALL_SCALE)
    scene.setMode('top')
    scene.walls.getMatrixAt(0, wall)
    expect(new Vector3().setFromMatrixScale(wall).y).toBe(1)
    expect(scene.trapModels!.spikes.visible).toBe(false)
    scene.dispose()
  })

  test('en 3D, aucun cercle au sol sous les pièges ni sous les gardiens ; de dessus, ils reviennent', () => {
    const scene = new EditorScene(9, 4, models)
    scene.sync(rows)
    // Les disques et les anneaux d'un jeton : des géométries à plat, en plus du maillage principal.
    const circles = () => scene.scene.children.filter((o) => ['CircleGeometry', 'RingGeometry'].includes((o as { geometry?: { type: string } }).geometry?.type ?? '') && o.visible)
    const inTop = circles().length
    // Un jeton par piège, par gardien et pour la barricade : fond, image et liseré.
    expect(inTop).toBe((TRAP_KINDS.length + GUARDIAN_KINDS.length + 1) * 3)
    scene.setMode('tilt')
    expect(circles()).toHaveLength(0)
    scene.sync(rows)
    expect(circles()).toHaveLength(0)
    scene.setMode('top')
    expect(circles()).toHaveLength(inTop)
    scene.dispose()
  })

  test('un gardien animé par case de gardien, et ils respirent dans leur attente', () => {
    const scene = new EditorScene(9, 4, models)
    scene.sync(rows)
    scene.setMode('tilt')
    scene.animate(0.2)
    const shown = scene.scene.children.filter((o) => (o as { visible: boolean }).visible && o.getObjectByName('Head'))
    // 1 soldat, 1 chef, 1 bouclier, le héros sur le départ n'étant pas chargé ici.
    expect(shown.length).toBe(3)
    const before = shown[0]!.getObjectByName('hand_r')!.getWorldPosition(new Vector3())
    scene.animate(0.6)
    expect(shown[0]!.getObjectByName('hand_r')!.getWorldPosition(new Vector3()).distanceTo(before)).toBeGreaterThan(0)
    scene.dispose()
  })

  test('retirer un gardien du plan le fait disparaître de la vue 3D', () => {
    const scene = new EditorScene(9, 4, models)
    scene.setMode('tilt')
    scene.sync(rows)
    scene.animate(0)
    const count = () => scene.scene.children.filter((o) => (o as { visible: boolean }).visible && o.getObjectByName('Head')).length
    expect(count()).toBe(3)
    scene.sync(['#########', '#S.1^..T#', '#.F...B.#', '#########'])
    scene.animate(0)
    expect(count()).toBe(1)
    scene.dispose()
  })

  test('sans modèles, la vue 3D ne change rien et le jeton reste', () => {
    const scene = new EditorScene(9, 4)
    scene.sync(rows)
    scene.setMode('tilt')
    expect(scene.trapModels).toBeNull()
    expect(scene.trapMeshes.spikes.visible).toBe(true)
    scene.animate(0.2)
    scene.dispose()
  })

  test('la case visée se surligne, puis s’éteint', () => {
    const scene = new EditorScene(9, 4, models)
    scene.setHover({ x: 3, y: 2 })
    expect(scene.hover.visible).toBe(true)
    expect(scene.hover.position.x).toBeCloseTo(3.5)
    expect(scene.hover.position.z).toBeCloseTo(2.5)
    scene.setHover(null)
    expect(scene.hover.visible).toBe(false)
    scene.dispose()
  })

  test('chaque piège et chaque gardien a son jeton et son modèle', () => {
    const scene = new EditorScene(9, 4, models)
    for (const kind of TRAP_KINDS) expect(scene.trapModels![kind]).toBeDefined()
    for (const kind of GUARDIAN_KINDS) expect(scene.guardianMeshes[kind]).toBeDefined()
    scene.dispose()
  })
})
