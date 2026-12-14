import { beforeEach, describe, expect, test } from 'vitest'
import {
  BARRICADE_COST, CASTLE_BUDGET, CASTLE_VERSION, DEFAULT_TREASURE_CELL, DOOR_CLOSE_COST, GUARDIANS, GUARDIAN_KINDS, START_CELL, TRAPS, TRAP_KINDS,
  DEFAULT_CASTLE_LIMITS, GRAND_CASTLE_VERSION, limitsForLevel, ROOM_CASTLE_VERSION, WALL_COST, emptyCastle, emptyModularCastle, emptyRoomCastle, upgradeCastlePlan,
} from '@pylfaur/sim'
import { CastleEditor, cellsOnLine } from '../../client/src/editor/castle-editor.ts'
import type { Tool } from '../../client/src/editor/castle-editor.ts'

// Quatre salles carrées en carré dans l'angle de la grille de 4 × 3 (cases 0, 1, 4 et 5) : tout le sol reçoit un contenu. (8,3) est la porte entre la première et la deuxième salle,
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
    expect([editor.width, editor.height]).toEqual([33, 25])
    expect(editor.canUndo).toBe(false)
    expect(editor.plan).toEqual(emptyModularCastle())
    expect(editor.plan.version).toBe(CASTLE_VERSION)
    expect(tile(START_CELL.x, START_CELL.y)).toBe('S')
    expect(tile(DEFAULT_TREASURE_CELL.x, DEFAULT_TREASURE_CELL.y)).toBe('T')
  })

  test('refuse un plan de l’ancien format libre ou de mauvaise taille', () => {
    expect(() => new CastleEditor(emptyCastle())).toThrow(RangeError)
    expect(() => new CastleEditor(emptyRoomCastle())).toThrow(RangeError) // la version 4 ne s'édite plus
    expect(() => new CastleEditor({ ...emptyModularCastle(), rows: ['###'] })).toThrow(RangeError)
    expect(() => new CastleEditor({ ...emptyModularCastle(), rooms: ['square'] })).toThrow(RangeError)
    expect(() => new CastleEditor({ ...emptyModularCastle(), rooms: [...emptyModularCastle().rooms!.slice(0, 11), 'donjon'] })).toThrow(RangeError)
  })

  test('le plan renvoyé est une copie', () => {
    const plan = editor.plan
    plan.rows[3] = 'x'
    plan.rooms![0] = 'arena'
    expect(editor.plan).toEqual(emptyModularCastle())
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
  test('un mur sur un sol vaut 1 point ; la gomme le retire et rembourse', () => {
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

  test('un mur sur un sol vaut 1 point', () => {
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
    for (const [x, y] of [[0, 0], [32, 5], [4, 24], [0, 6]] as const) expect(paint('wall', x, y), `${x},${y}`).toBe('border')
    expect(editor.lastRefusal).toBe('border')
    expect(editor.cost).toBe(0)
  })

  test('hors de la grille, rien ne se passe', () => {
    expect(paint('wall', -1, 2)).toBe('outside')
    expect(paint('wall', 33, 2)).toBe('outside')
    expect(paint('wall', 2, 25)).toBe('outside')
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
    expect([editor.cost, editor.remaining]).toEqual([TRAPS.spikes.cost, CASTLE_BUDGET - TRAPS.spikes.cost])
    paint('wall', 3, 2)
    expect([editor.cost, editor.remaining]).toEqual([TRAPS.spikes.cost + WALL_COST, CASTLE_BUDGET - TRAPS.spikes.cost - WALL_COST])
  })

  test('le budget n’est jamais dépassé : la pose en trop est refusée', () => {
    editor.setTool('chief')
    expect(editor.paintOnce(12, 3)).toBe('changed') // 25
    expect(editor.paintOnce(14, 3)).toBe('changed') // 50
    editor.setTool('soldier')
    expect(editor.paintOnce(9, 1)).toBe('changed') // 60
    expect(editor.remaining).toBe(0)
    editor.setTool('wall')
    expect(editor.paintOnce(3, 2)).toBe('budget')
    expect(tile(3, 2)).toBe('.')
    expect(editor.cost).toBe(CASTLE_BUDGET)
  })

  test('on peut échanger un élément contre un moins cher quand le budget est plein', () => {
    paint('chief', 12, 3)
    paint('chief', 14, 3)
    paint('soldier', 9, 1) // 60 pile
    expect(paint('glue', 9, 1)).toBe('changed') // 10 → 3
    expect(editor.remaining).toBe(7)
    expect(paint('spikes', 10, 1)).toBe('changed') // 6
    expect(editor.remaining).toBe(1)
    expect(paint('glue', 11, 1)).toBe('budget')
  })

  test('soixante murs passent (60), le soixante et unième est refusé', () => {
    // Rangées du haut et du bas des salles : elles ne coupent aucun chemin.
    const cells = [...[1, 2, 10, 11].flatMap((y) => [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15].map((x): [number, number] => [x, y])), ...[9, 10, 11, 12, 13, 14, 15].map((x): [number, number] => [x, 4])]
    editor.setTool('wall')
    const results = cells.map(([x, y]) => editor.paintOnce(x, y))
    expect(results.slice(0, 60).every((r) => r === 'changed')).toBe(true)
    expect(results[60]).toBe('budget')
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
    expect(editor.cost).toBe(3 * WALL_COST)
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
    paint('chief', 14, 3)
    for (const x of [9, 10, 11]) paint('barricade', x, 1) // 59 points : il reste de la place pour un seul mur
    editor.setTool('wall')
    editor.beginStroke()
    for (let x = 3; x <= 8; x++) editor.paintTo(x, 2)
    editor.endStroke()
    expect(editor.cost).toBe(CASTLE_BUDGET)
    expect([3, 4, 5, 6, 7].filter((x) => tile(x, 2) === '#')).toEqual([3])
    editor.undo()
    expect(editor.cost).toBe(59)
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

  test('si le trésor était dans la salle changée, il est reposé au milieu du côté droit de la dernière salle', () => {
    paint('treasure', 12, 3) // dans la deuxième salle (case 1)
    editor.setRoom(1, 'arena')
    expect(editor.plan.rows.join('').split('T')).toHaveLength(2)
    expect(tile(15, 9)).toBe('T') // dernière salle (case 5)
    expect(editor.validation.ok).toBe(true)
    editor.undo()
    expect(tile(12, 3)).toBe('T')
  })

  test.each(['square', 'pillars', 'cross', 'chicane', 'corridors', 'arena', 'nave', 'alcoves'] as const)('château valide avec la salle « %s » partout', (id) => {
    for (const slot of [0, 1, 4, 5]) editor.setRoom(slot, id)
    expect(editor.validation.ok).toBe(true)
    expect(editor.cost).toBe(0)
  })

  test('l’outil Salle désigne la salle touchée sans rien peindre ; hors salle, rien', () => {
    expect(editor.focusSlot).toBeNull()
    expect(paint('room', 10, 8)).toBe('unchanged')
    expect(editor.focusSlot).toBe(5)
    paint('room', 8, 5) // séparation
    expect(editor.focusSlot).toBe(5)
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
    editor.focus(4)
    let calls = 0
    editor.subscribe(() => calls++)
    editor.setTool('barricade')
    expect(calls).toBe(1)
    expect(editor.focusSlot).toBeNull()
  })

  test('focus prévient seulement quand la salle désignée change', () => {
    let calls = 0
    editor.subscribe(() => calls++)
    editor.focus(4)
    editor.focus(4)
    expect(calls).toBe(1)
    editor.focus(null)
    expect(calls).toBe(2)
    editor.focus(7) // une case vide ne se désigne pas
    expect(editor.focusSlot).toBeNull()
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
    editor.focus(4)
    const other = emptyModularCastle(['arena', 'nave', null, null, 'alcoves', 'cross', ...Array<null>(10).fill(null)])
    editor.load(other)
    expect(editor.plan).toEqual(other)
    expect(editor.canUndo).toBe(false)
    expect(editor.focusSlot).toBeNull()
  })

  test('load d’un château de la version 4 est refusé aussi : il n’y a pas de conversion', () => {
    expect(editor.plan.version).not.toBe(ROOM_CASTLE_VERSION)
    expect(() => editor.load(emptyRoomCastle())).toThrow(RangeError)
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
    expect(editor.plan).toEqual(emptyModularCastle())
  })

  test('accepte un plan invalide chargé, et le dit', () => {
    const broken = emptyModularCastle()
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

  test('le plan produit est valide, en version 6, avec ses salles', () => {
    paint('fire', 12, 3)
    expect(editor.plan.version).toBe(CASTLE_VERSION)
    expect(editor.plan.version).toBe(GRAND_CASTLE_VERSION)
    expect(editor.plan.rooms).toEqual(emptyModularCastle().rooms)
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

describe('disposition modulable', () => {
  // Cases de la grille (numérotées de gauche à droite puis de haut en bas) : 0 1 2 3 / 4 5 6 7 / 8 9 10 11.
  // Neuf : la case 2 commence à (17,1), la 6 à (17,7), la 8 à (1,13), la 9 à (9,13).
  test('château neuf : repères d’ajout sur les cases vides qui touchent le château', () => {
    expect(editor.roomCount).toBe(4)
    expect(editor.maxRooms).toBe(16)
    expect(editor.addTargets).toEqual([2, 6, 8, 9])
    expect(editor.moveTargets).toEqual([])
  })

  test('ajouter une salle : elle est carrée, désignée, ouvre ses portes, garde le contenu et le coût', () => {
    paint('spikes', 12, 3)
    expect(editor.addRoom(2)).toBe(true)
    expect(editor.roomTemplates[2]).toBe('square')
    expect(editor.roomCount).toBe(5)
    expect(editor.focusSlot).toBe(2)
    expect(editor.cellInfo(20, 3)).toEqual({ kind: 'floor', slot: 2 })
    expect(editor.cellInfo(16, 3)).toEqual({ kind: 'door', slot: -1 })
    expect(tile(16, 3)).toBe('.')
    expect(tile(12, 3)).toBe('^')
    expect(editor.cost).toBe(TRAPS.spikes.cost)
    expect(editor.validation.ok).toBe(true)
    editor.undo()
    expect(editor.roomCount).toBe(4)
    expect(editor.roomTemplates[2]).toBeNull()
    expect(tile(12, 3)).toBe('^')
  })

  test('ajout refusé : case occupée, case isolée, limite du niveau', () => {
    expect(editor.addRoom(1)).toBe(false)
    expect(editor.addRoom(3)).toBe(false)
    expect(editor.lastRefusal).toBe('rooms-apart')
    expect(editor.roomCount).toBe(4)
    expect(editor.canUndo).toBe(false)
    const limited = new CastleEditor(emptyModularCastle(), { ...DEFAULT_CASTLE_LIMITS, maxRooms: 4 })
    expect(limited.addRoom(2)).toBe(false)
    expect(limited.lastRefusal).toBe('rooms-max')
    expect(limited.addTargets).toEqual([])
  })

  test('une salle ajoutée avant la première déplace le départ avec elle', () => {
    const line = new CastleEditor(emptyModularCastle([null, 'square', null, null, 'square', 'square', ...Array<null>(10).fill(null)]))
    expect(line.startCell).toEqual({ x: 9, y: 3 })
    expect(line.tileAt(9, 3)).toBe('S')
    expect(line.addRoom(0)).toBe(true)
    expect(line.startCell).toEqual({ x: 1, y: 3 })
    expect(line.tileAt(1, 3)).toBe('S')
    expect(line.tileAt(9, 3)).toBe('.')
    expect(line.plan.rows.join('').split('S')).toHaveLength(2)
    expect(line.validation.ok).toBe(true)
  })

  test('retirer une salle : son contenu et ses portes disparaissent, le trésor est reposé', () => {
    paint('spikes', 12, 3)
    expect(editor.removeRoom(5)).toBe(true) // la salle du trésor
    expect(editor.roomCount).toBe(3)
    expect(tile(12, 9)).toBe('#')
    expect(tile(12, 6)).toBe('#') // la porte vers la salle retirée est un mur
    expect(tile(7, 9)).toBe('T') // milieu du côté droit de la dernière salle restante (case 4)
    expect(tile(12, 3)).toBe('^')
    expect(editor.cost).toBe(TRAPS.spikes.cost)
    expect(editor.validation.ok).toBe(true)
    editor.undo()
    expect(editor.roomCount).toBe(4)
    expect(tile(15, 9)).toBe('T')
  })

  test('retrait refusé : deux salles au minimum, château d’un seul bloc', () => {
    const line = new CastleEditor(emptyModularCastle(['square', 'square', 'square', ...Array<null>(13).fill(null)]))
    expect(line.removeRoom(1)).toBe(false)
    expect(line.lastRefusal).toBe('rooms-cut')
    expect(line.removeRoom(2)).toBe(true)
    expect(line.removeRoom(1)).toBe(false)
    expect(line.lastRefusal).toBe('rooms-min')
    expect(line.removeRoom(5)).toBe(false) // case vide
    expect(line.roomCount).toBe(2)
  })

  test('déplacer une salle : son contenu la suit, le départ passe à la première salle', () => {
    paint('spikes', 4, 2) // dans la salle 0
    expect(editor.moveTargets).toEqual([])
    expect(editor.startMove(0)).toBe(true)
    expect(editor.movingSlot).toBe(0)
    expect(editor.moveTargets).toEqual([2, 6, 8, 9])
    expect(editor.moveRoom(0, 8)).toBe(true)
    expect(editor.movingSlot).toBeNull()
    expect(editor.roomTemplates[0]).toBeNull()
    expect(editor.roomTemplates[8]).toBe('square')
    expect(tile(4, 14)).toBe('^') // (4,2) + origine de la case 8 (1,13) - origine de la case 0 (1,1)
    expect(tile(4, 2)).toBe('#')
    expect(editor.cost).toBe(TRAPS.spikes.cost)
    expect(editor.startCell).toEqual({ x: 9, y: 3 })
    expect(tile(9, 3)).toBe('S')
    expect(editor.focusSlot).toBe(8)
    expect(editor.validation.ok).toBe(true)
    editor.undo()
    expect(editor.roomTemplates[0]).toBe('square')
    expect(tile(4, 2)).toBe('^')
    expect(tile(1, 3)).toBe('S')
  })

  test('déplacement refusé : case isolée ou château coupé en deux', () => {
    expect(editor.moveRoom(0, 3)).toBe(false)
    expect(editor.lastRefusal).toBe('rooms-apart')
    expect(editor.moveRoom(0, 1)).toBe(false) // case occupée
    const line = new CastleEditor(emptyModularCastle(['square', 'square', 'square', ...Array<null>(13).fill(null)]))
    expect(line.moveRoom(1, 4)).toBe(false) // la salle du milieu part : les deux autres se séparent
    expect(line.lastRefusal).toBe('rooms-cut')
    expect(line.roomCount).toBe(3)
  })

  test('changer le modèle d’une salle garde les autres et les portes fermées', () => {
    paint('wall', 12, 6) // porte entre les cases 1 et 5
    editor.addRoom(2)
    editor.setRoom(2, 'arena')
    expect(tile(12, 6)).toBe('#')
    expect(editor.roomTemplates[2]).toBe('arena')
  })

  test('une porte fermée par le joueur le reste quand on ajoute une salle ailleurs', () => {
    paint('wall', 8, 3)
    editor.addRoom(9)
    expect(tile(8, 3)).toBe('#')
  })

  test('outil Salle : toucher une case vide voisine ajoute une salle, en un pas d’annulation', () => {
    editor.setTool('room')
    expect(paint('room', 20, 3)).toBe('changed')
    expect(editor.roomTemplates[2]).toBe('square')
    expect(editor.focusSlot).toBe(2)
    editor.undo()
    expect(editor.roomTemplates[2]).toBeNull()
    expect(editor.canUndo).toBe(false)
  })

  test('outil Salle : une case isolée est refusée, une salle existante est désignée', () => {
    expect(paint('room', 28, 3)).toBe('rooms-apart') // case 3, loin du château
    expect(editor.lastRefusal).toBe('rooms-apart')
    expect(editor.roomCount).toBe(4)
    expect(paint('room', 12, 3)).toBe('unchanged')
    expect(editor.focusSlot).toBe(1)
  })

  test('outil Salle : glisser le doigt n’ajoute qu’une salle', () => {
    editor.setTool('room')
    editor.beginStroke()
    editor.paintTo(20, 3) // case 2 : ajoutée
    editor.paintTo(28, 3) // case 3 : touche maintenant la case 2, mais c'est le même geste
    editor.endStroke()
    expect(editor.roomCount).toBe(5)
    expect(editor.roomTemplates[3]).toBeNull()
    editor.undo()
    expect(editor.roomCount).toBe(4)
  })

  test('outil Salle en déplacement : une case valide reçoit la salle, ailleurs on annule', () => {
    editor.startMove(0)
    expect(paint('room', 28, 3)).toBe('rooms-apart') // case 3 : refusée, le déplacement reste armé ? non, il est remis à zéro
    editor.startMove(0)
    expect(paint('room', 8, 5)).toBe('unchanged') // une séparation : on annule
    expect(editor.movingSlot).toBeNull()
    editor.startMove(0)
    expect(paint('room', 4, 15)).toBe('changed') // case 8
    expect(editor.roomTemplates[8]).toBe('square')
    expect(editor.roomTemplates[0]).toBeNull()
  })

  test('changer d’outil ou annuler arrête le déplacement', () => {
    editor.startMove(0)
    editor.setTool('wall')
    expect(editor.movingSlot).toBeNull()
    editor.startMove(0)
    editor.cancelMove()
    expect(editor.movingSlot).toBeNull()
    expect(editor.tool).toBe('room')
    expect(editor.startMove(7)).toBe(false) // case vide
  })

  test('tout effacer garde la disposition des salles', () => {
    editor.addRoom(2)
    paint('spikes', 12, 3)
    expect(editor.clear()).toBe(true)
    expect(editor.roomCount).toBe(5)
    expect(editor.cost).toBe(0)
  })

  test('une case de salle vide ne se peint pas', () => {
    expect(paint('spikes', 20, 3)).toBe('fixed')
    expect(paint('erase', 20, 3)).toBe('fixed')
    expect(paint('wall', 20, 3)).toBe('unchanged') // c'est déjà un mur
    expect(editor.cost).toBe(0)
  })

  test('le trésor ne se pose pas dans la salle du départ, même après une disposition différente', () => {
    editor.removeRoom(0) // la première salle devient la case 1
    expect(paint('treasure', 12, 3)).toBe('zone')
    expect(paint('treasure', 4, 9)).toBe('changed') // case 4
  })
})

describe('limites du niveau', () => {
  test('setLimits : budget, salles et contenus suivent le niveau, et l’éditeur prévient', () => {
    let calls = 0
    editor.subscribe(() => calls++)
    editor.setLimits(limitsForLevel(1))
    expect(calls).toBe(1)
    expect([editor.budget, editor.maxRooms]).toEqual([250, 6])
    editor.setLimits(limitsForLevel(5))
    expect([editor.budget, editor.maxRooms, editor.remaining]).toEqual([450, 10, 450])
  })

  test('niveau 1 : mine, herse, gardiens avancés et lames sont verrouillés ; brasier et archer sont libres', () => {
    editor.setLimits(limitsForLevel(1))
    for (const tool of ['gate', 'chief', 'mine', 'priest', 'shield', 'darkmage', 'blade-h', 'blade-v'] as const) expect(editor.isLocked(tool), tool).toBe(true)
    for (const tool of ['barricade', 'spikes', 'glue', 'fire', 'soldier', 'bowman', 'wall', 'erase', 'treasure', 'room'] as const) expect(editor.isLocked(tool), tool).toBe(false)
  })

  test('un outil verrouillé ne pose rien : refus locked, ni coût ni pas d’annulation', () => {
    editor.setLimits(limitsForLevel(1))
    expect(paint('mine', 12, 3)).toBe('locked')
    expect(editor.lastRefusal).toBe('locked')
    expect(tile(12, 3)).toBe('.')
    expect(editor.cost).toBe(0)
    expect(editor.canUndo).toBe(false)
    expect(paint('spikes', 12, 3)).toBe('changed')
  })

  test('une fois le niveau atteint, l’outil pose', () => {
    editor.setLimits(limitsForLevel(1))
    expect(paint('chief', 12, 3)).toBe('locked')
    editor.setLimits(limitsForLevel(5))
    expect(editor.isLocked('chief')).toBe(false)
    expect(paint('chief', 12, 3)).toBe('changed')
  })

  test('sans limites de niveau (éditeur par défaut), rien n’est verrouillé', () => {
    for (const tool of ['fire', 'chief', 'blade-v'] as const) expect(editor.isLocked(tool)).toBe(false)
  })

  test('le budget du niveau 1 est de 250 : au-delà, la pose est refusée', () => {
    editor.setLimits(limitsForLevel(1))
    // 41 pointes (246 points) dans les salles du carré de départ.
    const cells = [9, 10, 11, 12, 13, 14, 15, 2, 3].flatMap((x) => [1, 2, 3, 4, 5].map((y): [number, number] => [x, y])).slice(0, 41)
    for (const [x, y] of cells) paint('spikes', x, y)
    expect(editor.cost).toBe(246)
    expect(paint('spikes', 4, 2)).toBe('budget')
    editor.setLimits(limitsForLevel(2))
    expect(paint('spikes', 4, 2)).toBe('changed')
  })

  test('nombre de salles : six au niveau 1, la septième est refusée ; huit au niveau 3', () => {
    editor.setLimits(limitsForLevel(1))
    expect(editor.addRoom(2)).toBe(true)
    expect(editor.addRoom(6)).toBe(true)
    expect(editor.addTargets).toEqual([])
    expect(editor.addRoom(8)).toBe(false)
    expect(editor.lastRefusal).toBe('rooms-max')
    editor.setLimits(limitsForLevel(3))
    expect(editor.addRoom(8)).toBe(true)
    expect(editor.addRoom(9)).toBe(true)
    expect(editor.addRoom(10)).toBe(false) // neuf salles : trop pour le niveau 3
    expect(editor.roomCount).toBe(8)
  })

  test('un plan qui dépasse un niveau est invalide, et valide au bon niveau', () => {
    editor.setLimits(limitsForLevel(5))
    for (const slot of [2, 6, 8]) editor.addRoom(slot)
    paint('blade-h', 12, 3)
    expect(editor.validation.ok).toBe(true)
    editor.setLimits(limitsForLevel(2))
    expect(editor.validation.ok).toBe(false)
    expect(editor.validation.errors.map((e) => e.code)).toEqual(['rooms']) // trop de salles : refusé avant de regarder le contenu
    editor.setLimits(limitsForLevel(3))
    expect(editor.validation.errors.map((e) => e.code)).toContain('locked') // sept salles tiennent, pas la lame
  })
})

describe('CastleEditor : château de la version 5', () => {
  test('il se charge dans la grande grille, sans rien perdre, et devient un plan de la version 6', () => {
    const old = emptyModularCastle(['square', 'square', null, null, 'square', 'square', ...Array<null>(6).fill(null)])
    old.rows[3] = `${old.rows[3]!.slice(0, 4)}^${old.rows[3]!.slice(5)}`
    const loaded = new CastleEditor(old)
    expect(loaded.plan).toEqual(upgradeCastlePlan(old))
    expect(loaded.tileAt(4, 3)).toBe('^')
    expect(loaded.height).toBe(25)
  })
})
