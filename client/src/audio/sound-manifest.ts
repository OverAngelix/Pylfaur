import type { RaidEventKind } from '../game/raid-events.ts'

// Sons des menus et de l'éditeur.
export const UI_SOUND_IDS = ['click', 'select', 'toggle', 'raid', 'place', 'erase', 'upgrade', 'publish', 'error', 'hire', 'descend', 'warehouse'] as const

export type UiSoundId = (typeof UI_SOUND_IDS)[number]

export type SoundId = RaidEventKind | UiSoundId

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
  retreat: sound('retreat', 0.65),
  camouflage: sound('camouflage', 0.55),
  bind: sound('bind', 0.65),
  thunder: sound('thunder', 0.9),
  huntertrap: sound('huntertrap', 0.7),
  poison: sound('poison', 0.6),
  quake: sound('quake', 0.85),
  deathblow: sound('deathblow', 0.9),
  secondwind: sound('secondwind', 0.6),
  bloodlust: sound('bloodlust', 0.65),
  fury: sound('fury', 0.7),
  divine: sound('divine', 0.65),
  frostnova: sound('frostnova', 0.7),
  chainlightning: sound('chainlightning', 0.8),
  rift: sound('rift', 0.7),
  dominate: sound('dominate', 0.65),
  sanctuary: sound('sanctuary', 0.6),
  timebreak: sound('timebreak', 0.75),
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
  click: sound('click', 0.35),
  select: sound('select', 0.35),
  toggle: sound('toggle', 0.4),
  raid: sound('raid', 0.7),
  place: sound('place', 0.45),
  erase: sound('erase', 0.35),
  upgrade: sound('upgrade', 0.65),
  publish: sound('publish', 0.65),
  error: sound('error', 0.35),
  hire: sound('hire', 0.55),
  descend: sound('descend', 0.7),
  warehouse: sound('warehouse', 0.55),
}

// La musique en boucle des menus et de l'éditeur (chargée à part : le fichier est plus lourd).
export const MUSIC: SoundAsset = { file: 'music-menu.wav', volume: 0.42 }
