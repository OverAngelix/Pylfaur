import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { CASTLE_BUDGET, TRAP_COST } from '@castle-raid/sim'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { readEditorState } from '../../client/src/editor/editor-ui-state.ts'
import EditorPanel from '../../client/src/screens/EditorPanel.vue'

function panel(editor = new CastleEditor(), props: { handMode?: boolean; notice?: string } = {}) {
  return mount(EditorPanel, { props: { state: readEditorState(editor), handMode: false, ...props } })
}

describe('EditorPanel : contenu', () => {
  test('montre le budget, les dix-sept outils (cinq de base, sept pièges, cinq gardiens) et leurs coûts', () => {
    const wrapper = panel()
    expect(wrapper.get('[data-test="budget"]').text()).toBe(`0 / ${CASTLE_BUDGET}`)
    const tools = wrapper.findAll('.tool')
    expect(tools.map((t) => t.attributes('data-tool'))).toEqual(['wall', 'barricade', 'start', 'treasure', 'erase', 'spikes', 'fire', 'glue', 'gate', 'blade-h', 'blade-v', 'mine', 'soldier', 'bowman', 'priest', 'shield', 'chief'])
    expect(wrapper.get('[data-tool="chief"]').text()).toContain('40 pts')
    expect(wrapper.get('[data-tool="spikes"]').text()).toContain(`${TRAP_COST} pts`)
    expect(wrapper.get('[data-tool="wall"]').text()).not.toContain('pts')
  })

  test('l’outil actif est signalé, pour l’œil et pour les lecteurs d’écran', () => {
    const editor = new CastleEditor()
    editor.setTool('barricade')
    const wrapper = panel(editor)
    expect(wrapper.get('[data-tool="barricade"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-tool="barricade"]').classes()).toContain('tool-active')
    expect(wrapper.get('[data-tool="wall"]').attributes('aria-pressed')).toBe('false')
  })

  test('le budget se remplit avec le coût et passe en « plein » à zéro restant', () => {
    const editor = new CastleEditor()
    editor.setTool('spikes')
    for (let x = 1; x <= 3; x++) editor.paintOnce(x, 3)
    let wrapper = panel(editor)
    expect(wrapper.get('[data-test="budget"]').text()).toBe(`${3 * TRAP_COST} / ${CASTLE_BUDGET}`)
    expect(wrapper.get('.panel-budget-fill').attributes('style')).toContain('50%')
    expect(wrapper.get('.panel-budget').classes()).not.toContain('panel-budget-full')
    for (let x = 4; x <= 6; x++) editor.paintOnce(x, 3)
    wrapper = panel(editor)
    expect(wrapper.get('.panel-budget').classes()).toContain('panel-budget-full')
  })

  test('affiche l’information de chargement quand il y en a une', () => {
    expect(panel().find('.panel-notice').exists()).toBe(false)
    expect(panel(new CastleEditor(), { notice: 'Ton château publié est chargé.' }).get('.panel-notice').text()).toBe('Ton château publié est chargé.')
  })
})

describe('EditorPanel : validité', () => {
  test('château valide : pas d’erreur, bouton Tester actif', () => {
    const wrapper = panel()
    expect(wrapper.find('.panel-errors').exists()).toBe(false)
    expect(wrapper.get('[data-action="test"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('.panel-test-hint').exists()).toBe(false)
  })

  test('château invalide : erreurs en français, bouton Tester grisé et expliqué', () => {
    const editor = new CastleEditor()
    editor.setTool('wall')
    editor.beginStroke()
    for (let y = 1; y <= 7; y++) editor.paintTo(7, y)
    editor.endStroke()
    const wrapper = panel(editor)
    expect(wrapper.get('.panel-errors').text()).toContain('Aucun chemin ne mène du départ au trésor.')
    expect(wrapper.get('[data-action="test"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('.panel-test-hint').text()).toContain('Corrige')
  })

  test('un refus de pose est affiché', () => {
    const editor = new CastleEditor()
    editor.paintOnce(0, 4)
    expect(panel(editor).get('.panel-refusal').text()).toContain('contour')
  })
})

describe('EditorPanel : actions', () => {
  test('annuler et refaire sont grisés tant qu’il n’y a rien à faire', async () => {
    const editor = new CastleEditor()
    let wrapper = panel(editor)
    expect(wrapper.get('[data-action="undo"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-action="redo"]').attributes('disabled')).toBeDefined()
    editor.paintOnce(4, 4)
    wrapper = panel(editor)
    expect(wrapper.get('[data-action="undo"]').attributes('disabled')).toBeUndefined()
    editor.undo()
    wrapper = panel(editor)
    expect(wrapper.get('[data-action="redo"]').attributes('disabled')).toBeUndefined()
  })

  test('chaque bouton envoie son événement', async () => {
    const editor = new CastleEditor()
    editor.paintOnce(4, 4)
    editor.undo()
    editor.paintOnce(5, 5)
    editor.undo()
    const wrapper = panel(editor)
    await wrapper.get('[data-tool="spikes"]').trigger('click')
    await wrapper.get('[data-action="redo"]').trigger('click')
    await wrapper.get('[data-action="hand"]').trigger('click')
    await wrapper.get('[data-action="fit"]').trigger('click')
    await wrapper.get('[data-action="clear"]').trigger('click')
    await wrapper.get('[data-action="test"]').trigger('click')
    await wrapper.get('.panel-back').trigger('click')
    expect(wrapper.emitted('selectTool')).toEqual([['spikes']])
    for (const name of ['redo', 'toggleHand', 'fit', 'clear', 'test', 'back']) expect(wrapper.emitted(name), name).toHaveLength(1)
  })

  test('un bouton grisé n’envoie rien', async () => {
    const wrapper = panel()
    await wrapper.get('[data-action="undo"]').trigger('click')
    await wrapper.get('[data-action="test"]').element.dispatchEvent(new Event('click'))
    expect(wrapper.emitted('undo')).toBeUndefined()
  })

  test('le mode main est signalé quand il est actif', () => {
    expect(panel().get('[data-action="hand"]').classes()).not.toContain('action-on')
    const on = panel(new CastleEditor(), { handMode: true }).get('[data-action="hand"]')
    expect(on.classes()).toContain('action-on')
    expect(on.attributes('aria-pressed')).toBe('true')
  })
})
