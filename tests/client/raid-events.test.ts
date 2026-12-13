import { describe, expect, test } from 'vitest'
import { IDLE_INPUT, RAID_MAX_TICKS, TICK_RATE, createRaid, parseRoom, step } from '@pylfaur/sim'
import type { HeroId, RaidInput, RaidState, Room } from '@pylfaur/sim'
import { raidEvents, snapshotRaid } from '../../client/src/game/raid-events.ts'
import type { RaidEvent, RaidEventKind } from '../../client/src/game/raid-events.ts'

const input = (patch: Partial<RaidInput>): RaidInput => ({ ...IDLE_INPUT, ...patch })

// Couloir : départ à gauche, ce qu'on veut essayer au milieu, trésor à droite.
const corridor = (middle: string): Room => parseRoom(['#'.repeat(middle.length + 4), `#S${middle}T#`, '#'.repeat(middle.length + 4)])

function run(room: Room, state: RaidState, ticks: number, patch: Partial<RaidInput> = {}): RaidEvent[] {
  const events: RaidEvent[] = []
  for (let i = 0; i < ticks && state.status === 'running'; i++) {
    const before = snapshotRaid(state)
    step(room, state, input(patch))
    events.push(...raidEvents(before, state))
  }
  return events
}

const play = (room: Room, ticks: number, patch: Partial<RaidInput> = {}, hero: HeroId = 'sword') => run(room, createRaid(room, 1, hero), ticks, patch)
const count = (events: RaidEvent[], kind: RaidEventKind) => events.filter((e) => e.kind === kind).length
const kinds = (events: RaidEvent[]) => new Set(events.map((e) => e.kind))

describe('raidEvents : héros', () => {
  test('rien ne se passe sans rien faire', () => {
    expect(play(corridor('......'), 60)).toEqual([])
  })

  test('l’épéiste frappe même dans le vide, à sa cadence', () => {
    const events = play(corridor('........'), 48, { attack: true })
    expect([...kinds(events)]).toEqual(['swing'])
    expect(count(events, 'swing')).toBeGreaterThan(1)
    expect(count(events, 'swing')).toBeLessThan(10)
  })

  test.each([['archer', 'arrow'], ['mage', 'bolt']] as const)('%s : un son par tir, aucun sans cible', (hero, kind) => {
    expect(play(corridor('........'), 48, { attack: true }, hero)).toEqual([])
    expect(count(play(corridor('.B......'), 1, { attack: true }, hero), kind)).toBe(1)
  })

  test('une compétence s’annonce une fois, pas pendant sa recharge', () => {
    const room = corridor('......')
    const events = play(room, 30, { skill: 2 })
    expect(count(events, 'guard')).toBe(1)
  })

  test('une barricade : coup, puis destruction, à sa place', () => {
    const events = play(corridor('B.....'), 60, { attack: true }).filter((e) => e.kind !== 'swing')
    expect(events.map((e) => e.kind)).toEqual(['wood-hit', 'wood-break'])
    expect(events[0]!.at).toEqual({ x: 2500, y: 1500 })
  })

  test('les pointes blessent : montée du piège et cri du héros', () => {
    const events = play(corridor('^.....'), 90, { mx: 40 })
    expect(count(events, 'hurt')).toBeGreaterThan(0)
    expect(kinds(events)).toContain('spikes')
  })

  test('la barrière qui encaisse tinte, sa fin naturelle est muette', () => {
    const room = corridor('......')
    const state = createRaid(room, 1, 'mage')
    run(room, state, 1, { skill: 3 })
    expect(count(run(room, state, TICK_RATE * 6), 'barrier-hit')).toBe(0)
  })
})

describe('raidEvents : pièges et gardiens', () => {
  test('la mine explose une seule fois', () => {
    const events = play(corridor('.X....'), 90, { mx: 127 })
    expect(count(events, 'explosion')).toBe(1)
    expect(count(events, 'hurt')).toBe(1)
  })

  test('la toile colle à l’entrée seulement', () => {
    expect(count(play(corridor('GG....'), 45, { mx: 127 }), 'glue')).toBe(1)
  })

  test('la herse se ferme et s’ouvre', () => {
    const events = play(corridor('.....H'), TICK_RATE * 7)
    expect(count(events, 'gate-close')).toBeGreaterThanOrEqual(2)
    expect(count(events, 'gate-open')).toBeGreaterThanOrEqual(2)
  })

  test('la lame siffle deux fois par période, le brasier une fois par période', () => {
    const blade = count(play(corridor('.....W.'), TICK_RATE * 8), 'blade')
    expect(blade).toBeGreaterThanOrEqual(3)
    expect(blade).toBeLessThanOrEqual(5)
    const fire = count(play(corridor('.....F.'), TICK_RATE * 9), 'fire')
    expect(fire).toBeGreaterThanOrEqual(2)
    expect(fire).toBeLessThanOrEqual(4)
  })

  test('un soldat s’alerte une fois puis frappe', () => {
    const events = play(corridor('.....1'), TICK_RATE * 6)
    expect(count(events, 'alert')).toBe(1)
    expect(kinds(events)).toContain('enemy-swing')
    expect(kinds(events)).toContain('hurt')
  })

  test.each([['2', 'enemy-arrow'], ['6', 'enemy-bolt']] as const)('le tireur %s a son propre tir', (char, kind) => {
    expect(kinds(play(corridor(`.....${char}`), TICK_RATE * 5))).toContain(kind)
  })

  test('un gardien touché puis vaincu', () => {
    const events = play(corridor('1.....'), TICK_RATE * 10, { attack: true })
    expect(count(events, 'enemy-hit')).toBeGreaterThan(0)
    expect(count(events, 'enemy-down')).toBe(1)
  })
})

describe('raidEvents : montants', () => {
  test('les dégâts reçus sont chiffrés', () => {
    const hurt = play(corridor('.X....'), 90, { mx: 127 }).find((e) => e.kind === 'hurt')
    expect(hurt?.amount).toBe(25)
  })

  test.each([['sword', 0], ['mage', -1], ['archer', 1]] as const)('%s contre un soldat : dégâts et avantage %i', (hero, advantage) => {
    const hit = play(corridor('1.....'), TICK_RATE * 3, { attack: true }, hero).find((e) => e.kind === 'enemy-hit')
    expect(hit).toMatchObject({ guardian: 0, advantage })
    expect(hit!.amount).toBeGreaterThan(0)
  })
})

describe('raidEvents : fin du raid', () => {
  test('victoire', () => {
    const events = play(corridor('..'), 200, { mx: 127 })
    expect(count(events, 'victory')).toBe(1)
  })

  test('mort', () => {
    const room = corridor('.....1')
    const state = createRaid(room, 1)
    state.hero.hp = 1
    expect(count(run(room, state, TICK_RATE * 6), 'defeat')).toBe(1)
  })

  test('les dix dernières secondes se comptent, puis le temps est écoulé', () => {
    const room = corridor('......')
    const state = createRaid(room, 1)
    state.tick = RAID_MAX_TICKS - TICK_RATE * 12
    const events = run(room, state, TICK_RATE * 13)
    expect(count(events, 'countdown')).toBe(10)
    expect(count(events, 'timeout')).toBe(1)
  })

  test('un raid fini ne produit plus rien', () => {
    const room = corridor('..')
    const state = createRaid(room, 1)
    run(room, state, 200, { mx: 127 })
    const before = snapshotRaid(state)
    step(room, state, IDLE_INPUT)
    expect(raidEvents(before, state)).toEqual([])
  })
})
