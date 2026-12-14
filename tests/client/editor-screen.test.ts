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
  test('l’outil Salle puis une salle touchée sur le plateau montrent ses modèles', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-tool="wall"]').trigger('click')
    expect(wrapper.find('[data-model]').exists()).toBe(false)
    await wrapper.get('[data-tool="room"]').trigger('click')
    expect(editor.tool).toBe('room')
    editor.paintOnce(12, 3) // un toucher sur le plateau désigne la salle
    await wrapper.vm.$nextTick()
    expect(editor.focusSlot).toBe(1)
    expect(wrapper.findAll('[data-model]')).toHaveLength(8)
  })

  test('choisir ensuite un mur ou une barricade referme le choix de modèle et retire la salle désignée', async () => {
    const { editor, wrapper } = show()
    for (const tool of ['wall', 'barricade'] as const) {
      await wrapper.get('[data-tool="room"]').trigger('click')
      editor.focus(4)
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-model]').exists()).toBe(true)
      await wrapper.get(`[data-tool="${tool}"]`).trigger('click')
      expect(editor.tool).toBe(tool)
      expect(editor.focusSlot).toBeNull()
      expect(wrapper.find('[data-model]').exists()).toBe(false)
    }
  })

  test('un outil de piège ou de gardien choisi dans un sous-menu fait de même', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-tool="room"]').trigger('click')
    editor.focus(0)
    await wrapper.get('[data-category="trap"]').trigger('click')
    await wrapper.get('[data-tool="spikes"]').trigger('click')
    expect(editor.focusSlot).toBeNull()
    expect(wrapper.find('[data-model]').exists()).toBe(false)
  })

  test('choisir un modèle fonctionne tant que l’outil Salle est actif', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-tool="room"]').trigger('click')
    editor.focus(5)
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-model="chicane"]').trigger('click')
    expect(editor.roomTemplates[5]).toBe('chicane')
    expect(editor.focusSlot).toBe(5)
  })

  test('Déplacer arme le déplacement, Retirer retire la salle, le compteur suit', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-tool="room"]').trigger('click')
    editor.addRoom(2)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-test="room-count"]').text()).toBe('5 / 16')
    await wrapper.get('[data-action="move-room"]').trigger('click')
    expect(editor.movingSlot).toBe(2)
    await wrapper.get('[data-action="move-room"]').trigger('click')
    expect(editor.movingSlot).toBeNull()
    await wrapper.get('[data-action="remove-room"]').trigger('click')
    expect(editor.roomCount).toBe(4)
    expect(wrapper.get('[data-test="room-count"]').text()).toBe('4 / 16')
  })
})

describe('EditorScreen : la main est l’outil de base', () => {
  test('on arrive avec la main active, la vue se déplace avant de peindre', () => {
    const { wrapper } = show()
    expect(wrapper.get('[data-action="hand"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.editor-view').classes()).toContain('editor-view-hand')
    expect(wrapper.findAll('.tool-active')).toHaveLength(1)
  })

  test('choisir un outil quitte la main, la main se reprend d’un clic', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-tool="barricade"]').trigger('click')
    expect(editor.tool).toBe('barricade')
    expect(wrapper.get('[data-action="hand"]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.find('.editor-view').classes()).not.toContain('editor-view-hand')
    expect(wrapper.get('[data-tool="barricade"]').attributes('aria-pressed')).toBe('true')
    await wrapper.get('[data-action="hand"]').trigger('click')
    expect(wrapper.get('[data-action="hand"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.editor-view').classes()).toContain('editor-view-hand')
    expect(wrapper.get('[data-tool="barricade"]').attributes('aria-pressed')).toBe('false')
  })

  test('reprendre la main ne change pas l’outil de l’éditeur', async () => {
    const { editor, wrapper } = show()
    await wrapper.get('[data-tool="wall"]').trigger('click')
    await wrapper.get('[data-action="hand"]').trigger('click')
    expect(editor.tool).toBe('wall')
  })

  test('le bouton de volume prend le thème citadelle', () => {
    expect(show().wrapper.get('.volume-on-editor').classes()).toContain('themed')
  })
})

