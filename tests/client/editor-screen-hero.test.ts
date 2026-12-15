import { describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import EditorScreen from '../../client/src/screens/EditorScreen.vue'

const options: { hero?: string }[] = []
vi.mock('../../client/src/editor/editor-canvas.ts', () => ({
  EditorCanvas: class {
    constructor(_container: unknown, _editor: unknown, given: { hero?: string }) {
      options.push(given)
    }
    fit() {}
    dispose() {}
  },
}))

describe('EditorScreen : héros choisi', () => {
  test('il est transmis à la carte, pour le montrer sur le départ en 3D', () => {
    mount(EditorScreen, { props: { editor: new CastleEditor(), hero: 'mage' } }).unmount()
    expect(options.at(-1)!.hero).toBe('mage')
  })
})
