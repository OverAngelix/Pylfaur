import { beforeEach, describe, expect, test } from 'vitest'
import {
  BARRICADE_COST, CASTLE_BUDGET, CASTLE_VERSION, DEFAULT_TREASURE_CELL, DOOR_CLOSE_COST, GUARDIANS, GUARDIAN_KINDS, START_CELL, TRAPS, TRAP_KINDS,
  WALL_COST, emptyCastle, emptyRoomCastle,
} from '@castle-raid/sim'
import { CastleEditor, cellsOnLine } from '../../client/src/editor/castle-editor.ts'
import type { Tool } from '../../client/src/editor/castle-editor.ts'

// Quatre salles carrées : tout le sol reçoit un contenu. (8,3) est la porte entre la première et la deuxième salle,
// (8,5) un mur de séparation, (1,3) le départ.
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
  test('château neuf : quatre salles carrées, valide, gratuit, départ et trésor en place', () => {
    expect(editor.validation.ok).toBe(true)
    expect(editor.cost).toBe(0)
    expect(editor.budget).toBe(CASTLE_BUDGET)
    expect(editor.remaining).toBe(CASTLE_BUDGET)
    expect([editor.width, editor.height]).toEqual([17, 13])
    expect(editor.canUndo).toBe(false)
    expect(editor.plan).toEqual(emptyRoomCastle())
    expect(editor.plan.version).toBe(CASTLE_VERSION)
    expect(tile(START_CELL.x, START_CELL.y)).toBe('S')
    expect(tile(DEFAULT_TREASURE_CELL.x, DEFAULT_TREASURE_CELL.y)).toBe('T')
  })

  test('refuse un plan de l’ancien format libre ou de mauvaise taille', () => {
    expect(() => new CastleEditor(emptyCastle())).toThrow(RangeError)
    expect(() => new CastleEditor({ ...emptyRoomCastle(), rows: ['###'] })).toThrow(RangeError)
    expect(() => new CastleEditor({ ...emptyRoomCastle(), rooms: ['square'] })).toThrow(RangeError)
    expect(() => new CastleEditor({ ...emptyRoomCastle(), rooms: ['square', 'square', 'square', 'donjon'] })).toThrow(RangeError)
  })

  test('le plan renvoyé est une copie', () => {
    const plan = editor.plan
    plan.rows[3] = 'x'
    plan.rooms![0] = 'arena'
    expect(editor.plan).toEqual(emptyRoomCastle())
  })

  test('cellInfo décrit chaque case : sol, porte, mur', () => {
    expect(editor.cellInfo(1, 1)).toEqual({ kind: 'floor', slot: 0 })
    expect(editor.cellInfo(3, 2)).toEqual({ kind: 'floor', slot: 0 })
    expect(editor.cellInfo(8, 3)).toEqual({ kind: 'door', slot: -1 })
    expect(editor.cellInfo(8, 5)).toEqual({ kind: 'wall', slot: -1 })
    expect(editor.cellInfo(0, 0)?.kind).toBe('border')
    expect(editor.cellInfo(40, 40)).toBeNull()
  })
})

describe('murs payants', () => {
  test('un mur sur un sol vaut 3 points ; la gomme le retire et rembourse', () => {
    expect(paint('wall', 3, 2)).toBe('changed')
    expect(tile(3, 2)).toBe('#')
    expect(editor.cost).toBe(WALL_COST)
    expect(paint('erase', 3, 2)).toBe('changed')
    expect(tile(3, 2)).toBe('.')
    expect(editor.cost).toBe(0)
  })

  test('fermer une porte vaut 10 points, la rouvrir rembourse', () => {
    expect(paint('wall', 8, 3)).toBe('changed')
    expect(editor.cost).toBe(DOOR_CLOSE_COST)
    expect(editor.validation.ok).toBe(true) // une autre porte mène encore au trésor
    paint('erase', 8, 3)
    expect(editor.cost).toBe(0)
    expect(tile(8, 3)).toBe('.')
  })

  test('un mur sur un sol vaut 3 points', () => {
    paint('wall', 1, 1)
    expect(editor.cost).toBe(WALL_COST)
  })

  test('les murs des salles et les séparations ne se retirent pas', () => {
    expect(paint('erase', 8, 5)).toBe('fixed')
    expect(paint('spikes', 8, 5)).toBe('fixed')
    expect(tile(8, 5)).toBe('#')
    expect(editor.lastRefusal).toBe('fixed')
    expect(paint('wall', 8, 5)).toBe('unchanged') // déjà un mur : rien à faire, rien à payer
    expect(editor.cost).toBe(0)
  })

  test('un pilier d’un modèle ne se retire pas', () => {
    editor.setRoom(0, 'pillars')
    expect(paint('erase', 2, 2)).toBe('fixed')
    expect(tile(2, 2)).toBe('#')
  })

  test('le contour est intouchable', () => {
    for (const [x, y] of [[0, 0], [16, 5], [4, 12], [0, 6]] as const) expect(paint('wall', x, y), `${x},${y}`).toBe('border')
    expect(editor.lastRefusal).toBe('border')
    expect(editor.cost).toBe(0)
  })

  test('hors de la grille, rien ne se passe', () => {
    expect(paint('wall', -1, 2)).toBe('outside')
    expect(paint('wall', 17, 2)).toBe('outside')
    expect(paint('wall', 2, 13)).toBe('outside')
  })

  test('murer le chemin le rend invalide, l’effacer le répare', () => {
    editor.setTool('wall')
    editor.paintOnce(8, 3)
    editor.paintOnce(4, 6)
    expect(editor.validation.ok).toBe(false)
    expect(editor.validation.errors.map((e) => e.code)).toEqual(['no-path'])
    paint('erase', 4, 6)
    expect(editor.validation.ok).toBe(true)
  })
})

describe('pose libre', () => {
  test('pièges, gardiens et barricades se posent sur n’importe quel sol', () => {
    expect(paint('barricade', 1, 1)).toBe('changed')
    expect(tile(1, 1)).toBe('B')
    expect(paint('spikes', 2, 1)).toBe('changed')
    expect(paint('soldier', 12, 3)).toBe('changed')
    expect(paint('mine', 3, 2)).toBe('changed') // un sol ordinaire, sans repère
    expect(tile(3, 2)).toBe('X')
  })

  test.each([['barricade'], ['spikes'], ['mine'], ['soldier'], ['chief']] as const)('%s : refusé sur une porte', (tool) => {
    expect(paint(tool, 8, 3)).toBe('floor')
    expect(editor.lastRefusal).toBe('floor')
    expect(tile(8, 3)).toBe('.')
    expect(editor.cost).toBe(0)
  })

  test('on peut remplacer un mur ajouté par un contenu : le coût suit', () => {
    paint('wall', 1, 1)
    expect(editor.cost).toBe(WALL_COST)
    paint('barricade', 1, 1)
    expect(editor.cost).toBe(BARRICADE_COST)
  })

  test('repeindre la même case ne change rien et ne crée pas de pas d’annulation', () => {
    paint('spikes', 1, 1)
    editor.undo()
    paint('spikes', 1, 1)
    const before = editor.canUndo
    expect(paint('spikes', 1, 1)).toBe('unchanged')
    expect(editor.canUndo).toBe(before)
  })
})

describe('départ et trésor', () => {
  test('le départ est fixe : aucun outil ne le recouvre', () => {
    for (const tool of ['wall', 'barricade', 'erase', 'treasure', 'spikes'] as const) {
      expect(paint(tool, START_CELL.x, START_CELL.y), tool).toBe('protected')
    }
    expect(tile(START_CELL.x, START_CELL.y)).toBe('S')
    expect(editor.lastRefusal).toBe('protected')
  })

  test('le trésor ne s’écrase pas avec les autres outils', () => {
    for (const tool of ['wall', 'barricade', 'erase'] as const) expect(paint(tool, 15, 9), tool).toBe('protected')
    expect(tile(15, 9)).toBe('T')
  })

  test('l’outil trésor le déplace dans une autre salle ; l’ancienne case redevient du sol', () => {
    expect(paint('treasure', 12, 3)).toBe('changed') // deuxième salle
    expect(tile(12, 3)).toBe('T')
    expect(tile(15, 9)).toBe('.')
    expect(editor.plan.rows.join('').split('T')).toHaveLength(2)
    expect(paint('treasure', 4, 9)).toBe('changed') // troisième salle
    expect(editor.validation.ok).toBe(true)
  })

  test('le trésor ne se pose ni dans la première salle, ni sur une porte, ni sur un mur', () => {
    expect(paint('treasure', 3, 3)).toBe('zone')
    expect(paint('treasure', 8, 3)).toBe('zone')
    expect(paint('treasure', 8, 5)).toBe('fixed')
    expect(tile(15, 9)).toBe('T')
  })

  test('le trésor peut remplacer un mur ajouté ou un contenu, et ne coûte rien', () => {
    paint('wall', 12, 3)
    paint('treasure', 12, 3)
    expect(tile(12, 3)).toBe('T')
    expect(editor.cost).toBe(0)
    paint('barricade', 14, 5)
    paint('treasure', 14, 5)
    expect(editor.cost).toBe(0)
  })

  test('les gestes de trésor ne parcourent pas les cases intermédiaires', () => {
    editor.setTool('treasure')
    editor.beginStroke()
    editor.paintTo(10, 3)
    editor.paintTo(12, 9)
    editor.endStroke()
    expect(tile(12, 9)).toBe('T')
    expect(tile(10, 3)).toBe('.')
    expect(editor.plan.rows.join('').split('T')).toHaveLength(2)
  })

  test('annuler le déplacement du trésor le remet en place', () => {
    paint('treasure', 12, 3)
    editor.undo()
    expect(tile(15, 9)).toBe('T')
    expect(tile(12, 3)).toBe('.')
  })
})

describe('budget en direct', () => {
  test('le coût et le reste suivent chaque pose', () => {
    paint('spikes', 1, 1)
    expect([editor.cost, editor.remaining]).toEqual([10, CASTLE_BUDGET - 10])
    paint('wall', 3, 2)
    expect([editor.cost, editor.remaining]).toEqual([13, CASTLE_BUDGET - 13])
  })

  test('le budget n’est jamais dépassé : la pose en trop est refusée', () => {
    editor.setTool('chief')
    expect(editor.paintOnce(12, 3)).toBe('changed') // 40
    editor.setTool('shield')
    expect(editor.paintOnce(9, 1)).toBe('changed') // 60
    expect(editor.remaining).toBe(0)
    editor.setTool('wall')
    expect(editor.paintOnce(3, 2)).toBe('budget')
    expect(tile(3, 2)).toBe('.')
    expect(editor.cost).toBe(CASTLE_BUDGET)
  })

  test('on peut échanger un élément contre un moins cher quand le budget est plein', () => {
    paint('chief', 12, 3)
    paint('shield', 9, 1)
    expect(paint('soldier', 9, 1)).toBe('changed') // 20 → 15
    expect(editor.remaining).toBe(5)
    expect(paint('barricade', 10, 1)).toBe('changed') // 5 pile
    expect(editor.remaining).toBe(0)
  })

  test('vingt murs passent (60), le vingt et unième est refusé', () => {
    const cells: [number, number][] = []
    for (let x = 9; x <= 15; x++) cells.push([x, 1], [x, 11])
    for (let x = 1; x <= 7; x++) cells.push([x, 11])
    editor.setTool('wall')
    const results = cells.map(([x, y]) => editor.paintOnce(x, y))
    expect(results.slice(0, 20).every((r) => r === 'changed')).toBe(true)
    expect(results[20]).toBe('budget')
    expect(editor.cost).toBe(CASTLE_BUDGET)
    expect(editor.validation.ok).toBe(true)
  })
})

describe('gestes et historique', () => {
  test('un geste entier est un seul pas d’annulation', () => {
    editor.setTool('wall')
    editor.beginStroke()
    for (const x of [3, 4, 5]) editor.paintTo(x, 2)
    editor.endStroke()
    expect(editor.cost).toBe(9)
    expect(editor.undo()).toBe(true)
    expect(editor.cost).toBe(0)
    expect(editor.canUndo).toBe(false)
    expect(editor.canRedo).toBe(true)
  })

  test('annuler puis refaire', () => {
    paint('wall', 3, 2)
    editor.undo()
    expect(tile(3, 2)).toBe('.')
    expect(editor.redo()).toBe(true)
    expect(tile(3, 2)).toBe('#')
  })

  test('une nouvelle modification efface les pas à refaire', () => {
    paint('wall', 3, 2)
    editor.undo()
    paint('wall', 4, 2)
    expect(editor.canRedo).toBe(false)
  })

  test('annuler ne fait rien sans historique, et pendant un geste', () => {
    expect(editor.undo()).toBe(false)
    expect(editor.redo()).toBe(false)
    paint('wall', 3, 2)
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(4, 2)
    expect(editor.undo()).toBe(false)
    expect(editor.redo()).toBe(false)
    expect(editor.canUndo).toBe(true)
    editor.endStroke()
  })

  test('terminer un geste qui a modifié le château prévient ; un geste sans effet ne prévient pas', () => {
    let calls = 0
    editor.subscribe(() => calls++)
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(3, 2)
    const during = calls
    editor.endStroke()
    expect(calls).toBeGreaterThan(during)
    const before = calls
    editor.beginStroke()
    editor.paintTo(3, 2) // déjà un mur
    editor.endStroke()
    expect(calls).toBe(before)
  })

  test('abandonner un geste défait ce qu’il a peint, sans pas d’annulation', () => {
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(3, 2)
    editor.paintTo(5, 2)
    editor.cancelStroke()
    expect(editor.cost).toBe(0)
    expect(editor.canUndo).toBe(false)
    expect(editor.painting).toBe(false)
  })

  test('l’historique est limité à 100 pas', () => {
    for (let i = 0; i < 120; i++) paint(i % 2 === 0 ? 'wall' : 'erase', 3, 2)
    let steps = 0
    while (editor.undo()) steps++
    expect(steps).toBe(100)
  })

  test('peindre sans geste en cours est une erreur de programmation', () => {
    expect(() => editor.paintTo(3, 2)).toThrow()
  })

  test('un geste partiellement refusé par le budget garde ce qui a pu être posé, en un seul pas', () => {
    paint('chief', 12, 3)
    paint('soldier', 9, 1)
    editor.setTool('wall')
    editor.beginStroke()
    for (let x = 3; x <= 8; x++) editor.paintTo(x, 2)
    editor.endStroke()
    expect(editor.remaining).toBeGreaterThanOrEqual(0)
    expect(editor.remaining).toBeLessThan(WALL_COST)
    editor.undo()
    expect(editor.cost).toBe(55)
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
    for (const [a, b] of [[{ x: 1, y: 1 }, { x: 15, y: 11 }], [{ x: 15, y: 1 }, { x: 2, y: 11 }], [{ x: 5, y: 7 }, { x: 6, y: 1 }]] as const) {
      const cells = cellsOnLine(a, b)
      for (let i = 1; i < cells.length; i++) {
        expect(Math.abs((cells[i] as { x: number }).x - (cells[i - 1] as { x: number }).x)).toBeLessThanOrEqual(1)
        expect(Math.abs((cells[i] as { y: number }).y - (cells[i - 1] as { y: number }).y)).toBeLessThanOrEqual(1)
      }
    }
  })

  test('un doigt qui saute de la case 3 à la case 7 pose toute la ligne de murs', () => {
    editor.setTool('wall')
    editor.beginStroke()
    editor.paintTo(3, 2)
    editor.paintTo(7, 2)
    editor.endStroke()
    for (let x = 3; x <= 7; x++) expect(tile(x, 2)).toBe('#')
    expect(editor.cost).toBe(5 * WALL_COST)
  })

  test('une ligne de pièges couvre tout le sol traversé', () => {
    editor.setTool('spikes')
    editor.beginStroke()
    editor.paintTo(1, 1)
    editor.paintTo(5, 1)
    editor.endStroke()
    expect([1, 2, 3, 4, 5, 6].map((x) => tile(x, 1))).toEqual(['^', '^', '^', '^', '^', '.'])
    expect(editor.cost).toBe(5 * TRAPS.spikes.cost)
  })
})

describe('salles', () => {
  test('changer le modèle d’une salle efface son contenu et ses murs ajoutés, en un pas d’annulation', () => {
    paint('spikes', 1, 1)
    paint('wall', 3, 2)
    paint('spikes', 12, 3) // autre salle : intacte
    expect(editor.setRoom(0, 'pillars')).toBe(true)
    expect(editor.roomTemplates[0]).toBe('pillars')
    expect(tile(1, 1)).toBe('.')
    expect(tile(3, 2)).toBe('.')
    expect(tile(2, 2)).toBe('#') // un pilier
    expect(tile(12, 3)).toBe('^')
    expect(editor.cost).toBe(TRAPS.spikes.cost)
    expect(tile(START_CELL.x, START_CELL.y)).toBe('S')
    expect(editor.validation.ok).toBe(true)
    editor.undo()
    expect(editor.roomTemplates[0]).toBe('square')
    expect(tile(1, 1)).toBe('^')
    expect(tile(3, 2)).toBe('#')
  })

  test('les portes gardent leur état quand on change une salle voisine', () => {
    paint('wall', 8, 3)
    editor.setRoom(1, 'cross')
    expect(tile(8, 3)).toBe('#')
  })

  test('un même modèle, un modèle inconnu ou un geste en cours : rien', () => {
    expect(editor.setRoom(0, 'square')).toBe(false)
    expect(editor.setRoom(0, 'donjon' as never)).toBe(false)
    expect(editor.setRoom(7, 'arena')).toBe(false)
    editor.setTool('wall')
    editor.beginStroke()
    expect(editor.setRoom(0, 'arena')).toBe(false)
    editor.endStroke()
    expect(editor.canUndo).toBe(false)
  })

  test('si le trésor était dans la salle changée, il est reposé dans une autre', () => {
    editor.setRoom(3, 'arena')
    expect(editor.plan.rows.join('').split('T')).toHaveLength(2)
    expect(tile(7, 9)).toBe('T') // milieu du côté droit de la troisième salle
    expect(editor.validation.ok).toBe(true)
    editor.undo()
    expect(tile(15, 9)).toBe('T')
  })

  test.each(['square', 'pillars', 'cross', 'chicane', 'corridors', 'arena', 'nave', 'alcoves'] as const)('château valide avec la salle « %s » partout', (id) => {
    for (let slot = 0; slot < 4; slot++) editor.setRoom(slot, id)
    expect(editor.validation.ok).toBe(true)
    expect(editor.cost).toBe(0)
  })

  test('l’outil Salle désigne la salle touchée sans rien peindre ; hors salle, rien', () => {
    expect(editor.focusSlot).toBeNull()
    expect(paint('room', 10, 8)).toBe('unchanged')
    expect(editor.focusSlot).toBe(3)
    paint('room', 8, 5) // séparation
    expect(editor.focusSlot).toBe(3)
    paint('room', 2, 2)
    expect(editor.focusSlot).toBe(0)
    expect(editor.canUndo).toBe(false)
    expect(editor.cost).toBe(0)
  })

  test('changer d’outil retire la salle désignée, garder l’outil Salle la conserve', () => {
    editor.setTool('room')
    editor.focus(1)
    editor.setTool('room')
    expect(editor.focusSlot).toBe(1)
    editor.setTool('wall')
    expect(editor.focusSlot).toBeNull()
    editor.setTool('room')
    expect(editor.focusSlot).toBeNull()
  })

  test('changer d’outil avec une salle désignée ne prévient qu’une fois', () => {
    editor.setTool('room')
    editor.focus(2)
    let calls = 0
    editor.subscribe(() => calls++)
    editor.setTool('barricade')
    expect(calls).toBe(1)
    expect(editor.focusSlot).toBeNull()
  })

  test('focus prévient seulement quand la salle désignée change', () => {
    let calls = 0
    editor.subscribe(() => calls++)
    editor.focus(2)
    editor.focus(2)
    expect(calls).toBe(1)
    editor.focus(null)
    expect(calls).toBe(2)
  })
})

describe('abonnements, chargement', () => {
  test('prévient à chaque changement réel, pas pour une case inchangée', () => {
    let calls = 0
    editor.subscribe(() => calls++)
    paint('wall', 3, 2)
    const after = calls
    expect(after).toBeGreaterThan(0)
    paint('wall', 3, 2)
    expect(calls).toBe(after)
  })

  test('prévient aussi quand une pose est refusée (une seule fois par motif), et quand le refus s’efface', () => {
    const seen: (string | null)[] = []
    editor.subscribe(() => seen.push(editor.lastRefusal))
    editor.setTool('spikes')
    editor.beginStroke()
    editor.paintTo(8, 3)
    editor.paintTo(8, 3)
    editor.endStroke()
    expect(seen.filter((r) => r === 'floor')).toHaveLength(1)
    editor.beginStroke()
    expect(editor.lastRefusal).toBeNull()
    editor.endStroke()
  })

  test('changer d’outil prévient, garder le même non', () => {
    let calls = 0
    editor.subscribe(() => calls++)
    editor.setTool('wall')
    expect(calls).toBe(0)
    editor.setTool('spikes')
    expect(calls).toBe(1)
  })

  test('clear efface murs, pièges, gardiens et barricades mais garde les modèles de salle, en un seul pas', () => {
    editor.setRoom(1, 'chicane')
    paint('spikes', 1, 1)
    paint('wall', 3, 2)
    paint('treasure', 12, 3)
    expect(editor.clear()).toBe(true)
    expect(editor.roomTemplates[1]).toBe('chicane')
    expect(editor.cost).toBe(0)
    expect(tile(15, 9)).toBe('T')
    editor.undo()
    expect(tile(1, 1)).toBe('^')
    expect(tile(12, 3)).toBe('T')
  })

  test('clear sur un château déjà neuf ne fait rien, ni pas d’annulation ; refusé pendant un geste', () => {
    expect(editor.clear()).toBe(false)
    expect(editor.canUndo).toBe(false)
    editor.setTool('wall')
    editor.beginStroke()
    expect(editor.clear()).toBe(false)
    editor.endStroke()
  })

  test('load remplace le plan et vide l’historique', () => {
    paint('wall', 3, 2)
    editor.focus(2)
    const other = emptyRoomCastle(['arena', 'nave', 'alcoves', 'cross'])
    editor.load(other)
    expect(editor.plan).toEqual(other)
    expect(editor.canUndo).toBe(false)
    expect(editor.focusSlot).toBeNull()
  })

  test('load d’un ancien château libre est refusé (RangeError) et ne change rien', () => {
    paint('wall', 3, 2)
    expect(() => editor.load(emptyCastle())).toThrow(RangeError)
    expect(tile(3, 2)).toBe('#')
  })

  test('reset revient au château neuf', () => {
    editor.setRoom(0, 'arena')
    paint('wall', 3, 2)
    editor.reset()
    expect(editor.plan).toEqual(emptyRoomCastle())
  })

  test('accepte un plan invalide chargé, et le dit', () => {
    const broken = emptyRoomCastle()
    broken.rows[9] = broken.rows[9]!.replace('T', '.')
    editor.load(broken)
    expect(editor.validation.ok).toBe(false)
    expect(editor.validation.errors.map((e) => e.code)).toContain('treasure')
  })
})

describe('les sept pièges', () => {
  const chars = ['^', 'F', 'G', 'H', 'W', 'V', 'X']

  test.each(TRAP_KINDS.map((k, i) => [k, chars[i]!, TRAPS[k].cost] as const))('%s : pose le caractère « %s » et consomme %i points', (kind, char, cost) => {
    expect(paint(kind, 12, 3)).toBe('changed')
    expect(tile(12, 3)).toBe(char)
    expect(editor.cost).toBe(cost)
    expect(editor.remaining).toBe(CASTLE_BUDGET - cost)
    expect(editor.validation.ok).toBe(true)
  })

  test('un type remplace l’autre sur une case, et le coût suit', () => {
    paint('fire', 12, 3)
    paint('glue', 12, 3)
    expect(editor.cost).toBe(TRAPS.glue.cost)
  })

  test('chaque outil de piège s’efface à la gomme', () => {
    for (const kind of TRAP_KINDS) {
      paint(kind, 12, 3)
      paint('erase', 12, 3)
      expect(tile(12, 3), kind).toBe('.')
      expect(editor.cost).toBe(0)
    }
  })

  test('le plan produit est valide, en version 4, avec ses salles', () => {
    paint('fire', 12, 3)
    expect(editor.plan.version).toBe(CASTLE_VERSION)
    expect(editor.plan.rooms).toEqual(['square', 'square', 'square', 'square'])
  })
})

describe('les cinq gardiens', () => {
  test.each(GUARDIAN_KINDS.map((k) => [k, GUARDIANS[k].char, GUARDIANS[k].cost] as const))('%s : pose le chiffre « %s » et consomme %i points', (kind, char, cost) => {
    expect(paint(kind, 12, 3)).toBe('changed')
    expect(tile(12, 3)).toBe(char)
    expect(editor.cost).toBe(cost)
    expect(editor.validation.ok).toBe(true)
  })

  test('remplacer un gardien par un autre ne compte que la différence de prix', () => {
    paint('chief', 12, 3)
    paint('soldier', 12, 3)
    expect(editor.cost).toBe(GUARDIANS.soldier.cost)
  })

  test('un gardien posé près du départ rend le château invalide, avec le motif', () => {
    paint('soldier', 1, 1)
    expect(editor.validation.errors.map((x) => x.code)).toEqual(['guardian-near-start'])
    editor.undo()
    expect(editor.validation.ok).toBe(true)
  })
})
