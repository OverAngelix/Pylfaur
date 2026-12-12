import { beforeEach, describe, expect, test } from 'vitest'
import { BARRICADE_COST, CASTLE_BUDGET, DOOR_CLOSE_COST, GUARDIANS, emptyModularCastle, limitsForLevel, GUARDIAN_KINDS, ROOM_TEMPLATE_IDS, TRAPS, TRAP_COST, TRAP_KINDS, WALL_COST } from '@castle-raid/sim'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import type { Tool } from '../../client/src/editor/castle-editor.ts'
import { REFUSAL_MESSAGES, ROOM_CHOICES, TOOL_LIST, readEditorState, slotName } from '../../client/src/editor/editor-ui-state.ts'

let editor: CastleEditor
beforeEach(() => {
  editor = new CastleEditor()
})

describe('TOOL_LIST', () => {
  test('propose les dix-huit outils (cinq de base, sept pièges, six gardiens), une fois chacun, avec leurs coûts réels', () => {
    const tools = TOOL_LIST.map((t) => t.tool)
    expect(new Set(tools)).toEqual(new Set<Tool>(['room', 'wall', 'barricade', 'treasure', 'erase', 'spikes', 'fire', 'glue', 'gate', 'blade-h', 'blade-v', 'mine', 'soldier', 'bowman', 'priest', 'shield', 'chief', 'darkmage']))
    expect(tools).toHaveLength(18)
    for (const kind of GUARDIAN_KINDS) expect(TOOL_LIST.find((t) => t.tool === kind)?.cost, kind).toBe(GUARDIANS[kind].cost)
    expect(TOOL_LIST.filter((t) => t.group === 'guardian').map((t) => t.tool)).toEqual([...GUARDIAN_KINDS])
    expect(TOOL_LIST.find((t) => t.tool === 'spikes')?.cost).toBe(TRAP_COST)
    for (const kind of TRAP_KINDS) expect(TOOL_LIST.find((t) => t.tool === kind)?.cost, kind).toBe(TRAPS[kind].cost)
    expect(TOOL_LIST.filter((t) => t.group === 'trap').map((t) => t.tool)).toEqual([...TRAP_KINDS])
    expect(TOOL_LIST.filter((t) => t.group === 'base')).toHaveLength(5)
    expect(TOOL_LIST.find((t) => t.tool === 'barricade')?.cost).toBe(BARRICADE_COST)
    expect(TOOL_LIST.find((t) => t.tool === 'wall')?.cost).toBe(WALL_COST)
    expect(TOOL_LIST.find((t) => t.tool === 'room')?.cost).toBe(0)
    expect(TOOL_LIST.find((t) => t.tool === 'wall')?.hint).toContain(String(DOOR_CLOSE_COST))
  })

  test('chaque outil a un nom et une aide en français', () => {
    for (const info of TOOL_LIST) {
      expect(info.label.length).toBeGreaterThan(2)
      expect(info.hint.length).toBeGreaterThan(5)
    }
  })
})

describe('readEditorState', () => {
  test('château vide : valide, budget entier, rien à annuler', () => {
    expect(readEditorState(editor)).toEqual({
      tool: 'wall', cost: 0, budget: CASTLE_BUDGET, remaining: CASTLE_BUDGET,
      valid: true, errors: [], canUndo: false, canRedo: false, refusal: null,
      rooms: emptyModularCastle().rooms, roomCount: 4, maxRooms: 12, freeCells: [34, 35, 0, 0, 35, 34, 0, 0, 0, 0, 0, 0], focusSlot: null,
      canRemoveFocus: false, movingSlot: null, lockedTools: [],
    })
  })

  test('suit l’outil, le coût et l’historique', () => {
    editor.setTool('spikes')
    editor.paintOnce(4, 3)
    editor.undo()
    const state = readEditorState(editor)
    expect(state.tool).toBe('spikes')
    expect(state.cost).toBe(0)
    expect(state.canUndo).toBe(false)
    expect(state.canRedo).toBe(true)
  })

  test('donne les messages d’invalidité en français', () => {
    editor.setTool('wall')
    editor.paintOnce(8, 3)
    editor.paintOnce(4, 6)
    const state = readEditorState(editor)
    expect(state.valid).toBe(false)
    expect(state.errors).toEqual(['Aucun chemin ne mène du départ au trésor.'])
  })

  test.each([
    ['border', (e: CastleEditor) => { e.setTool('wall'); e.paintOnce(0, 4) }],
    ['protected', (e: CastleEditor) => { e.setTool('wall'); e.paintOnce(1, 3) }],
    ['budget', (e: CastleEditor) => { e.setTool('chief'); e.paintOnce(12, 3); e.paintOnce(14, 3); e.setTool('soldier'); e.paintOnce(9, 1); e.setTool('wall'); e.paintOnce(3, 2) }],
    ['fixed', (e: CastleEditor) => { e.setTool('erase'); e.paintOnce(8, 5) }],
    ['floor', (e: CastleEditor) => { e.setTool('spikes'); e.paintOnce(8, 3) }],
    ['zone', (e: CastleEditor) => { e.setTool('treasure'); e.paintOnce(3, 3) }],
  ] as const)('message de refus : %s', (code, act) => {
    act(editor)
    expect(readEditorState(editor).refusal).toBe(REFUSAL_MESSAGES[code])
    expect(REFUSAL_MESSAGES[code].length).toBeGreaterThan(10)
  })

  test('le message de refus disparaît au geste suivant', () => {
    editor.setTool('wall')
    editor.paintOnce(0, 4)
    expect(readEditorState(editor).refusal).not.toBeNull()
    editor.paintOnce(5, 5)
    expect(readEditorState(editor).refusal).toBeNull()
  })
})

describe('outils verrouillés dans l’état', () => {
  test('aucun sans limites de niveau ; au niveau 1, les contenus avancés ; le message de refus existe', () => {
    expect(readEditorState(editor).lockedTools).toEqual([])
    editor.setLimits(limitsForLevel(1))
    const locked = readEditorState(editor).lockedTools
    expect(locked).toContain('fire')
    expect(locked).toContain('chief')
    expect(locked).not.toContain('spikes')
    expect(locked).not.toContain('barricade')
    editor.setTool('fire')
    editor.paintOnce(12, 3)
    expect(readEditorState(editor).refusal).toBe(REFUSAL_MESSAGES.locked)
  })

  test('chaque outil connaît son niveau de déblocage (1 pour les outils de base)', () => {
    for (const info of TOOL_LIST) expect(info.unlockLevel, info.tool).toBeGreaterThanOrEqual(1)
    expect(TOOL_LIST.find((t) => t.tool === 'chief')?.unlockLevel).toBe(8)
    expect(TOOL_LIST.find((t) => t.tool === 'fire')?.unlockLevel).toBe(2)
    expect(TOOL_LIST.find((t) => t.tool === 'wall')?.unlockLevel).toBe(1)
  })
})

describe('salles dans l’état', () => {
  test('les salles, leur nombre, la salle désignée et le déplacement suivent l’éditeur', () => {
    editor.setRoom(4, 'arena')
    editor.setTool('room')
    editor.focus(4)
    const state = readEditorState(editor)
    expect(state.rooms).toEqual(['square', 'square', null, null, 'arena', 'square', null, null, null, null, null, null])
    expect([state.roomCount, state.maxRooms]).toEqual([4, 12])
    expect(state.focusSlot).toBe(4)
    expect(state.canRemoveFocus).toBe(true)
    expect(state.movingSlot).toBeNull()
    editor.startMove(4)
    expect(readEditorState(editor).movingSlot).toBe(4)
  })

  test('les cases libres suivent le contenu et les salles ajoutées', () => {
    editor.addRoom(2)
    editor.setTool('spikes')
    editor.paintOnce(20, 3)
    expect(readEditorState(editor).freeCells).toEqual([34, 35, 34, 0, 35, 34, 0, 0, 0, 0, 0, 0])
  })

  test('on ne peut pas retirer la salle désignée quand il n’en reste que deux', () => {
    const two = new CastleEditor(emptyModularCastle(['square', 'square', ...Array<null>(10).fill(null)]))
    two.focus(0)
    expect(readEditorState(two).canRemoveFocus).toBe(false)
  })

  test('huit modèles proposés, avec nom et nombre de cases de sol ; les cases se nomment par colonne et ligne', () => {
    expect(ROOM_CHOICES.map((c) => c.id)).toEqual([...ROOM_TEMPLATE_IDS])
    expect(ROOM_CHOICES.every((c) => c.label.length > 2 && c.cells >= 20)).toBe(true)
    expect(slotName(0)).toBe('colonne 1, ligne 1')
    expect(slotName(11)).toBe('colonne 4, ligne 3')
  })
})
