import { afterEach, describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import EditorScreen from '../../client/src/screens/EditorScreen.vue'

const show = () => {
  const editor = new CastleEditor()
  return { editor, wrapper: mount(EditorScreen, { props: { editor }, attachTo: document.body }) }
}
const key = (init: KeyboardEventInit) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  window.dispatchEvent(event)
  return event
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('EditorScreen : clavier', () => {
  test('Ctrl+Z annule le dernier geste, Ctrl+Y et Ctrl+Maj+Z le refont', async () => {
    const { editor, wrapper } = show()
    editor.setTool('wall')
    editor.paintOnce(5, 3)
    expect(editor.canUndo).toBe(true)
    const undone = key({ key: 'z', ctrlKey: true })
    expect(undone.defaultPrevented).toBe(true)
    expect(editor.canUndo).toBe(false)
    expect(editor.canRedo).toBe(true)
    key({ key: 'y', ctrlKey: true })
    expect(editor.canRedo).toBe(false)
    key({ key: 'z', ctrlKey: true })
    key({ key: 'Z', ctrlKey: true, shiftKey: true })
    expect(editor.canRedo).toBe(false)
    wrapper.unmount()
  })

  test('Cmd+Z fait la même chose sur Mac', () => {
    const { editor, wrapper } = show()
    editor.setTool('wall')
    editor.paintOnce(5, 3)
    key({ key: 'z', metaKey: true })
    expect(editor.canUndo).toBe(false)
    wrapper.unmount()
  })

  test('Échap quitte d’abord l’outil (retour à la main), puis revient au menu', async () => {
    const { wrapper } = show()
    await wrapper.get('[data-tool="wall"]').trigger('click')
    expect(wrapper.get('[data-tool="wall"]').attributes('aria-pressed')).toBe('true')
    key({ key: 'Escape' })
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-action="hand"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.emitted('back')).toBeUndefined()
    key({ key: 'Escape' })
    expect(wrapper.emitted('back')).toHaveLength(1)
    wrapper.unmount()
  })

  test('Échap défait un déplacement de salle en cours avant de quitter l’outil', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-tool="room"]').trigger('click')
    editor.focus(0)
    editor.startMove(0)
    await wrapper.vm.$nextTick()
    expect(editor.movingSlot).toBe(0)
    key({ key: 'Escape' })
    expect(editor.movingSlot).toBeNull()
    expect(wrapper.emitted('back')).toBeUndefined()
    wrapper.unmount()
  })

  test('une fois l’écran retiré, le clavier ne touche plus à l’éditeur', () => {
    const { editor, wrapper } = show()
    editor.setTool('wall')
    editor.paintOnce(5, 3)
    wrapper.unmount()
    key({ key: 'z', ctrlKey: true })
    expect(editor.canUndo).toBe(true)
  })
})
