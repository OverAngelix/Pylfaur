import { afterEach, describe, expect, test } from 'vitest'
import { axesFromKeys, KeyboardInput } from '../../client/src/input/keyboard.ts'

const keys = (...codes: string[]) => new Set(codes)

describe('axesFromKeys', () => {
  test('aucune touche : repos', () => {
    expect(axesFromKeys(keys())).toEqual({ mx: 0, my: 0, attack: false })
  })

  test('WASD (ZQSD sur AZERTY) et flèches', () => {
    expect(axesFromKeys(keys('KeyD'))).toMatchObject({ mx: 127, my: 0 })
    expect(axesFromKeys(keys('ArrowLeft'))).toMatchObject({ mx: -127, my: 0 })
    expect(axesFromKeys(keys('KeyW'))).toMatchObject({ mx: 0, my: -127 })
    expect(axesFromKeys(keys('ArrowDown'))).toMatchObject({ mx: 0, my: 127 })
  })

  test('diagonale et touches opposées qui s’annulent', () => {
    expect(axesFromKeys(keys('KeyD', 'KeyS'))).toMatchObject({ mx: 127, my: 127 })
    expect(axesFromKeys(keys('KeyA', 'KeyD'))).toMatchObject({ mx: 0 })
  })

  test('espace : attaque', () => {
    expect(axesFromKeys(keys('Space')).attack).toBe(true)
  })
})

describe('KeyboardInput', () => {
  let input: KeyboardInput | undefined
  afterEach(() => input?.dispose())

  test('suit les touches enfoncées et relâchées', () => {
    input = new KeyboardInput(window)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
    expect(input.read()).toEqual({ mx: 127, my: 0, attack: true })
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }))
    expect(input.read()).toEqual({ mx: 0, my: 0, attack: true })
  })

  test('perdre le focus relâche tout (pas de touche coincée)', () => {
    input = new KeyboardInput(window)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    window.dispatchEvent(new Event('blur'))
    expect(input.read()).toEqual({ mx: 0, my: 0, attack: false })
  })

  test('empêche le défilement de la page avec espace et les flèches', () => {
    input = new KeyboardInput(window)
    const event = new KeyboardEvent('keydown', { code: 'Space', cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  test('après dispose, les touches ne sont plus lues', () => {
    input = new KeyboardInput(window)
    input.dispose()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }))
    expect(input.read().mx).toBe(0)
  })
})
