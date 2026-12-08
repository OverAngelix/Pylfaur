import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { EditorGestures } from '../../client/src/editor/gestures.ts'
import { bindPointerEvents } from '../../client/src/editor/pointer-binding.ts'
import { EditorView } from '../../client/src/editor/view.ts'

let element: HTMLElement
let editor: CastleEditor
let view: EditorView
let handMode: boolean
let unbind: () => void

beforeEach(() => {
  element = document.createElement('div')
  // Position de l'élément dans la page : les coordonnées des événements sont relatives à lui.
  element.getBoundingClientRect = () => ({ left: 100, top: 50, width: 900, height: 600, right: 1000, bottom: 650, x: 100, y: 50, toJSON: () => ({}) })
  document.body.append(element)
  editor = new CastleEditor()
  editor.setTool('wall')
  view = new EditorView({ width: editor.width, height: editor.height }, { width: 900, height: 600 })
  handMode = false
  unbind = bindPointerEvents(element, new EditorGestures(editor, view), { isHandMode: () => handMode })
})
afterEach(() => {
  unbind()
  element.remove()
})

// Position de la page (écran) au centre d'une case.
const page = (cx: number, cy: number) => {
  const p = view.worldToScreen(cx + 0.5, cy + 0.5)
  return { clientX: p.x + 100, clientY: p.y + 50 }
}
const fire = (type: string, init: PointerEventInit) => {
  const event = new PointerEvent(type, { bubbles: true, cancelable: true, ...init })
  element.dispatchEvent(event)
  return event
}

describe('bindPointerEvents', () => {
  test('toucher puis glisser peint, avec les coordonnées relatives à l’élément', () => {
    fire('pointerdown', { pointerId: 1, button: 0, ...page(3, 3) })
    fire('pointermove', { pointerId: 1, ...page(6, 3) })
    fire('pointerup', { pointerId: 1 })
    for (let x = 3; x <= 6; x++) expect(editor.tileAt(x, 3)).toBe('#')
    expect(editor.painting).toBe(false)
  })

  test('le pointerdown est neutralisé (pas de sélection ni de défilement)', () => {
    expect(fire('pointerdown', { pointerId: 1, button: 0, ...page(3, 3) }).defaultPrevented).toBe(true)
  })

  test('une souris qui passe sans bouton enfoncé ne peint pas', () => {
    fire('pointermove', { pointerId: 1, ...page(5, 5) })
    expect(editor.tileAt(5, 5)).toBe('.')
  })

  test('le clic droit ou milieu déplace la vue sans peindre', () => {
    for (const button of [1, 2]) {
      const before = view.worldToScreen(7.5, 4.5)
      const start = page(6, 4)
      fire('pointerdown', { pointerId: 1, button, ...start })
      fire('pointermove', { pointerId: 1, clientX: start.clientX + 30, clientY: start.clientY })
      fire('pointerup', { pointerId: 1 })
      expect(view.worldToScreen(7.5, 4.5).x - before.x).toBeCloseTo(30, 3)
    }
    expect(editor.canUndo).toBe(false)
  })

  test('l’outil main déplace la vue avec le bouton principal', () => {
    handMode = true
    const before = view.worldToScreen(7.5, 4.5)
    const start = page(6, 4)
    fire('pointerdown', { pointerId: 1, button: 0, ...start })
    fire('pointermove', { pointerId: 1, clientX: start.clientX, clientY: start.clientY + 25 })
    fire('pointerup', { pointerId: 1 })
    expect(view.worldToScreen(7.5, 4.5).y - before.y).toBeCloseTo(25, 3)
    expect(editor.canUndo).toBe(false)
  })

  test('deux doigts : le second annule ce que le premier avait peint', () => {
    fire('pointerdown', { pointerId: 1, button: 0, ...page(4, 4) })
    expect(editor.tileAt(4, 4)).toBe('#')
    fire('pointerdown', { pointerId: 2, button: 0, ...page(9, 4) })
    expect(editor.tileAt(4, 4)).toBe('.')
  })

  test('la molette zoome autour du curseur et empêche le défilement de la page', () => {
    const zoom = view.zoom
    const event = new WheelEvent('wheel', { deltaY: -300, clientX: 400, clientY: 300, bubbles: true, cancelable: true })
    element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(view.zoom).toBeGreaterThan(zoom)
  })

  test('molette en mode « lignes » : même sens, plus fort', () => {
    const pixels = new EditorView({ width: 15, height: 9 }, { width: 900, height: 600 })
    const lines = new EditorView({ width: 15, height: 9 }, { width: 900, height: 600 })
    unbind()
    unbind = bindPointerEvents(element, new EditorGestures(editor, lines), { isHandMode: () => false })
    element.dispatchEvent(new WheelEvent('wheel', { deltaY: -3, deltaMode: 1, clientX: 400, clientY: 300, cancelable: true }))
    pixels.zoomAt(Math.exp(3 * 16 * 0.0015), 300, 250)
    expect(lines.zoom).toBeCloseTo(pixels.zoom, 6)
  })

  test('le menu contextuel est bloqué (clic droit utilisé pour déplacer)', () => {
    const event = new Event('contextmenu', { cancelable: true })
    element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  test('après débranchement, les événements ne font plus rien', () => {
    unbind()
    fire('pointerdown', { pointerId: 1, button: 0, ...page(3, 3) })
    expect(editor.tileAt(3, 3)).toBe('.')
  })
})
