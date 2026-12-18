import { INPUT_AXIS_MAX, RAID_MAX_TICKS, SKILL_COUNT } from './config.ts'
import { DEFAULT_HERO, isHeroId } from './content.ts'
import type { HeroId } from './content.ts'
import { hashState } from './hash.ts'
import { raidKills } from './experience.ts'
import type { KillCount } from './experience.ts'
import { IDLE_INPUT, createRaid, normalizeInput, step } from './step.ts'
import { DEFAULT_BUILD, checkBuildShape } from './talents.ts'
import type { HeroBuild } from './talents.ts'
import type { RaidInput, RaidState, RaidStatus, Room } from './types.ts'

// Version 3 : le build du héros (compétences choisies, talents) est annoncé s'il n'est pas celui de base. La version 2 annonce le héros et
// peut porter une compétence par entrée ; la version 1 (héros par défaut, sans compétence) reste lue. Les deux jouent le build de base.
// Version 4 : le Flash de base traverse les gardiens.
export const REPLAY_VERSION = 4

// Une entrée s'applique à partir de son tick, jusqu'au changement suivant.
// Au tick 0, sans changement enregistré, le héros est au repos. `skill` n'est écrit que s'il n'est pas nul.
export interface InputChange extends RaidInput {
  tick: number
}

export interface Replay {
  version: number
  seed: number
  // Obligatoire à partir de la version 2 ; absent en version 1 (héros par défaut).
  hero?: HeroId
  // Depuis la version 3 ; absent = build de base.
  build?: HeroBuild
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
  if (value.version !== 1 && value.version !== 2 && value.version !== 3 && value.version !== REPLAY_VERSION) fail(`version ${String(value.version)} non gérée`)
  if (value.version !== 1 && !isHeroId(value.hero)) fail(`héros ${String(value.hero)} inconnu`)
  if (value.build !== undefined) {
    if (value.version === 1 || value.version === 2) fail('build annoncé dans une version qui ne le connaît pas')
    const check = checkBuildShape(value.hero as HeroId, value.build)
    if (!check.ok) fail(check.error)
  }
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
  const state = createRaid(room, replay.seed, replay.hero ?? DEFAULT_HERO, replay.build ?? DEFAULT_BUILD)
  if (replay.version < 4) state.legacyFlash = true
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

// Rejoue un raid entier et dit aussi combien d'ennemis de chaque type le héros a vaincus (de quoi calculer l'expérience).
export function runRaidReport(room: Room, replay: Replay): { result: RaidResult; kills: KillCount; damaged: boolean; cast: boolean; trapKinds: number } {
  const player = createReplayPlayer(room, replay)
  const { state } = player
  state.report = { damaged: false, cast: false, traps: new Set() }
  while (state.status === 'running') player.step()

  return {
    result: {
      status: state.status as RaidResult['status'],
      ticks: state.tick,
      hp: state.hero.hp,
      hash: hashState(state),
    },
    kills: raidKills(state),
    damaged: state.report.damaged, cast: state.report.cast, trapKinds: state.report.traps.size,
  }
}

// Rejoue un raid entier : c'est ce que fait le serveur pour valider un résultat.
export function runRaid(room: Room, replay: Replay): RaidResult {
  return runRaidReport(room, replay).result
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
