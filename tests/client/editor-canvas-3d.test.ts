// Le canvas de l'éditeur : bouton « 3D / Dessus », case visée au survol, animation en vue 3D (sans WebGL).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LineBasicMaterial } from 'three'
import type { Camera, LineSegments, Scene } from 'three'
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import type { ModelSet } from '../../client/src/scene/game-models.ts'

const rendered: { scene: Scene; camera: Camera }[] = []
vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>()
  class FakeRenderer {
    domElement = document.createElement('canvas')
    setPixelRatio() {}
    setSize() {}
    render(scene: Scene, camera: Camera) {
      rendered.push({ scene, camera })
    }
    dispose() {}
    forceContextLoss() {}
  }
  return { ...actual, WebGLRenderer: FakeRenderer }
})

let models: ModelSet | null = null
vi.mock('../../client/src/scene/game-models.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../client/src/scene/game-models.ts')>()),
  modelSet: () => models,
}))

const { EditorCanvas } = await import('../../client/src/editor/editor-canvas.ts')
const { loadModelSet } = await import('../../client/src/scene/game-models.ts')

let loaded: ModelSet
beforeAll(async () => {
  loaded = await loadModelSet(async (url) => {
    const bytes = readFileSync(join(__dirname, '../../client/public', url))
    const data = new ArrayBuffer(bytes.length)
    new Uint8Array(data).set(bytes)
    return data
  })
})

let frames: FrameRequestCallback[]
let container: HTMLElement
let canvas: InstanceType<typeof EditorCanvas> | undefined

beforeEach(() => {
  frames = []
  rendered.length = 0
  models = loaded
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
  vi.stubGlobal('cancelAnimationFrame', () => {})
  container = document.createElement('div')
  Object.defineProperties(container, { clientWidth: { value: 800 }, clientHeight: { value: 600 } })
  document.body.append(container)
})
afterEach(() => {
  canvas?.dispose()
  canvas = undefined
  container.remove()
  vi.unstubAllGlobals()
})

const flush = () => {
  for (const frame of frames.splice(0)) frame(performance.now())
}
const toggle = () => container.querySelector<HTMLButtonElement>('.editor-view-toggle')

describe('canvas de l’éditeur', () => {
  test('sans modèles, pas de vue 3D ni de bouton', () => {
    models = null
    canvas = new EditorCanvas(container, new CastleEditor(), { isHandMode: () => false })
    expect(toggle()).toBeNull()
    canvas.setMode('tilt')
    expect(canvas.mode).toBe('top')
  })

  test('le bouton passe en 3D (caméra en perspective, redessin continu) puis revient dessus', () => {
    canvas = new EditorCanvas(container, new CastleEditor(), { isHandMode: () => false })
    flush()
    expect(toggle()!.textContent).toBe('3D')
    toggle()!.click()
    expect(canvas.mode).toBe('tilt')
    expect(toggle()!.textContent).toBe('Dessus')
    rendered.length = 0
    flush()
    flush()
    flush()
    expect(rendered.length).toBeGreaterThanOrEqual(3)
    expect((rendered.at(-1)!.camera as { isPerspectiveCamera?: boolean }).isPerspectiveCamera).toBe(true)

    toggle()!.click()
    expect(canvas.mode).toBe('top')
    flush()
    rendered.length = 0
    flush()
    flush()
    // De dessus, plus de boucle : la scène ne se redessine que si le château ou la vue changent.
    expect(rendered).toHaveLength(0)
  })

  test('en 3D, la case sous la souris se surligne ; hors du canvas, plus rien', () => {
    canvas = new EditorCanvas(container, new CastleEditor(), { isHandMode: () => false })
    toggle()!.click()
    const element = container.querySelector('canvas')!
    element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 }) as DOMRect
    const target = canvas.view.worldToScreen(4.5, 3.5)
    element.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: target.x, clientY: target.y, buttons: 0, pointerType: 'mouse', pointerId: 1 }))
    flush()
    const hover = rendered.at(-1)!.scene.children.find((o) => o.type === 'LineSegments' && (o as LineSegments).material instanceof LineBasicMaterial && ((o as LineSegments).material as LineBasicMaterial).color.getHex() === 0xffffff)!
    expect(hover.visible).toBe(true)
    expect(hover.position.x).toBeCloseTo(4.5)
    expect(hover.position.z).toBeCloseTo(3.5)
    element.dispatchEvent(new Event('pointerleave'))
    expect(hover.visible).toBe(false)
  })

  test('au survol, le nom de ce qui est posé s’affiche près du curseur ; case vide ou souris partie, rien', () => {
    const editor = new CastleEditor()
    let cell: { x: number; y: number } | null = null
    for (let y = 0; y < editor.height && !cell; y++) for (let x = 0; x < editor.width && !cell; x++) if (editor.tileAt(x, y) === '.') cell = { x, y }
    editor.setTool('fire')
    editor.paintOnce(cell!.x, cell!.y)
    canvas = new EditorCanvas(container, editor, { isHandMode: () => false })
    const element = container.querySelector('canvas')!
    element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 }) as DOMRect
    const label = container.querySelector<HTMLElement>('.editor-hover-label')!
    expect(label.hidden).toBe(true)
    const move = (x: number, y: number, buttons = 0) => {
      const at = canvas!.view.worldToScreen(x + 0.5, y + 0.5)
      element.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: at.x, clientY: at.y, buttons, pointerType: 'mouse', pointerId: 1 }))
    }
    move(cell!.x, cell!.y)
    expect(label.hidden).toBe(false)
    expect(label.textContent).toBe('Brasier')
    move(cell!.x, cell!.y + 1, 1)
    expect(label.hidden).toBe(true)
    move(cell!.x, cell!.y)
    element.dispatchEvent(new Event('pointerleave'))
    expect(label.hidden).toBe(true)
    canvas.dispose()
    expect(container.querySelector('.editor-hover-label')).toBeNull()
    canvas = undefined
  })

  test('dispose retire le bouton et arrête le redessin', () => {
    canvas = new EditorCanvas(container, new CastleEditor(), { isHandMode: () => false })
    toggle()!.click()
    canvas.dispose()
    canvas = undefined
    expect(toggle()).toBeNull()
    rendered.length = 0
    flush()
    flush()
    expect(rendered).toHaveLength(0)
  })
})
