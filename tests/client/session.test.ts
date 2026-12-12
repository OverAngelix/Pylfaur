import { describe, expect, test } from 'vitest'
import { HEROES, demoRoom, parseRoom, runRaid } from '@burgle-burg/sim'

const HERO_SPEED = HEROES.sword.speed
import type { RaidInput } from '@burgle-burg/sim'
import { RaidSession } from '../../client/src/game/session.ts'
import { scriptedWin } from '../sim/scripts.ts'

const RIGHT: RaidInput = { mx: 127, my: 0, attack: false }

function playScript(session: RaidSession, script: ReturnType<typeof scriptedWin>): void {
  let current: RaidInput = { mx: 0, my: 0, attack: false }
  while (!session.finished) {
    const change = script.inputs.find((c) => c.tick === session.state.tick)
    if (change) current = change
    session.tick(current)
  }
}

describe('RaidSession', () => {
  test('le résultat annoncé par le client égale le rejeu complet de la simulation', () => {
    const script = scriptedWin(7)
    const session = new RaidSession(demoRoom(), script.seed)
    playScript(session, script)
    expect(session.claimedResult()).toEqual(runRaid(demoRoom(), session.replay()))
    expect(session.claimedResult()?.status).toBe('won')
  })

  test('pas de résultat tant que le raid est en cours', () => {
    const session = new RaidSession(demoRoom(), 1)
    expect(session.claimedResult()).toBeNull()
    expect(session.finished).toBe(false)
  })

  test('le replay ne contient que les changements d’entrée', () => {
    const session = new RaidSession(demoRoom(), 1)
    for (let i = 0; i < 10; i++) session.tick(RIGHT)
    session.tick({ ...RIGHT, attack: true })
    expect(session.replay()).toEqual({
      version: 2,
      hero: 'sword',
      seed: 1,
      inputs: [
        { tick: 0, mx: 127, my: 0, attack: false },
        { tick: 10, mx: 127, my: 0, attack: true },
      ],
    })
  })

  test('garde la position précédente du héros pour interpoler le rendu', () => {
    const session = new RaidSession(parseRoom(['##########', '#S......T#', '##########']), 1)
    session.tick(RIGHT)
    expect(session.prevHero.x).toBe(1500)
    expect(session.state.hero.x).toBe(1500 + HERO_SPEED)
    session.tick(RIGHT)
    expect(session.prevHero.x).toBe(1500 + HERO_SPEED)
  })

  test('une fois le raid fini, tick ne fait plus rien', () => {
    const session = new RaidSession(parseRoom(['#####', '#S.T#', '#####']), 1)
    while (!session.finished) session.tick(RIGHT)
    const before = JSON.stringify([session.state, session.replay()])
    session.tick({ mx: -127, my: 0, attack: true })
    expect(JSON.stringify([session.state, session.replay()])).toBe(before)
  })
})
