import { INPUT_AXIS_MAX, RAID_MAX_TICKS } from './config.ts'
import { hashState } from './hash.ts'
import { IDLE_INPUT, createRaid, normalizeInput, step } from './step.ts'
import type { RaidInput, RaidStatus, Room } from './types.ts'

export const REPLAY_VERSION = 1

// Une entrée s'applique à partir de son tick, jusqu'au changement suivant.
// Au tick 0, sans changement enregistré, le héros est au repos.
export interface InputChange extends RaidInput {
  tick: number
}

export interface Replay {
  version: number
  seed: number
  inputs: InputChange[]
}

export interface RaidResult {
  status: Exclude<RaidStatus, 'running'>
  ticks: number
  hp: number
  hash: number
}

export class InvalidReplayError extends Error {}

// Le serveur reçoit des replays venus d'un client : on ne suppose rien.
export function assertValidReplay(replay: Replay): void {
  const fail = (message: string): never => {
    throw new InvalidReplayError(message)
  }
  if (replay.version !== REPLAY_VERSION) fail(`version ${replay.version} non gérée`)
  if (!Number.isInteger(replay.seed) || replay.seed < 0 || replay.seed >= 2 ** 32) fail('graine invalide')
  if (!Array.isArray(replay.inputs)) fail('entrées absentes')

  let previous = -1
  for (const change of replay.inputs) {
    if (!Number.isInteger(change.tick) || change.tick <= previous || change.tick >= RAID_MAX_TICKS) {
      fail(`tick ${change.tick} invalide ou non croissant`)
    }
    previous = change.tick
    for (const axis of [change.mx, change.my]) {
      if (!Number.isInteger(axis) || Math.abs(axis) > INPUT_AXIS_MAX) fail(`axe ${axis} hors bornes`)
    }
    if (typeof change.attack !== 'boolean') fail('attaque invalide')
  }
}

// Rejoue un raid entier : c'est ce que fait le serveur pour valider un résultat.
export function runRaid(room: Room, replay: Replay): RaidResult {
  assertValidReplay(replay)
  const state = createRaid(room, replay.seed)
  let next = 0
  let current: RaidInput = IDLE_INPUT

  while (state.status === 'running') {
    for (let change = replay.inputs[next]; change && change.tick <= state.tick; change = replay.inputs[next]) {
      current = change
      next++
    }
    step(room, state, current)
  }

  return {
    status: state.status as RaidResult['status'],
    ticks: state.tick,
    hp: state.hero.hp,
    hash: hashState(state),
  }
}

// Enregistre les entrées pendant une partie en ne gardant que les changements.
export function createInputRecorder() {
  const changes: InputChange[] = []
  let last: RaidInput = IDLE_INPUT

  return {
    record(tick: number, raw: RaidInput): void {
      const input = normalizeInput(raw)
      if (input.mx === last.mx && input.my === last.my && input.attack === last.attack) return
      last = input
      const previous = changes[changes.length - 1]
      if (previous && previous.tick === tick) changes[changes.length - 1] = { tick, ...input }
      else changes.push({ tick, ...input })
    },
    changes(): InputChange[] {
      return changes.map((c) => ({ ...c }))
    },
  }
}
