import { afterEach, describe, expect, test, vi } from 'vitest'
import { editorSound, listenForClicks } from '../../client/src/audio/ui-sounds.ts'

describe('listenForClicks', () => {
  let stop: (() => void) | undefined
  afterEach(() => {
    stop?.()
    document.body.replaceChildren()
  })

  const setup = (html: string) => {
    document.body.innerHTML = html
    const play = vi.fn()
    stop = listenForClicks({ play })
    return play
  }
  const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click()

  test('un bouton fait « clic », même touché sur son icône', () => {
    const play = setup('<button><span class="icon">x</span></button>')
    click('.icon')
    expect(play.mock.calls).toEqual([['click']])
  })

  test('rien ailleurs qu’un bouton, ni sur les commandes du raid ou un bouton grisé', () => {
    const play = setup('<p>texte</p><div class="screen-canvas"><button class="attack">a</button></div><button class="off" disabled>b</button>')
    click('p')
    click('.attack')
    click('.off')
    expect(play).not.toHaveBeenCalled()
  })

  test('l’arrêt cesse l’écoute', () => {
    const play = setup('<button>ok</button>')
    stop!()
    click('button')
    expect(play).not.toHaveBeenCalled()
  })
})

describe('editorSound', () => {
  const base = { cost: 10, roomCount: 4, refusal: null }

  test('pose, effacement, salle ajoutée ou retirée', () => {
    expect(editorSound(base, { ...base, cost: 16 })).toBe('place')
    expect(editorSound(base, { ...base, cost: 4 })).toBe('erase')
    expect(editorSound(base, { ...base, roomCount: 5 })).toBe('place')
    expect(editorSound(base, { ...base, roomCount: 3, cost: 30 })).toBe('erase')
  })

  test('un refus sonne une fois, pas tant qu’il reste affiché', () => {
    const refused = { ...base, refusal: 'Budget de défense épuisé' }
    expect(editorSound(base, refused)).toBe('error')
    expect(editorSound(refused, refused)).toBeNull()
  })

  test('changer d’outil ne fait rien', () => {
    expect(editorSound(base, { ...base })).toBeNull()
  })
})
