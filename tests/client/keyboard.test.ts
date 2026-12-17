import { afterEach, describe, expect, test } from 'vitest'
import { axesFromKeys, KeyboardInput, skillOfKey } from '../../client/src/input/keyboard.ts'

const keys = (...codes: string[]) => new Set(codes)

describe('axesFromKeys', () => {
  test('aucune touche : repos', () => {
    expect(axesFromKeys(keys())).toEqual({ mx: 0, my: 0, attack: false, skill: 0 })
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

describe('touches de compétence', () => {
  test('1, 2, 3 de la rangée de chiffres et du pavé numérique', () => {
    expect(axesFromKeys(keys('Digit1')).skill).toBe(1)
    expect(axesFromKeys(keys('Digit2')).skill).toBe(2)
    expect(axesFromKeys(keys('Numpad3')).skill).toBe(3)
    expect(axesFromKeys(keys('KeyD')).skill).toBe(0)
  })

  test('skillOfKey', () => {
    expect([skillOfKey('Digit1'), skillOfKey('Numpad2'), skillOfKey('Digit3'), skillOfKey('KeyA'), skillOfKey('Digit4')]).toEqual([1, 2, 3, 0, 0])
  })
})

describe('KeyboardInput : compétences', () => {
  let input: KeyboardInput | undefined
  afterEach(() => input?.dispose())
  const down = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }))
  const up = (code: string) => window.dispatchEvent(new KeyboardEvent('keyup', { code }))

  test('une compétence tenue est lue, puis relâchée', () => {
    input = new KeyboardInput(window)
    down('Digit2')
    expect(input.read().skill).toBe(2)
    up('Digit2')
    input.acknowledge() // la simulation a vu l'appui
    expect(input.read().skill).toBe(0)
  })

  test('plusieurs tenues : la dernière appuyée l’emporte, puis on revient à la précédente', () => {
    input = new KeyboardInput(window)
    down('Digit1')
    down('Digit3')
    expect(input.read().skill).toBe(3)
    input.acknowledge()
    up('Digit3')
    expect(input.read().skill).toBe(1)
    up('Digit1')
    expect(input.read().skill).toBe(0)
  })

  test('chiffre et pavé pour la même compétence : elle reste tenue tant que l’une des deux touches l’est', () => {
    input = new KeyboardInput(window)
    down('Digit1')
    down('Numpad1')
    input.acknowledge()
    up('Digit1')
    expect(input.read().skill).toBe(1)
    up('Numpad1')
    expect(input.read().skill).toBe(0)
  })

  test('perdre le focus relâche les compétences', () => {
    input = new KeyboardInput(window)
    down('Digit2')
    window.dispatchEvent(new Event('blur'))
    expect(input.read().skill).toBe(0)
  })

  test('un appui plus court qu’un tick reste en attente jusqu’à ce que la simulation l’ait vu, puis disparaît', () => {
    input = new KeyboardInput(window)
    down('Digit2')
    up('Digit2')
    expect(input.read().skill).toBe(2)
    expect(input.read().skill).toBe(2)
    input.acknowledge()
    expect(input.read().skill).toBe(0)
  })

  test('une touche tenue n’est pas relancée par la répétition du clavier ; elle reste lue tant qu’elle est tenue', () => {
    input = new KeyboardInput(window)
    down('Digit3')
    input.acknowledge()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3', repeat: true }))
    expect(input.read().skill).toBe(3) // toujours tenue
    up('Digit3')
    expect(input.read().skill).toBe(0) // la répétition n'a pas recréé d'appui en attente
  })

  test('les touches de compétence n’agissent pas sur la page', () => {
    input = new KeyboardInput(window)
    const event = new KeyboardEvent('keydown', { code: 'Digit1', cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  test('on peut se déplacer et lancer une compétence en même temps', () => {
    input = new KeyboardInput(window)
    down('KeyD')
    down('Digit3')
    expect(input.read()).toEqual({ mx: 127, my: 0, attack: false, skill: 3 })
  })
})

describe('KeyboardInput', () => {
  let input: KeyboardInput | undefined
  afterEach(() => input?.dispose())

  test('suit les touches enfoncées et relâchées', () => {
    input = new KeyboardInput(window)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
    expect(input.read()).toEqual({ mx: 127, my: 0, attack: true, skill: 0 })
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }))
    expect(input.read()).toEqual({ mx: 0, my: 0, attack: true, skill: 0 })
  })

  test('perdre le focus relâche tout (pas de touche coincée)', () => {
    input = new KeyboardInput(window)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    window.dispatchEvent(new Event('blur'))
    expect(input.read()).toEqual({ mx: 0, my: 0, attack: false, skill: 0 })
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

test('les nouvelles touches remplacent les anciennes en raid, y compris le raccourci du pavé', () => {
  const input = new KeyboardInput(window, { attack: { code: 'KeyF', label: 'F' }, skill1: { code: 'Space', label: 'Espace' } })
  try {
    for (const code of ['Digit1', 'Numpad1', 'Space']) window.dispatchEvent(new KeyboardEvent('keydown', { code }))
    expect(input.read()).toMatchObject({ attack: false, skill: 1 })
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
    input.acknowledge()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
    expect(input.read()).toMatchObject({ attack: true, skill: 0 })
  } finally {
    input.dispose()
  }
})
