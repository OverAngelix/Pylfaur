import { afterEach, describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { readEditorState } from '../../client/src/editor/editor-ui-state.ts'
import EditorPanel from '../../client/src/screens/EditorPanel.vue'

// Sur ordinateur, le tiroir d'un sous-menu flotte par-dessus la grille : il doit rester ouvert pendant qu'on peint,
// pour changer de piège ou de gardien d'un clic sans le rouvrir.
const panel = () => mount(EditorPanel, { props: { state: readEditorState(new CastleEditor()), handMode: false }, attachTo: document.body })
const drawer = (wrapper: ReturnType<typeof panel>, group: 'trap' | 'guardian') => wrapper.get(`#drawer-${group}`)
const pointerDown = (target: Element) => target.dispatchEvent(new Event('pointerdown', { bubbles: true }))

afterEach(() => {
  document.body.innerHTML = ''
})

describe('EditorPanel : palettes flottantes', () => {
  test('un clic sur la grille (peindre) ne referme pas la palette', async () => {
    const wrapper = panel()
    await wrapper.get('[data-category="trap"]').trigger('click')
    pointerDown(document.body)
    await wrapper.vm.$nextTick()
    expect(drawer(wrapper, 'trap').isVisible()).toBe(true)
    wrapper.unmount()
  })

  test('on change de piège sans rouvrir la palette', async () => {
    const wrapper = panel()
    await wrapper.get('[data-category="trap"]').trigger('click')
    await wrapper.get('[data-tool="spikes"]').trigger('click')
    await wrapper.get('[data-tool="fire"]').trigger('click')
    expect(wrapper.emitted('selectTool')).toEqual([['spikes'], ['fire']])
    expect(drawer(wrapper, 'trap').isVisible()).toBe(true)
    wrapper.unmount()
  })

  test('la palette se referme par sa ligne', async () => {
    const wrapper = panel()
    await wrapper.get('[data-category="guardian"]').trigger('click')
    await wrapper.get('[data-category="guardian"]').trigger('click')
    expect(drawer(wrapper, 'guardian').isVisible()).toBe(false)
    wrapper.unmount()
  })
})
