import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { combineInputs, joystickAxes, TouchControls } from '../../client/src/input/joystick.ts'

describe('joystickAxes', () => {
  test('zone morte au centre', () => {
    expect(joystickAxes(0, 0, 50)).toEqual({ mx: 0, my: 0 })
    expect(joystickAxes(3, 3, 50)).toEqual({ mx: 0, my: 0 })
  })

  test('plein bord : axe maximal, entiers uniquement', () => {
    expect(joystickAxes(50, 0, 50)).toEqual({ mx: 127, my: 0 })
    expect(joystickAxes(0, -50, 50)).toEqual({ mx: 0, my: -127 })
  })

  test('au-delà du rayon, la force reste plafonnée', () => {
    expect(joystickAxes(500, 0, 50)).toEqual({ mx: 127, my: 0 })
  })

  test('la direction diagonale est conservée et la norme ne dépasse pas 127', () => {
    const { mx, my } = joystickAxes(100, 100, 50)
    expect(mx).toBe(my)
    expect(Math.hypot(mx, my)).toBeLessThanOrEqual(127.5)
  })

  test('la force croît avec la distance', () => {
    expect(joystickAxes(40, 0, 50).mx).toBeGreaterThan(joystickAxes(20, 0, 50).mx)
    expect(Number.isInteger(joystickAxes(33, 17, 50).mx)).toBe(true)
  })
})

describe('combineInputs', () => {
  test('l’axe le plus fort gagne et l’attaque est un « ou »', () => {
    expect(combineInputs({ mx: 127, my: 0, attack: false }, { mx: 10, my: 0, attack: true })).toEqual({ mx: 127, my: 0, attack: true, skill: 0 })
    expect(combineInputs({ mx: 0, my: 0, attack: false }, { mx: 0, my: -90, attack: false })).toEqual({ mx: 0, my: -90, attack: false, skill: 0 })
  })

  test('une compétence tactile prime sur celle du clavier, sinon on garde celle du clavier', () => {
    const idle = { mx: 0, my: 0, attack: false }
    expect(combineInputs({ ...idle, skill: 1 }, { ...idle, skill: 3 }).skill).toBe(3)
    expect(combineInputs({ ...idle, skill: 2 }, { ...idle, skill: 0 }).skill).toBe(2)
    expect(combineInputs(idle, idle).skill).toBe(0)
  })
})

describe('TouchControls (jsdom)', () => {
  let controls: TouchControls
  beforeEach(() => {
    controls = new TouchControls(document.body)
    const joy = document.querySelector('.joystick') as HTMLElement
    joy.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) })
  })
  afterEach(() => controls.dispose())

  const fire = (selector: string, type: string, init: PointerEventInit) =>
    (document.querySelector(selector) as HTMLElement).dispatchEvent(new PointerEvent(type, { bubbles: true, ...init }))

  test('le bouton d’attaque est une icône d’épées, nommée pour les lecteurs d’écran', () => {
    const button = document.querySelector('.attack-button') as HTMLElement
    expect(button.querySelector('svg[data-icon="swords"]')).not.toBeNull()
    expect(button.getAttribute('aria-label')).toBe('Attaque')
  })

  test('repos par défaut', () => {
    expect(controls.read()).toEqual({ mx: 0, my: 0, attack: false, skill: 0 })
  })

  test('glisser le joystick vers la droite puis le relâcher', () => {
    fire('.joystick', 'pointerdown', { pointerId: 1, clientX: 50, clientY: 50 })
    fire('.joystick', 'pointermove', { pointerId: 1, clientX: 100, clientY: 50 })
    expect(controls.read()).toMatchObject({ mx: 127, my: 0 })
    fire('.joystick', 'pointerup', { pointerId: 1 })
    expect(controls.read()).toEqual({ mx: 0, my: 0, attack: false, skill: 0 })
  })

  test('un second doigt ne perturbe pas le joystick', () => {
    fire('.joystick', 'pointerdown', { pointerId: 1, clientX: 100, clientY: 50 })
    fire('.joystick', 'pointermove', { pointerId: 2, clientX: 0, clientY: 50 })
    expect(controls.read().mx).toBe(127)
  })

  test('le bouton d’attaque se tient enfoncé avec un autre doigt que le joystick', () => {
    fire('.joystick', 'pointerdown', { pointerId: 1, clientX: 100, clientY: 50 })
    fire('.attack-button', 'pointerdown', { pointerId: 2 })
    expect(controls.read()).toMatchObject({ mx: 127, attack: true })
    fire('.attack-button', 'pointerup', { pointerId: 2 })
    expect(controls.read().attack).toBe(false)
  })

  test('dispose retire les contrôles de la page', () => {
    controls.dispose()
    expect(document.querySelector('.touch-controls')).toBeNull()
  })
})
