import { afterEach, describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { readEditorState } from '../../client/src/editor/editor-ui-state.ts'
import EditorPanel from '../../client/src/screens/EditorPanel.vue'

// Sur ordinateur, le tiroir d'un sous-menu flotte par-dessus la grille : un clic ailleurs doit le refermer.
const panel = () => mount(EditorPanel, { props: { state: readEditorState(new CastleEditor()), handMode: false }, attachTo: document.body })
const drawer = (wrapper: ReturnType<typeof panel>, group: 'trap' | 'guardian') => wrapper.get(`#drawer-${group}`)
const pointerDown = (target: Element) => target.dispatchEvent(new Event('pointerdown', { bubbles: true }))

afterEach(() => {
  document.body.innerHTML = ''
})

describe('EditorPanel : palettes flottantes', () => {
  test('un clic hors du sous-menu referme la palette ouverte', async () => {
    const wrapper = panel()
    await wrapper.get('[data-category="trap"]').trigger('click')
    expect(drawer(wrapper, 'trap').isVisible()).toBe(true)
    pointerDown(document.body)
    await wrapper.vm.$nextTick()
    expect(drawer(wrapper, 'trap').isVisible()).toBe(false)
    wrapper.unmount()
  })

  test('un clic dans le sous-menu la laisse ouverte', async () => {
    const wrapper = panel()
    await wrapper.get('[data-category="guardian"]').trigger('click')
    pointerDown(wrapper.get('[data-category="guardian"]').element)
    await wrapper.vm.$nextTick()
    expect(drawer(wrapper, 'guardian').isVisible()).toBe(true)
    wrapper.unmount()
  })

  test('une fois le panneau retiré, plus d’écouteur : rien ne plante', () => {
    const wrapper = panel()
    wrapper.unmount()
    expect(() => pointerDown(document.body)).not.toThrow()
  })
})
