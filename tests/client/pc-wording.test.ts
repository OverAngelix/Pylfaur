import { afterEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { CastleEditor } from '../../client/src/editor/castle-editor.ts'
import { readEditorState } from '../../client/src/editor/editor-ui-state.ts'
import { isTouchPrimary } from '../../client/src/input/pointer.ts'
import EditorPanel from '../../client/src/screens/EditorPanel.vue'
import TalentScreen from '../../client/src/screens/TalentScreen.vue'
import { HERO_PROGRESS } from './profile-fixture.ts'

// Sur ordinateur les aides parlent de clic et de molette ; sur un appareil tactile, de toucher et de pincement.
const stubPointer = (coarse: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: coarse && query === '(pointer: coarse)' }))
afterEach(() => vi.unstubAllGlobals())

function roomPanel() {
  const editor = new CastleEditor()
  editor.setTool('room')
  return mount(EditorPanel, { props: { state: readEditorState(editor), handMode: false } })
}

const talents = () => mount(TalentScreen, { props: { hero: 'archer', state: HERO_PROGRESS.archer, gold: 0 } })

describe('isTouchPrimary', () => {
  test('vrai seulement quand le pointeur principal est tactile', () => {
    stubPointer(true)
    expect(isTouchPrimary()).toBe(true)
    stubPointer(false)
    expect(isTouchPrimary()).toBe(false)
  })

  test('sans matchMedia, on suppose un ordinateur', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(isTouchPrimary()).toBe(false)
  })
})

describe('textes d’aide de l’éditeur', () => {
  test('ordinateur : clic, molette et clic droit, rien sur les doigts', () => {
    stubPointer(false)
    const wrapper = roomPanel()
    expect(wrapper.get('[data-test="room-hint"]').text()).toBe('Clique sur une salle pour la modifier, ou sur une case verte + pour en ajouter une.')
    const help = wrapper.get('.panel-help').text()
    expect(help).toContain('Molette : zoom')
    expect(help).toContain('Clic droit')
    expect(help).not.toMatch(/doigt|pince|touche/i)
  })

  test('tactile : on touche, un doigt peint, deux doigts zooment', () => {
    stubPointer(true)
    const wrapper = roomPanel()
    expect(wrapper.get('[data-test="room-hint"]').text()).toBe('Touche une salle pour la modifier, ou une case verte + pour en ajouter une.')
    expect(wrapper.get('.panel-help').text()).toContain('deux doigts zooment')
  })

  test('l’infobulle de l’outil Salle ne parle ni de toucher ni de clic', () => {
    stubPointer(false)
    expect(roomPanel().get('[data-tool="room"]').attributes('title')).toBe('Choisis une salle pour changer son modèle')
  })
})

describe('aide de l’arbre de talents', () => {
  test('ordinateur : clic et molette', () => {
    stubPointer(false)
    const text = talents().get('[data-test="hint"]').text()
    expect(text).toContain('Clique sur un nœud')
    expect(text).toContain('molette')
    expect(text).not.toMatch(/doigt|pince|touche/i)
  })

  test('tactile : toucher et pincer', () => {
    stubPointer(true)
    expect(talents().get('[data-test="hint"]').text()).toContain('pince pour zoomer')
  })
})
