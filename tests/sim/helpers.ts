import { createRaid, parseRoom, step } from '@pylfaur/sim'
import type { HeroBuild, HeroId, RaidInput, RaidState, Room } from '@pylfaur/sim'

export const IDLE: RaidInput = { mx: 0, my: 0, attack: false }
export const RIGHT: RaidInput = { mx: 127, my: 0, attack: false }

export function room(rows: string[]): Room {
  return parseRoom(rows)
}

export function runTicks(r: Room, state: RaidState, input: RaidInput, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(r, state, input)
}

export function newRaid(rows: string[], seed = 1, hero?: HeroId, build?: HeroBuild): { room: Room; state: RaidState } {
  const r = parseRoom(rows)
  return { room: r, state: createRaid(r, seed, hero, build) }
}
