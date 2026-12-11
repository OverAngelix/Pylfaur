import { describe, expect, test } from 'vitest'
import { GUARDIAN_KINDS, TRAP_KINDS } from '@castle-raid/sim'
import { TOOL_LIST } from '../../client/src/editor/editor-ui-state.ts'
import { TOOL_ICON } from '../../client/src/editor/tool-icons.ts'
import { ICONS } from '../../client/src/ui/icons.ts'

describe('icônes des outils de l’éditeur', () => {
  test('chaque outil de la liste a une icône qui existe', () => {
    for (const { tool } of TOOL_LIST) expect(Object.keys(ICONS), tool).toContain(TOOL_ICON[tool])
  })

  test('aucun outil en trop : les icônes couvrent exactement les outils', () => {
    expect(Object.keys(TOOL_ICON).sort()).toEqual(TOOL_LIST.map((t) => t.tool).sort())
  })

  test('les pièges ont chacun une icône distincte, les gardiens aussi', () => {
    expect(new Set(TRAP_KINDS.map((k) => TOOL_ICON[k])).size).toBe(TRAP_KINDS.length)
    expect(new Set(GUARDIAN_KINDS.map((k) => TOOL_ICON[k])).size).toBe(GUARDIAN_KINDS.length)
  })
})
