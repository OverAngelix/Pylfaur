import { beforeEach, describe, expect, test } from 'vitest'
import { BARRICADE_COST, CASTLE_BUDGET, GUARDIANS, GUARDIAN_KINDS, TRAPS, TRAP_COST, TRAP_KINDS } from '@castle-raid/sim'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import type { Tool } from '../../client/src/editor/castle-editor.ts'
import { REFUSAL_MESSAGES, TOOL_LIST, readEditorState } from '../../client/src/editor/editor-ui-state.ts'

let editor: CastleEditor
beforeEach(() => {
  editor = new CastleEditor()
})

describe('TOOL_LIST', () => {
  test('propose les dix-sept outils (cinq de base, sept pièges, cinq gardiens), une fois chacun, avec leurs coûts réels', () => {
    const tools = TOOL_LIST.map((t) => t.tool)
    expect(new Set(tools)).toEqual(new Set<Tool>(['wall', 'barricade', 'start', 'treasure', 'erase', 'spikes', 'fire', 'glue', 'gate', 'blade-h', 'blade-v', 'mine', 'soldier', 'bowman', 'priest', 'shield', 'chief']))
    expect(tools).toHaveLength(17)
    for (const kind of GUARDIAN_KINDS) expect(TOOL_LIST.find((t) => t.tool === kind)?.cost, kind).toBe(GUARDIANS[kind].cost)
    expect(TOOL_LIST.filter((t) => t.group === 'guardian').map((t) => t.tool)).toEqual([...GUARDIAN_KINDS])
    expect(TOOL_LIST.find((t) => t.tool === 'spikes')?.cost).toBe(TRAP_COST)
    for (const kind of TRAP_KINDS) expect(TOOL_LIST.find((t) => t.tool === kind)?.cost, kind).toBe(TRAPS[kind].cost)
    expect(TOOL_LIST.filter((t) => t.group === 'trap').map((t) => t.tool)).toEqual([...TRAP_KINDS])
    expect(TOOL_LIST.filter((t) => t.group === 'base')).toHaveLength(5)
    expect(TOOL_LIST.find((t) => t.tool === 'barricade')?.cost).toBe(BARRICADE_COST)
    expect(TOOL_LIST.find((t) => t.tool === 'wall')?.cost).toBe(0)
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
    })
  })

  test('suit l’outil, le coût et l’historique', () => {
    editor.setTool('spikes')
    editor.paintOnce(4, 4)
    editor.undo()
    const state = readEditorState(editor)
    expect(state.tool).toBe('spikes')
    expect(state.cost).toBe(0)
    expect(state.canUndo).toBe(false)
    expect(state.canRedo).toBe(true)
  })

  test('donne les messages d’invalidité en français', () => {
    editor.setTool('wall')
    editor.beginStroke()
    for (let y = 1; y <= 7; y++) editor.paintTo(7, y)
    editor.endStroke()
    const state = readEditorState(editor)
    expect(state.valid).toBe(false)
    expect(state.errors).toEqual(['Aucun chemin ne mène du départ au trésor.'])
  })

  test.each([
    ['border', (e: CastleEditor) => { e.setTool('wall'); e.paintOnce(0, 4) }],
    ['protected', (e: CastleEditor) => { e.setTool('wall'); e.paintOnce(1, 1) }],
    ['budget', (e: CastleEditor) => { e.setTool('spikes'); for (let x = 1; x <= 7; x++) e.paintOnce(x, 3) }],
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
