import { DEFAULT_BUILD, DEFAULT_HERO, REPLAY_VERSION, createInputRecorder, createRaid, createRng, hashState, isDefaultBuild, nextInt, step } from '@pylfaur/sim'
import type { HeroBuild, HeroId, RaidInput, RaidResult, Replay, Room } from '@pylfaur/sim'

export interface PlayedRaid {
  replay: Replay
  claimed: RaidResult
}

// Joue un raid comme le fera le client : boucle pas à pas, enregistrement des entrées,
// résultat annoncé calculé avec l'état local.
export function playLikeClient(room: Room, seed: number, inputAt: (tick: number) => RaidInput, hero: HeroId = DEFAULT_HERO, build: HeroBuild = DEFAULT_BUILD): PlayedRaid {
  const state = createRaid(room, seed, hero, build)
  const recorder = createInputRecorder()
  while (state.status === 'running') {
    const input = inputAt(state.tick)
    recorder.record(state.tick, input)
    step(room, state, input)
  }
  return {
    replay: { version: REPLAY_VERSION, hero, seed, ...(isDefaultBuild(build) ? {} : { build }), inputs: recorder.changes() },
    claimed: {
      status: state.status as RaidResult['status'],
      ticks: state.tick,
      hp: state.hero.hp,
      hash: hashState(state),
    },
  }
}

// Entrées pseudo-aléatoires : un changement tous les ~8 ticks en moyenne.
export function randomPlayer(seed: number): (tick: number) => RaidInput {
  const rng = createRng(seed)
  let current: RaidInput = { mx: 0, my: 0, attack: false }
  return () => {
    if (nextInt(rng, 8) === 0) {
      current = { mx: nextInt(rng, 255) - 127, my: nextInt(rng, 255) - 127, attack: nextInt(rng, 2) === 1 }
    }
    return current
  }
}
