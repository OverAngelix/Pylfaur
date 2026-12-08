import { beforeEach, describe, expect, test } from 'vitest'
import { BARRICADE_COST, CASTLE_BUDGET, TRAP_COST, emptyCastle } from '@castle-raid/sim'
import { CastleEditor, cellsOnLine } from '../../client/src/editor/castle-editor.ts'
import type { Tool } from '../../client/src/editor/castle-editor.ts'

let editor: CastleEditor
beforeEach(() => {
  editor = new CastleEditor()
})

const paint = (tool: Tool, x: number, y: number) => {
  editor.setTool(tool)
  return editor.paintOnce(x, y)
}
const tile = (x: number, y: number) => editor.tileAt(x, y)

describe('état initial', () => {
  test('château vide valide, budget entier disponible', () => {
    expect(editor.validation.ok).toBe(true)
    expect(editor.cost).toBe(0)
    expect(editor.budget).toBe(CASTLE_BUDGET)
    expect(editor.remaining).toBe(CASTLE_BUDGET)
    expect(editor.canUndo).toBe(false)
    expect(editor.canRedo).toBe(false)
    expect(editor.plan).toEqual(emptyCastle())
  })

  test('refuse un plan de mauvaise taille', () => {
    expect(() => new CastleEditor({ version: 1, rows: ['###'] })).toThrow(RangeError)
  })

  test('le plan renvoyé est une copie', () => {
    const plan = editor.plan
    plan.rows[3] = 'XXXXXXXXXXXXXXX'
    expect(editor.plan.rows[3]).not.toBe('XXXXXXXXXXXXXXX')
  })
})

describe('outils', () => {
  test('mur, piège, barricade et gomme', () => {
    expect(paint('wall', 5, 4)).toBe('changed')
    expect(tile(5, 4)).toBe('#')
    expect(paint('trap', 6, 4)).toBe('changed')
    expect(paint('barricade', 7, 4)).toBe('changed')
    expect(tile(6, 4)).toBe('^')
    expect(tile(7, 4)).toBe('B')
    expect(paint('erase', 6, 4)).toBe('changed')
    expect(tile(6, 4)).toBe('.')
  })

  test('repeindre la même case ne change rien et ne crée pas de pas d’annulation', () => {
    paint('wall', 5, 4)
    expect(paint('wall', 5, 4)).toBe('unchanged')
    editor.undo()
    expect(editor.canUndo).toBe(false)
  })

  test('le contour est intouchable', () => {
    for (const [x, y] of [[0, 4], [14, 4], [7, 0], [7, 8]] as const) {
      expect(paint('erase', x, y)).toBe('border')
      expect(paint('trap', x, y)).toBe('border')
    }
    expect(tile(0, 4)).toBe('#')
    expect(editor.lastRefusal).toBe('border')
  })

  test('hors de la grille, rien ne se passe', () => {
    expect(paint('wall', -1, 3)).toBe('outside')
    expect(paint('wall', 3, 99)).toBe('outside')
  })

  test('le départ et le trésor ne s’écrasent pas avec les autres outils', () => {
    for (const tool of ['wall', 'trap', 'barricade', 'erase'] as const) {
      expect(paint(tool, 1, 1)).toBe('protected')
      expect(paint(tool, 13, 7)).toBe('protected')
    }
    expect(tile(1, 1)).toBe('S')
    expect(tile(13, 7)).toBe('T')
    expect(editor.lastRefusal).toBe('protected')
  })

  test('l’outil départ déplace le départ (l’ancienne case redevient du sol)', () => {
    expect(paint('start', 3, 3)).toBe('changed')
    expect(tile(3, 3)).toBe('S')
    expect(tile(1, 1)).toBe('.')
    expect(editor.plan.rows.join('').split('S')).toHaveLength(2)
  })

  test('l’outil trésor déplace le trésor, et ne peut pas se poser sur le départ', () => {
    expect(paint('treasure', 5, 5)).toBe('changed')
    expect(tile(13, 7)).toBe('.')
    expect(paint('treasure', 1, 1)).toBe('protected')
    expect(paint('start', 5, 5)).toBe('protected')
  })

  test('départ et trésor peuvent remplacer un mur ou un piège', () => {
    paint('wall', 4, 4)
    expect(paint('start', 4, 4)).toBe('changed')
    paint('trap', 6, 6)
    expect(paint('treasure', 6, 6)).toBe('changed')
    expect(editor.validation.ok).toBe(true)
  })
})

describe('budget en direct', () => {
  test('le coût et le reste suivent chaque pose', () => {
    paint('trap', 4, 4)
    expect(editor.cost).toBe(TRAP_COST)
    paint('barricade', 5, 4)
    expect(editor.cost).toBe(TRAP_COST + BARRICADE_COST)
    expect(editor.remaining).toBe(CASTLE_BUDGET - TRAP_COST - BARRICADE_COST)
    expect(editor.validation.cost).toBe(editor.cost)
  })

  test('effacer rembourse, remplacer ne compte que la différence', () => {
    paint('trap', 4, 4)
    paint('barricade', 4, 4)
    expect(editor.cost).toBe(BARRICADE_COST)
    paint('erase', 4, 4)
    expect(editor.cost).toBe(0)
  })

  test('le budget n’est jamais dépassé : la pose en trop est refusée', () => {
    const placed: number[] = []
    for (let x = 1; x <= 13; x++) if (paint('trap', x, 3) === 'changed') placed.push(x)
    expect(placed).toHaveLength(CASTLE_BUDGET / TRAP_COST)
    expect(editor.cost).toBe(CASTLE_BUDGET)
    expect(editor.remaining).toBe(0)
    expect(paint('trap', 10, 5)).toBe('budget')
    expect(editor.lastRefusal).toBe('budget')
    expect(tile(10, 5)).toBe('.')
    expect(editor.validation.ok).toBe(true)
  })

  test('on peut échanger un élément contre un moins cher ou un mur quand le budget est plein', () => {
    for (let x = 1; x <= 6; x++) paint('trap', x, 3)
    expect(paint('barricade', 3, 3)).toBe('changed')
    expect(editor.remaining).toBe(TRAP_COST - BARRICADE_COST)
    expect(paint('trap', 3, 3)).toBe('changed')
    expect(paint('wall', 8, 3)).toBe('changed')
  })

  test('barricade à 5 points possible quand il reste exactement 5 points', () => {
    for (let x = 1; x <= 5; x++) paint('trap', x, 3)
    paint('barricade', 1, 5)
    expect(editor.remaining).toBe(BARRICADE_COST)
    expect(paint('barricade', 2, 5)).toBe('changed')
    expect(editor.remaining).toBe(0)
    expect(paint('barricade', 3, 5)).toBe('budget')
  })
})

describe('validité en direct', () => {
  test('un mur de part en part coupe le château, l’effacer le répare', () => {
    editor.setTool('wall')
    editor.beginStroke()
    for (let y = 1; y <= 7; y++) editor.paintTo(7, y)
    editor.endStroke()
    expect(editor.validation.ok).toBe(false)
    expect(editor.validation.errors.map((e) => e.code)).toContain('no-path')
    paint('erase', 7, 4)
    expect(editor.validation.ok).toBe(true)
  })
})

describe('gestes et historique', () => {
  test('un geste entier est un seul pas d’annulation', () => {
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(3, 3)
    editor.paintTo(4, 3)
    editor.paintTo(5, 3)
    editor.endStroke()
    expect(tile(3, 3)).toBe('#')
    expect(tile(5, 3)).toBe('#')
    expect(editor.undo()).toBe(true)
    expect(tile(3, 3)).toBe('.')
    expect(tile(4, 3)).toBe('.')
    expect(tile(5, 3)).toBe('.')
    expect(editor.canUndo).toBe(false)
  })

  test('annuler puis refaire', () => {
    paint('wall', 3, 3)
    paint('wall', 4, 3)
    editor.undo()
    expect(tile(4, 3)).toBe('.')
    expect(editor.canRedo).toBe(true)
    editor.redo()
    expect(tile(4, 3)).toBe('#')
    expect(editor.canRedo).toBe(false)
    expect(editor.redo()).toBe(false)
  })

  test('une nouvelle modification efface les pas à refaire', () => {
    paint('wall', 3, 3)
    editor.undo()
    paint('wall', 9, 3)
    expect(editor.canRedo).toBe(false)
  })

  test('annuler ne fait rien sans historique', () => {
    expect(editor.undo()).toBe(false)
  })

  test('annuler rend aussi le budget', () => {
    paint('trap', 4, 4)
    editor.undo()
    expect(editor.cost).toBe(0)
  })

  test('annuler le déplacement du départ le remet en place', () => {
    paint('start', 5, 5)
    editor.undo()
    expect(tile(1, 1)).toBe('S')
    expect(tile(5, 5)).toBe('.')
  })

  test('pendant un geste, annuler et refaire sont sans effet', () => {
    paint('wall', 3, 3)
    editor.undo()
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(4, 4)
    expect(editor.undo()).toBe(false)
    expect(editor.redo()).toBe(false)
    expect(editor.plan.rows[4]?.[4]).toBe('#')
    expect(editor.tileAt(3, 3)).toBe('.')
    editor.endStroke()
    expect(editor.canUndo).toBe(true)
    expect(editor.canRedo).toBe(false)
  })

  test('canUndo et canRedo restent lisibles pendant un geste, sans mentir', () => {
    paint('wall', 3, 3)
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(9, 9)
    expect(editor.canUndo).toBe(true)
    editor.endStroke()
  })

  test('terminer un geste qui a modifié le château prévient (le bouton Annuler doit s’activer)', () => {
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(4, 4)
    const seen: boolean[] = []
    editor.subscribe(() => seen.push(editor.canUndo))
    editor.endStroke()
    expect(seen).toEqual([true])
  })

  test('un geste sans effet ne prévient pas à sa fin', () => {
    editor.setTool('erase')
    editor.beginStroke()
    editor.paintTo(4, 4)
    let calls = 0
    editor.subscribe(() => calls++)
    editor.endStroke()
    expect(calls).toBe(0)
  })

  test('abandonner un geste défait ce qu’il a peint, sans pas d’annulation', () => {
    paint('wall', 3, 3)
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(6, 6)
    editor.paintTo(7, 6)
    editor.cancelStroke()
    expect(tile(6, 6)).toBe('.')
    expect(tile(7, 6)).toBe('.')
    expect(tile(3, 3)).toBe('#')
    editor.undo()
    expect(tile(3, 3)).toBe('.')
    expect(editor.canUndo).toBe(false)
  })

  test('un geste sans effet ne crée pas de pas d’annulation', () => {
    editor.setTool('erase')
    editor.beginStroke()
    editor.paintTo(4, 4)
    editor.endStroke()
    expect(editor.canUndo).toBe(false)
  })

  test('l’historique est limité à 100 pas', () => {
    for (let i = 0; i < 130; i++) paint(i % 2 === 0 ? 'wall' : 'erase', 5, 5)
    let undone = 0
    while (editor.undo()) undone++
    expect(undone).toBe(100)
  })

  test('peindre sans geste en cours est une erreur de programmation', () => {
    expect(() => editor.paintTo(3, 3)).toThrow('beginStroke')
  })

  test('un geste partiellement refusé par le budget garde ce qui a pu être posé, en un seul pas', () => {
    for (let x = 1; x <= 4; x++) paint('trap', x, 3)
    editor.setTool('trap')
    editor.beginStroke()
    for (let x = 1; x <= 6; x++) editor.paintTo(x, 5)
    editor.endStroke()
    expect(editor.cost).toBe(CASTLE_BUDGET)
    expect(editor.lastRefusal).toBe('budget')
    editor.undo()
    expect(editor.cost).toBe(4 * TRAP_COST)
  })
})

describe('glisser vite : cases intermédiaires', () => {
  test('cellsOnLine : horizontale, diagonale, sens inverse, un point', () => {
    expect(cellsOnLine({ x: 2, y: 2 }, { x: 5, y: 2 })).toEqual([{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 }])
    expect(cellsOnLine({ x: 1, y: 1 }, { x: 3, y: 3 })).toEqual([{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }])
    expect(cellsOnLine({ x: 4, y: 1 }, { x: 2, y: 1 })).toEqual([{ x: 4, y: 1 }, { x: 3, y: 1 }, { x: 2, y: 1 }])
    expect(cellsOnLine({ x: 3, y: 3 }, { x: 3, y: 3 })).toEqual([{ x: 3, y: 3 }])
  })

  test('cellsOnLine : chaque case est voisine de la précédente (pas de trou)', () => {
    for (const [a, b] of [[{ x: 1, y: 1 }, { x: 13, y: 7 }], [{ x: 13, y: 1 }, { x: 2, y: 7 }], [{ x: 5, y: 7 }, { x: 6, y: 1 }]] as const) {
      const cells = cellsOnLine(a, b)
      for (let i = 1; i < cells.length; i++) {
        expect(Math.abs((cells[i] as { x: number }).x - (cells[i - 1] as { x: number }).x)).toBeLessThanOrEqual(1)
        expect(Math.abs((cells[i] as { y: number }).y - (cells[i - 1] as { y: number }).y)).toBeLessThanOrEqual(1)
      }
    }
  })

  test('un doigt qui saute de la case 2 à la case 8 peint toute la ligne', () => {
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(2, 4)
    editor.paintTo(8, 4)
    editor.endStroke()
    for (let x = 2; x <= 8; x++) expect(tile(x, 4)).toBe('#')
  })

  test('départ et trésor n’interpolent pas : ils se posent à l’arrivée', () => {
    editor.setTool('start')
    editor.beginStroke()
    editor.paintTo(3, 3)
    editor.paintTo(9, 5)
    editor.endStroke()
    expect(tile(9, 5)).toBe('S')
    expect(tile(3, 3)).toBe('.')
    expect(editor.plan.rows.join('').split('S')).toHaveLength(2)
  })
})

describe('abonnements, chargement', () => {
  test('prévient à chaque changement réel, pas pour une case inchangée', () => {
    let calls = 0
    const unsubscribe = editor.subscribe(() => calls++)
    paint('wall', 5, 5)
    const afterPaint = calls
    expect(afterPaint).toBeGreaterThan(0)
    paint('wall', 5, 5)
    expect(calls).toBe(afterPaint)
    editor.undo()
    editor.redo()
    expect(calls).toBe(afterPaint + 2)
    unsubscribe()
    paint('wall', 6, 5)
    expect(calls).toBe(afterPaint + 2)
  })

  test('prévient aussi quand une pose est refusée (une seule fois par motif), et quand le refus s’efface', () => {
    editor.setTool('erase')
    let calls = 0
    editor.subscribe(() => calls++)
    editor.beginStroke()
    editor.paintTo(0, 4)
    expect(calls).toBe(1)
    expect(editor.lastRefusal).toBe('border')
    editor.paintTo(0, 5)
    expect(calls).toBe(1)
    editor.endStroke()
    editor.beginStroke()
    expect(editor.lastRefusal).toBeNull()
    expect(calls).toBe(2)
    editor.endStroke()
  })

  test('changer d’outil prévient, garder le même non', () => {
    let calls = 0
    editor.subscribe(() => calls++)
    editor.setTool('trap')
    editor.setTool('trap')
    expect(calls).toBe(1)
    expect(editor.tool).toBe('trap')
  })

  test('clear efface tout en un seul pas d’annulation', () => {
    paint('wall', 5, 5)
    paint('trap', 6, 6)
    paint('start', 3, 3)
    expect(editor.clear()).toBe(true)
    expect(editor.plan).toEqual(emptyCastle())
    expect(editor.cost).toBe(0)
    expect(editor.undo()).toBe(true)
    expect(tile(5, 5)).toBe('#')
    expect(tile(6, 6)).toBe('^')
    expect(tile(3, 3)).toBe('S')
    expect(editor.redo()).toBe(true)
    expect(editor.plan).toEqual(emptyCastle())
  })

  test('clear sur un château déjà vide ne fait rien, ni pas d’annulation', () => {
    expect(editor.clear()).toBe(false)
    expect(editor.canUndo).toBe(false)
  })

  test('clear est refusé pendant un geste', () => {
    editor.beginStroke()
    expect(editor.clear()).toBe(false)
    editor.endStroke()
  })

  test('load remplace le plan et vide l’historique', () => {
    paint('wall', 5, 5)
    const other = new CastleEditor()
    other.setTool('trap')
    other.paintOnce(4, 4)
    editor.load(other.plan)
    expect(tile(4, 4)).toBe('^')
    expect(tile(5, 5)).toBe('.')
    expect(editor.cost).toBe(TRAP_COST)
    expect(editor.canUndo).toBe(false)
  })

  test('reset revient au château vide', () => {
    paint('trap', 4, 4)
    editor.reset()
    expect(editor.plan).toEqual(emptyCastle())
    expect(editor.cost).toBe(0)
  })

  test('accepte un plan invalide chargé, et le dit', () => {
    const rows = emptyCastle().rows.map((r) => r.replace('S', '.'))
    editor.load({ version: 1, rows })
    expect(editor.validation.ok).toBe(false)
    expect(editor.validation.errors.map((e) => e.code)).toEqual(['start'])
    paint('start', 2, 2)
    expect(editor.validation.ok).toBe(true)
  })

  test('une autre taille de grille est gérée', () => {
    const limits = { width: 7, height: 5, budget: 10 }
    const small = new CastleEditor(emptyCastle(limits), limits)
    small.setTool('trap')
    expect(small.paintOnce(3, 2)).toBe('changed')
    expect(small.paintOnce(2, 2)).toBe('budget')
    expect(small.paintOnce(6, 2)).toBe('border')
  })
})
