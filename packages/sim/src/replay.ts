import { INPUT_AXIS_MAX, RAID_MAX_TICKS, SKILL_COUNT } from './config.ts'
import { DEFAULT_HERO, isHeroId } from './content.ts'
import type { HeroId } from './content.ts'
import { hashState } from './hash.ts'
import { IDLE_INPUT, createRaid, normalizeInput, step } from './step.ts'
import type { RaidInput, RaidState, RaidStatus, Room } from './types.ts'

// Version 2 : le héros est annoncé et chaque entrée peut porter une compétence. La version 1 (héros par défaut, sans compétence) reste lue.
export const REPLAY_VERSION = 2

// Une entrée s'applique à partir de son tick, jusqu'au changement suivant.
// Au tick 0, sans changement enregistré, le héros est au repos. `skill` n'est écrit que s'il n'est pas nul.
export interface InputChange extends RaidInput {
  tick: number
}

export interface Replay {
  version: number
  seed: number
  // Obligatoire en version 2 ; absent en version 1 (héros par défaut).
  hero?: HeroId
  inputs: InputChange[]
}

export interface RaidResult {
  status: Exclude<RaidStatus, 'running'>
  ticks: number
  hp: number
  hash: number
}

export class InvalidReplayError extends Error {}

function fail(message: string): never {
  throw new InvalidReplayError(message)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Le serveur reçoit des replays venus d'un client : on ne suppose rien, pas même la forme.
export function assertValidReplay(value: unknown): asserts value is Replay {
  if (!isRecord(value)) return fail('replay absent ou invalide')
  if (value.version !== 1 && value.version !== REPLAY_VERSION) fail(`version ${String(value.version)} non gérée`)
  if (value.version === REPLAY_VERSION && !isHeroId(value.hero)) fail(`héros ${String(value.hero)} inconnu`)
  const seed = value.seed
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) fail('graine invalide')
  const inputs = value.inputs
  if (!Array.isArray(inputs)) return fail('entrées absentes')
  if (inputs.length > RAID_MAX_TICKS) fail('trop d’entrées')

  let previous = -1
  for (const change of inputs as unknown[]) {
    if (!isRecord(change)) return fail('entrée invalide')
    const { tick, mx, my, attack, skill } = change
    if (typeof tick !== 'number' || !Number.isInteger(tick) || tick <= previous || tick >= RAID_MAX_TICKS) {
      fail(`tick ${String(tick)} invalide ou non croissant`)
    }
    previous = tick as number
    for (const axis of [mx, my]) {
      if (typeof axis !== 'number' || !Number.isInteger(axis) || Math.abs(axis) > INPUT_AXIS_MAX) {
        fail(`axe ${String(axis)} invalide ou hors bornes`)
      }
    }
    if (typeof attack !== 'boolean') fail('attaque invalide')
    if (skill !== undefined && (typeof skill !== 'number' || !Number.isInteger(skill) || skill < 0 || skill > SKILL_COUNT)) {
      fail(`compétence ${String(skill)} invalide`)
    }
  }
}

export interface ReplayPlayer {
  readonly state: RaidState
  // Avance d'un tick ; sans effet une fois le raid terminé.
  step(): void
}

// Déroule un replay tick par tick : pour regarder un raid, et pour le valider (`runRaid`).
export function createReplayPlayer(room: Room, replay: Replay): ReplayPlayer {
  assertValidReplay(replay)
  const state = createRaid(room, replay.seed, replay.hero ?? DEFAULT_HERO)
  let next = 0
  let current: RaidInput = IDLE_INPUT

  return {
    state,
    step(): void {
      if (state.status !== 'running') return
      for (let change = replay.inputs[next]; change && change.tick <= state.tick; change = replay.inputs[next]) {
        current = change
        next++
      }
      step(room, state, current)
    },
  }
}

// Rejoue un raid entier : c'est ce que fait le serveur pour valider un résultat.
export function runRaid(room: Room, replay: Replay): RaidResult {
  const player = createReplayPlayer(room, replay)
  const { state } = player
  while (state.status === 'running') player.step()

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
  let last = normalizeInput(IDLE_INPUT)

  return {
    record(tick: number, raw: RaidInput): void {
      const input = normalizeInput(raw)
      if (input.mx === last.mx && input.my === last.my && input.attack === last.attack && input.skill === last.skill) return
      last = input
      // La compétence n'est écrite que quand elle est utilisée : un replay sans compétence reste identique à la version 1.
      const { skill, ...base } = input
      const change: InputChange = skill === 0 ? { tick, ...base } : { tick, ...base, skill }
      const previous = changes[changes.length - 1]
      if (previous && previous.tick === tick) changes[changes.length - 1] = change
      else changes.push(change)
    },
    changes(): InputChange[] {
      return changes.map((c) => ({ ...c }))
    },
  }
}
