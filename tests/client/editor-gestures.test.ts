import { beforeEach, describe, expect, test } from 'vitest'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { EditorGestures } from '../../client/src/editor/gestures.ts'
import { EditorView } from '../../client/src/editor/view.ts'

let editor: CastleEditor
let view: EditorView
let gestures: EditorGestures

beforeEach(() => {
  editor = new CastleEditor()
  view = new EditorView({ width: editor.width, height: editor.height }, { width: 900, height: 600 })
  gestures = new EditorGestures(editor, view)
  editor.setTool('wall')
})

// Point de l'écran au centre d'une case, dans l'état courant de la vue.
const at = (cx: number, cy: number) => view.worldToScreen(cx + 0.5, cy + 0.5)
const down = (id: number, cx: number, cy: number) => gestures.pointerDown(id, at(cx, cy).x, at(cx, cy).y)
const move = (id: number, cx: number, cy: number) => gestures.pointerMove(id, at(cx, cy).x, at(cx, cy).y)
const tile = (x: number, y: number) => editor.tileAt(x, y)

describe('un doigt ou la souris : peindre', () => {
  test('un toucher peint une case', () => {
    down(1, 4, 4)
    gestures.pointerUp(1)
    expect(tile(4, 4)).toBe('#')
    expect(gestures.mode).toBe('idle')
  })

  test('glisser peint toutes les cases du trajet, en un seul pas d’annulation', () => {
    down(1, 3, 3)
    move(1, 4, 3)
    move(1, 7, 3)
    gestures.pointerUp(1)
    for (let x = 3; x <= 7; x++) expect(tile(x, 3)).toBe('#')
    editor.undo()
    for (let x = 3; x <= 7; x++) expect(tile(x, 3)).toBe('.')
  })

  test('on peint pendant le glissement, pas seulement au relâchement', () => {
    down(1, 3, 3)
    move(1, 5, 3)
    expect(tile(5, 3)).toBe('#')
    expect(editor.painting).toBe(true)
    gestures.pointerUp(1)
    expect(editor.painting).toBe(false)
  })

  test('sortir de la grille en glissant ne peint rien et ne plante pas', () => {
    down(1, 13, 4)
    gestures.pointerMove(1, 5000, 5000)
    gestures.pointerMove(1, -50, -50)
    gestures.pointerUp(1)
    expect(tile(13, 4)).toBe('#')
  })

  test('un toucher sur le contour est refusé sans effet', () => {
    down(1, 0, 4)
    gestures.pointerUp(1)
    expect(editor.lastRefusal).toBe('border')
    expect(editor.canUndo).toBe(false)
  })

  test('les événements d’un pointeur inconnu sont ignorés', () => {
    gestures.pointerMove(9, 100, 100)
    gestures.pointerUp(9)
    gestures.pointerCancel(9)
    expect(gestures.mode).toBe('idle')
    expect(editor.canUndo).toBe(false)
  })

  test('un geste annulé par le système défait ce qu’il avait peint', () => {
    down(1, 3, 3)
    move(1, 6, 3)
    gestures.pointerCancel(1)
    expect(tile(3, 3)).toBe('.')
    expect(tile(6, 3)).toBe('.')
    expect(editor.canUndo).toBe(false)
    expect(gestures.mode).toBe('idle')
  })
})

describe('deux doigts : naviguer', () => {
  test('le second doigt défait ce que le premier avait commencé à peindre', () => {
    down(1, 4, 4)
    expect(tile(4, 4)).toBe('#')
    down(2, 8, 4)
    expect(gestures.mode).toBe('navigate')
    expect(tile(4, 4)).toBe('.')
    gestures.pointerUp(1)
    gestures.pointerUp(2)
    expect(editor.canUndo).toBe(false)
  })

  test('écarter les doigts zoome autour de leur milieu', () => {
    down(1, 6, 4)
    down(2, 8, 4)
    const mid = { x: (at(6, 4).x + at(8, 4).x) / 2, y: at(6, 4).y }
    const worldBefore = view.screenToWorld(mid.x, mid.y)
    const startZoom = view.zoom
    const a = at(6, 4)
    const b = at(8, 4)
    gestures.pointerMove(1, mid.x - (mid.x - a.x) * 2, a.y)
    gestures.pointerMove(2, mid.x + (b.x - mid.x) * 2, b.y)
    expect(view.zoom).toBeGreaterThan(startZoom * 1.9)
    const worldAfter = view.screenToWorld(mid.x, mid.y)
    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 1)
    expect(worldAfter.z).toBeCloseTo(worldBefore.z, 1)
  })

  test('le résultat ne dépend pas de l’ordre dans lequel les doigts bougent (les événements arrivent un par un)', () => {
    const run = (order: 'a-first' | 'b-first') => {
      const v = new EditorView({ width: editor.width, height: editor.height }, { width: 900, height: 600 })
      const g = new EditorGestures(editor, v)
      g.pointerDown(1, 300, 300)
      g.pointerDown(2, 420, 300)
      const moveA = () => g.pointerMove(1, 250, 280)
      const moveB = () => g.pointerMove(2, 520, 340)
      if (order === 'a-first') {
        moveA()
        moveB()
      } else {
        moveB()
        moveA()
      }
      return { zoom: v.zoom, x: v.center.x, z: v.center.z }
    }
    const first = run('a-first')
    const second = run('b-first')
    expect(second.zoom).toBeCloseTo(first.zoom, 9)
    expect(second.x).toBeCloseTo(first.x, 9)
    expect(second.z).toBeCloseTo(first.z, 9)
  })

  test('un doigt qui s’éloigne beaucoup puis revient rend exactement la vue de départ, même au-delà des limites de zoom', () => {
    gestures.pointerDown(1, 400, 300)
    gestures.pointerDown(2, 500, 300)
    const zoom = view.zoom
    const center = { ...view.center }
    gestures.pointerMove(2, 20000, 300)
    expect(view.zoom).toBeCloseTo(view.maxZoom, 6)
    gestures.pointerMove(2, 500, 300)
    expect(view.zoom).toBeCloseTo(zoom, 9)
    expect(view.center.x).toBeCloseTo(center.x, 9)
    expect(view.center.z).toBeCloseTo(center.z, 9)
  })

  test('rapprocher les doigts dézoome', () => {
    down(1, 3, 4)
    down(2, 11, 4)
    const startZoom = view.zoom
    const a = at(3, 4)
    const b = at(11, 4)
    const mid = (a.x + b.x) / 2
    gestures.pointerMove(1, mid - (mid - a.x) / 2, a.y)
    gestures.pointerMove(2, mid + (b.x - mid) / 2, b.y)
    expect(view.zoom).toBeLessThan(startZoom)
  })

  test('glisser les deux doigts ensemble déplace la vue sans zoomer', () => {
    down(1, 6, 4)
    down(2, 8, 4)
    const zoom = view.zoom
    const a = at(6, 4)
    const b = at(8, 4)
    const contentBefore = view.worldToScreen(7.5, 4.5)
    gestures.pointerMove(1, a.x + 60, a.y + 30)
    gestures.pointerMove(2, b.x + 60, b.y + 30)
    const contentAfter = view.worldToScreen(7.5, 4.5)
    expect(view.zoom).toBeCloseTo(zoom, 6)
    expect(contentAfter.x - contentBefore.x).toBeCloseTo(60, 3)
    expect(contentAfter.y - contentBefore.y).toBeCloseTo(30, 3)
  })

  test('naviguer ne peint jamais', () => {
    down(1, 4, 4)
    down(2, 8, 4)
    gestures.pointerMove(1, 5, 5)
    gestures.pointerMove(2, 9, 5)
    gestures.pointerUp(1)
    gestures.pointerUp(2)
    expect(editor.plan).toEqual(new CastleEditor().plan)
  })

  test('le doigt qui reste après le pincement déplace la vue, il ne peint pas', () => {
    down(1, 4, 4)
    down(2, 8, 4)
    gestures.pointerUp(1)
    expect(gestures.mode).toBe('navigate')
    const before = view.worldToScreen(7.5, 4.5)
    const p = at(8, 4)
    gestures.pointerMove(2, p.x + 40, p.y)
    expect(view.worldToScreen(7.5, 4.5).x - before.x).toBeCloseTo(40, 3)
    gestures.pointerUp(2)
    expect(editor.plan).toEqual(new CastleEditor().plan)
    expect(gestures.mode).toBe('idle')
  })

  test('une fois tous les doigts levés, un nouveau toucher peint de nouveau', () => {
    down(1, 4, 4)
    down(2, 8, 4)
    gestures.pointerUp(1)
    gestures.pointerUp(2)
    down(3, 5, 5)
    gestures.pointerUp(3)
    expect(tile(5, 5)).toBe('#')
  })

  test('pas de saut brutal quand un second doigt se pose pendant un pincement', () => {
    down(1, 6, 4)
    down(2, 8, 4)
    const zoom = view.zoom
    const center = { ...view.center }
    const c = at(7, 7)
    gestures.pointerDown(3, c.x, c.y)
    expect(view.zoom).toBeCloseTo(zoom, 6)
    expect(view.center.x).toBeCloseTo(center.x, 6)
  })

  test('deux doigts superposés (distance nulle) ne font pas exploser le zoom', () => {
    gestures.pointerDown(1, 300, 300)
    gestures.pointerDown(2, 300, 300)
    gestures.pointerMove(2, 400, 300)
    expect(Number.isFinite(view.zoom)).toBe(true)
    expect(view.zoom).toBeLessThanOrEqual(view.maxZoom)
  })
})

describe('souris', () => {
  test('la molette zoome autour du curseur', () => {
    const [sx, sy] = [300, 200]
    const before = view.screenToWorld(sx, sy)
    const zoom = view.zoom
    gestures.wheel(-200, sx, sy)
    expect(view.zoom).toBeGreaterThan(zoom)
    const after = view.screenToWorld(sx, sy)
    expect(after.x).toBeCloseTo(before.x, 6)
    gestures.wheel(400, sx, sy)
    expect(view.zoom).toBeLessThan(zoom * Math.exp(0.3) + 1e-6)
  })

  test('un pointeur en mode déplacement (clic droit, outil main) déplace la vue sans peindre', () => {
    const p = at(6, 4)
    const before = view.worldToScreen(7.5, 4.5)
    gestures.pointerDown(1, p.x, p.y, { pan: true })
    expect(gestures.mode).toBe('navigate')
    gestures.pointerMove(1, p.x - 50, p.y + 20)
    gestures.pointerUp(1)
    const after = view.worldToScreen(7.5, 4.5)
    expect(after.x - before.x).toBeCloseTo(-50, 3)
    expect(after.y - before.y).toBeCloseTo(20, 3)
    expect(editor.plan).toEqual(new CastleEditor().plan)
    expect(gestures.mode).toBe('idle')
  })
})

describe('avec la vue zoomée et déplacée', () => {
  test('le toucher tombe sur la bonne case', () => {
    view.zoomAt(2.5, 450, 300)
    view.panBy(-150, 40)
    const p = at(9, 5)
    gestures.pointerDown(1, p.x, p.y)
    gestures.pointerUp(1)
    expect(tile(9, 5)).toBe('#')
    expect(editor.plan.rows.join('').split('#').length).toBe(new CastleEditor().plan.rows.join('').split('#').length + 1)
  })
})

describe('outils pilotés par les gestes', () => {
  test('placer le trésor d’un toucher', () => {
    editor.setTool('treasure')
    down(1, 12, 3)
    gestures.pointerUp(1)
    expect(tile(12, 3)).toBe('T')
    expect(tile(15, 9)).toBe('.')
  })

  test('un glisser de murs s’arrête au budget et prévient', () => {
    editor.setTool('chief')
    editor.paintOnce(12, 3)
    editor.paintOnce(14, 3)
    editor.setTool('barricade')
    for (const x of [9, 10, 11]) editor.paintOnce(x, 1) // 59 points
    editor.setTool('wall')
    down(1, 1, 2)
    move(1, 7, 2)
    gestures.pointerUp(1)
    expect(editor.cost).toBe(60) // deux chefs, trois barricades et un seul mur ; le deuxième dépasse
    expect(editor.lastRefusal).toBe('budget')
  })
})

describe('outil Salle : toucher et glisser', () => {
  test('un toucher sur une case vide voisine ajoute une salle, en un pas d’annulation', () => {
    editor.setTool('room')
    down(1, 20, 3) // case de salle 2, à droite de la deuxième salle
    gestures.pointerUp(1)
    expect(editor.roomTemplates[2]).toBe('square')
    expect(editor.focusSlot).toBe(2)
    editor.undo()
    expect(editor.roomTemplates[2]).toBeNull()
    expect(editor.canUndo).toBe(false)
  })

  test('glisser sur plusieurs cases vides n’ajoute qu’une salle', () => {
    editor.setTool('room')
    down(1, 20, 3)
    move(1, 28, 3)
    move(1, 28, 9)
    gestures.pointerUp(1)
    expect(editor.roomCount).toBe(5)
  })

  test('un deuxième doigt annule l’ajout du premier (pincement)', () => {
    editor.setTool('room')
    down(1, 20, 3)
    down(2, 28, 3)
    expect(gestures.mode).toBe('navigate')
    expect(editor.roomCount).toBe(4)
    expect(editor.canUndo).toBe(false)
  })

  test('un toucher sur une salle la désigne sans rien changer', () => {
    editor.setTool('room')
    down(1, 12, 9)
    gestures.pointerUp(1)
    expect(editor.focusSlot).toBe(5)
    expect(editor.canUndo).toBe(false)
  })
})
