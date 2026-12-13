import type { RaidEventKind } from '../game/raid-events.ts'

export type SoundId = RaidEventKind

export interface SoundAsset {
  // Nom du fichier dans client/public/sounds/.
  file: string
  // De 0 à 1, pour équilibrer les sons entre eux sans retoucher les fichiers.
  volume: number
}

const sound = (id: SoundId, volume: number): SoundAsset => ({ file: `${id}.wav`, volume })

// Un identifiant → un fichier. Pour remplacer un son : déposer le nouveau fichier dans client/public/sounds/
// (même nom, ou un autre nom / format en changeant la ligne ici). Voir docs/sons.md.
export const SOUNDS: Record<SoundId, SoundAsset> = {
  swing: sound('swing', 0.5),
  arrow: sound('arrow', 0.55),
  bolt: sound('bolt', 0.45),
  whirlwind: sound('whirlwind', 0.8),
  guard: sound('guard', 0.7),
  charge: sound('charge', 0.8),
  roll: sound('roll', 0.6),
  volley: sound('volley', 0.8),
  disarm: sound('disarm', 0.7),
  fireball: sound('fireball', 0.85),
  blink: sound('blink', 0.7),
  barrier: sound('barrier', 0.7),
  hurt: sound('hurt', 0.85),
  'barrier-hit': sound('barrier-hit', 0.6),
  'wood-hit': sound('wood-hit', 0.65),
  'wood-break': sound('wood-break', 0.8),
  'enemy-hit': sound('enemy-hit', 0.6),
  'enemy-down': sound('enemy-down', 0.75),
  alert: sound('alert', 0.65),
  'enemy-swing': sound('enemy-swing', 0.55),
  'enemy-arrow': sound('enemy-arrow', 0.55),
  'enemy-bolt': sound('enemy-bolt', 0.55),
  heal: sound('heal', 0.55),
  spikes: sound('spikes', 0.4),
  fire: sound('fire', 0.55),
  'gate-close': sound('gate-close', 0.5),
  'gate-open': sound('gate-open', 0.35),
  blade: sound('blade', 0.35),
  glue: sound('glue', 0.6),
  explosion: sound('explosion', 0.95),
  victory: sound('victory', 0.8),
  defeat: sound('defeat', 0.8),
  timeout: sound('timeout', 0.75),
  countdown: sound('countdown', 0.5),
}
