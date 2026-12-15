import { describe, expect, test } from 'vitest'
import { backdropFor } from '../../client/src/backdrop-mode.ts'

describe('décor selon l’écran', () => {
  test('connexion et menu : décor net', () => {
    expect(backdropFor('menu', false)).toEqual({ blurred: false })
    expect(backdropFor('menu', true)).toEqual({ blurred: false })
  })

  test.each(['hero', 'workshop', 'list', 'journal', 'settings', 'admin'])('écran « %s » : décor flou', (screen) => {
    expect(backdropFor(screen, true)).toEqual({ blurred: true })
  })

  test.each(['editor', 'test', 'raid-other'])('écran « %s » : pas de décor (il a son propre rendu WebGL)', (screen) => {
    expect(backdropFor(screen, true)).toBeNull()
  })
})
