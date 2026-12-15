import { describe, expect, test } from 'vitest'
import { GUARDIAN_KINDS, GUARDIANS, TRAPS, TRAP_KINDS } from '@pylfaur/sim'
import { cellLabel } from '../../client/src/editor/cell-label.ts'
import { TOKEN_RADIUS, tokenGeometries } from '../../client/src/scene/tokens.ts'

describe('étiquette au survol', () => {
  test('un nom pour chaque piège, gardien et élément du plan ; rien pour le sol, un mur ou une case vide', () => {
    for (const kind of TRAP_KINDS) expect(cellLabel(TRAPS[kind].char), kind).toBeTruthy()
    for (const kind of GUARDIAN_KINDS) expect(cellLabel(GUARDIANS[kind].char), kind).toBeTruthy()
    expect(cellLabel('B')).toBe('Barricade')
    expect(cellLabel('T')).toBe('Trésor')
    expect(cellLabel('S')).toBe('Départ du héros')
    for (const tile of ['.', '#', null]) expect(cellLabel(tile)).toBeNull()
    expect(cellLabel('#', true)).toBe('Mur ajouté')
    expect(cellLabel('.', true)).toBeNull()
  })

  test('les noms des pièges et des gardiens sont tous différents', () => {
    const names = [...TRAP_KINDS.map((k) => cellLabel(TRAPS[k].char)), ...GUARDIAN_KINDS.map((k) => cellLabel(GUARDIANS[k].char))]
    expect(new Set(names).size).toBe(names.length)
  })
})

describe('forme des jetons', () => {
  const extent = (shape: 'disc' | 'hex') => {
    const position = tokenGeometries(shape).border.getAttribute('position')
    const xs = Array.from({ length: position.count }, (_, i) => position.getX(i))
    return { count: position.count, max: Math.max(...xs) }
  }

  test('un piège est un disque, un gardien un hexagone (moins de sommets, même rayon)', () => {
    const disc = extent('disc')
    const hex = extent('hex')
    expect(hex.count).toBeLessThan(disc.count)
    expect(disc.max).toBeCloseTo(TOKEN_RADIUS + 0.06, 2)
    expect(hex.max).toBeLessThanOrEqual(TOKEN_RADIUS + 0.06 + 1e-6)
  })

  test('le trésor est un carré : liseré à quatre côtés, aux coins du carré', () => {
    const border = tokenGeometries('square').border.getAttribute('position')
    const xs = Array.from({ length: border.count }, (_, i) => Math.abs(border.getX(i)))
    expect(border.count).toBe(10)
    expect(Math.max(...xs)).toBeCloseTo(TOKEN_RADIUS + 0.06, 5)
    expect(Math.min(...xs)).toBeCloseTo(TOKEN_RADIUS, 5)
  })

  test('la barricade est un octogone : huit côtés au liseré', () => {
    const border = tokenGeometries('oct').border.getAttribute('position')
    expect(border.count).toBe(18)
    expect(Math.max(...Array.from({ length: border.count }, (_, i) => Math.abs(border.getZ(i))))).toBeLessThanOrEqual(TOKEN_RADIUS + 0.06 + 1e-6)
  })

  test('le jeton tient dans sa case', () => {
    expect(TOKEN_RADIUS + 0.06).toBeLessThanOrEqual(0.5)
  })
})
