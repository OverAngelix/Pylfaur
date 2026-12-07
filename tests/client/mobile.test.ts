import { describe, expect, test } from 'vitest'
import { lockMobileGestures } from '../../client/src/input/mobile.ts'

describe('lockMobileGestures', () => {
  test('bloque le menu contextuel et le pincement iOS', () => {
    const unlock = lockMobileGestures(document)
    for (const type of ['contextmenu', 'gesturestart']) {
      const event = new Event(type, { cancelable: true })
      document.dispatchEvent(event)
      expect(event.defaultPrevented, type).toBe(true)
    }
    unlock()
  })

  test('une fois déverrouillé, les gestes repassent au navigateur', () => {
    lockMobileGestures(document)()
    const event = new Event('contextmenu', { cancelable: true })
    document.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })
})
