import { DEFAULT_HERO, REPLAY_VERSION } from '@burgle-burg/sim'
import type { HeroId, Replay } from '@burgle-burg/sim'

// Raid scripté dans la salle de démonstration : descend à la barricade, la détruit,
// puis traverse la salle jusqu'au trésor.
export function scriptedWin(seed: number, hero: HeroId = DEFAULT_HERO): Replay {
  return {
    version: REPLAY_VERSION,
    hero,
    seed,
    inputs: [
      { tick: 0, mx: 0, my: 127, attack: false },
      { tick: 16, mx: 127, my: 0, attack: true },
    ],
  }
}

// Même salle, mais par le couloir du piège : le résultat dépend de la phase du piège,
// donc de la graine. Chronométré pour la vitesse de base (130) : c'est celle du mage.
export function scriptedTrapRoute(seed: number, hero: HeroId = DEFAULT_HERO): Replay {
  return {
    version: REPLAY_VERSION,
    hero,
    seed,
    inputs: [
      { tick: 0, mx: 0, my: 127, attack: false },
      { tick: 31, mx: 127, my: 0, attack: false },
      { tick: 89, mx: 0, my: -127, attack: false },
      { tick: 104, mx: 127, my: 0, attack: false },
    ],
  }
}
