import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import EditorScreen from '../../client/src/screens/EditorScreen.vue'

// Sous jsdom, WebGL manque : l'écran affiche son message d'erreur, mais le panneau et l'éditeur restent pleinement utilisables.
const show = () => {
  const editor = new CastleEditor()
  return { editor, wrapper: mount(EditorScreen, { props: { editor } }) }
}

describe('EditorScreen : choix de salle et d’outil', () => {
  test('toucher une salle du panneau active l’outil Salle et montre ses modèles', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-tool="wall"]').trigger('click')
    expect(editor.tool).toBe('wall')
    await wrapper.get('[data-slot="1"]').trigger('click')
    expect(editor.tool).toBe('room')
    expect(editor.focusSlot).toBe(1)
    expect(wrapper.findAll('[data-model]')).toHaveLength(8)
    expect(wrapper.get('[data-slot="1"]').classes()).toContain('tool-active')
  })

  test('choisir ensuite un mur ou une barricade referme le choix de modèle et retire la salle désignée', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-slot="2"]').trigger('click')
    expect(wrapper.find('[data-model]').exists()).toBe(true)
    for (const tool of ['wall', 'barricade'] as const) {
      await wrapper.get('[data-slot="2"]').trigger('click')
      await wrapper.get(`[data-tool="${tool}"]`).trigger('click')
      expect(editor.tool).toBe(tool)
      expect(editor.focusSlot).toBeNull()
      expect(wrapper.find('[data-model]').exists()).toBe(false)
      expect(wrapper.get('[data-slot="2"]').classes()).not.toContain('tool-active')
    }
  })

  test('un outil de piège ou de gardien choisi dans un sous-menu fait de même', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-slot="0"]').trigger('click')
    await wrapper.get('[data-category="trap"]').trigger('click')
    await wrapper.get('[data-tool="spikes"]').trigger('click')
    expect(editor.focusSlot).toBeNull()
    expect(wrapper.find('[data-model]').exists()).toBe(false)
  })

  test('choisir un modèle fonctionne toujours tant que l’outil Salle est actif', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-slot="3"]').trigger('click')
    await wrapper.get('[data-model="chicane"]').trigger('click')
    expect(editor.roomTemplates[3]).toBe('chicane')
    expect(editor.focusSlot).toBe(3)
  })
})
