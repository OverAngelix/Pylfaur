import { describe, expect, test } from 'vitest'
import { TRAPS, UNIT, createRaid, isTrapActive, parseRoom } from '@pylfaur/sim'
import type { RaidState } from '@pylfaur/sim'
import { hurtCause, verdictCause } from '../../client/src/game/death-cause.ts'

// Soldat à 3 cases du départ, pointes sur la case voisine.
const rows = ['###############', '#S.^..........#', '#.............#', '#...1....2....#', '#........3...T#', '###############']

function setup(hero: 'sword' | 'archer' | 'mage' = 'sword'): RaidState {
  return createRaid(parseRoom(rows), 1, hero)
}

// Avance l'horloge jusqu'à un tick où ce piège est actif, puis place le héros dessus.
function standOn(state: RaidState, index: number): void {
  const trap = state.traps[index]!
  trap.phase = 0
  for (let tick = 0; tick < 600; tick++) {
    if (isTrapActive(trap, tick)) {
      state.tick = tick + 1
      break
    }
  }
  state.hero.x = trap.x * UNIT + UNIT / 2
  state.hero.y = trap.y * UNIT + UNIT / 2
}

describe('hurtCause', () => {
  test('un gardien qui vient de frapper est l’auteur du coup, le plus proche d’abord', () => {
    const state = setup()
    state.tick = 100
    state.hero.x = 4 * UNIT + UNIT / 2
    state.hero.y = 3 * UNIT + UNIT / 2
    for (const g of state.guardians) g.actTick = 99
    expect(hurtCause(state)).toEqual({ kind: 'guardian', guardian: 'soldier' })
  })

  test('sans gardien qui frappe, le piège actif sous le héros', () => {
    const state = setup()
    state.guardians.forEach((g) => (g.actTick = -1))
    standOn(state, 0)
    expect(hurtCause(state)).toEqual({ kind: 'trap', trap: 'spikes' })
  })

  test('un piège inactif ne compte pas', () => {
    const state = setup()
    state.guardians.forEach((g) => (g.actTick = -1))
    const trap = state.traps[0]!
    trap.phase = 0
    const quiet = Array.from({ length: 600 }, (_, tick) => tick).find((tick) => !isTrapActive(trap, tick))!
    state.tick = quiet + 1
    state.hero.x = trap.x * UNIT + UNIT / 2
    state.hero.y = trap.y * UNIT + UNIT / 2
    expect(hurtCause(state)).toBeNull()
  })

  test('un tir en vol : le gardien qui a agi le plus récemment', () => {
    const state = setup()
    state.tick = 200
    state.guardians.forEach((g) => (g.actTick = -1))
    state.guardians[1]!.actTick = 190
    state.guardians[2]!.actTick = 180
    expect(hurtCause(state)).toEqual({ kind: 'guardian', guardian: state.guardians[1]!.kind })
  })

  test('un tir trop ancien n’est attribué à personne', () => {
    const state = setup()
    state.tick = 500
    state.guardians.forEach((g) => (g.actTick = 10))
    expect(hurtCause(state)).toBeNull()
  })

  test('la portée des pièges suit leur zone : les pointes seulement sur leur case', () => {
    expect(TRAPS.spikes.area).toBe(0)
    const state = setup()
    state.guardians.forEach((g) => (g.actTick = -1))
    standOn(state, 0)
    state.hero.x += 3 * UNIT
    expect(hurtCause(state)).toBeNull()
  })
})

describe('verdictCause', () => {
  test('une victoire ne dit rien', () => {
    expect(verdictCause('won', 'sword', { kind: 'guardian', guardian: 'soldier' })).toBeNull()
  })

  test('le temps écoulé', () => {
    expect(verdictCause('timeout', 'sword', null)?.text).toContain('temps')
  })

  test('un gardien est nommé, avec un conseil quand le héros est faible contre lui', () => {
    // L'épéiste est faible contre l'archer (le triangle des classes).
    const weak = verdictCause('dead', 'sword', { kind: 'guardian', guardian: 'bowman' })
    expect(weak?.text).toContain('Archer')
    expect(weak?.tip).toContain('faible')
    const fine = verdictCause('dead', 'sword', { kind: 'guardian', guardian: 'priest' })
    expect(fine?.text).toContain('Mage blanc')
    expect(fine?.tip).toBeUndefined()
  })

  test('un piège est nommé', () => {
    expect(verdictCause('dead', 'mage', { kind: 'trap', trap: 'spikes' })?.text).toContain('Pointes')
  })

  test('cause inconnue : une phrase simple', () => {
    expect(verdictCause('dead', 'archer', null)?.text).toBe('Ton héros est tombé.')
  })
})
