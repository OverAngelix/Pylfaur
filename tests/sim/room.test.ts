import { describe, expect, test } from 'vitest'
import { demoRoom, parseRoom } from '@burgle-burg/sim'

describe('parseRoom', () => {
  test('décode la salle de démonstration', () => {
    const r = demoRoom()
    expect(r.width).toBe(15)
    expect(r.height).toBe(8)
    expect(r.start).toEqual({ x: 1, y: 1 })
    expect(r.treasure).toEqual({ x: 12, y: 3 })
    expect(r.barricades).toEqual([{ x: 6, y: 3 }])
    expect(r.traps).toEqual([{ x: 6, y: 5, kind: 'spikes' }])
    expect(r.walls[0]).toBe(true)
    expect(r.walls[1 * 15 + 1]).toBe(false)
  })

  test('refuse les salles invalides', () => {
    expect(() => parseRoom([])).toThrow('vide')
    expect(() => parseRoom(['#S#', '#T'])).toThrow('largeur')
    expect(() => parseRoom(['#T#'])).toThrow('Pas de départ')
    expect(() => parseRoom(['#S#'])).toThrow('Pas de trésor')
    expect(() => parseRoom(['SST'])).toThrow('Plusieurs départs')
    expect(() => parseRoom(['STT'])).toThrow('Plusieurs trésors')
    expect(() => parseRoom(['STx'])).toThrow('inconnu')
  })
})
