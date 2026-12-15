import { afterEach, describe, expect, test, vi } from 'vitest'
import { buttonSound, editorSound, listenForClicks } from '../../client/src/audio/ui-sounds.ts'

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

describe('le son suit ce que fait le bouton', () => {
  const of = (html: string) => {
    document.body.innerHTML = html
    return buttonSound(document.querySelector('button')!)
  }
  afterEach(() => document.body.replaceChildren())

  test.each([
    ['choisir un outil', '<button class="tool tool-trap">Pointes</button>', 'select'],
    ['choisir un héros', '<button class="hero-card">Mage</button>', 'select'],
    ['changer d’onglet', '<button role="tab">Lancés</button>', 'select'],
    ['basculer un réglage', '<button class="setting" role="switch">Vibrations</button>', 'toggle'],
    ['lancer un raid sur un château', '<button class="list-item list-item-open">Bob</button>', 'raid'],
    ['tester son château', '<button class="panel-test" data-action="test">Tester</button>', 'raid'],
    ['un outil verrouillé par le niveau', '<button class="tool" aria-disabled="true">Herse</button>', 'error'],
    ['tout autre bouton', '<button class="panel-back">Menu</button>', 'click'],
    ['le menu « Piller », qui ouvre seulement la liste', '<button class="menu-button" data-action="raid">Piller</button>', 'click'],
  ])('%s → « %s »', (_, html, sound) => {
    expect(of(html)).toBe(sound)
  })

  test('l’écouteur joue ce son au clic, et rien au survol', () => {
    document.body.innerHTML = '<button class="hero-card"><span>Mage</span></button>'
    const play = vi.fn()
    const stop = listenForClicks({ play })
    const span = document.querySelector('span')!
    for (const type of ['mouseover', 'mouseenter', 'pointerover']) span.dispatchEvent(new MouseEvent(type, { bubbles: true }))
    expect(play).not.toHaveBeenCalled()
    span.click()
    expect(play.mock.calls).toEqual([['select']])
    stop()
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
