import { describe, expect, test } from 'vitest'
import { backdropFor } from '../../client/src/backdrop-mode.ts'

describe('décor 3D selon l’écran', () => {
  test('connexion : décor net, cadré en haut', () => {
    expect(backdropFor('menu', false)).toEqual({ blurred: false, focus: 'top' })
  })

  test('menu : décor net, château à côté du panneau', () => {
    expect(backdropFor('menu', true)).toEqual({ blurred: false, focus: 'left' })
  })

  test.each(['hero', 'workshop', 'list', 'journal', 'settings'])('écran « %s » : décor flou', (screen) => {
    expect(backdropFor(screen, true)).toEqual({ blurred: true, focus: 'center' })
  })

  test.each(['demo', 'editor', 'test', 'raid-other'])('écran « %s » : pas de décor (il a son propre rendu WebGL)', (screen) => {
    expect(backdropFor(screen, true)).toBeNull()
  })
})
