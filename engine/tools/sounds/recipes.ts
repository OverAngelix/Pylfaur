import type { SoundId } from '../../../client/src/audio/sound-manifest.ts'
import type { Layer } from './synth.ts'

// Une note brève, pour les petites mélodies.
const note = (freq: number, at: number, dur: number, gain = 0.5, wave: Layer['wave'] = 'triangle'): Layer => ({ wave, freq, at, dur, gain, curve: 1.6 })

// Adoucit des ondes trop agressives.
const muffled = (lowpass: number, layers: Layer[]): Layer[] => layers.map((l) => ({ ...l, lowpass }))

// Métal frappé : des partiels qui ne sont pas des multiples entiers, les aigus s'éteignant les premiers.
const struck = (freq: number, at: number, dur: number, gain: number): Layer[] =>
  [[1, 1, 1], [2.76, 0.55, 0.6], [5.4, 0.3, 0.35], [8.93, 0.15, 0.2]].map(([ratio, level, hold]) => (
    { wave: 'sine', at, freq: freq * ratio!, dur: dur * hold!, gain: gain * level!, curve: 2.4 }
  ))

const anvil = (at: number): Layer[] => [
  ...struck(1150, at, 0.3, 0.5),
  { wave: 'noise', at, dur: 0.02, gain: 0.7, highpass: 2500, curve: 3 },
]

export const RECIPES: Record<SoundId, readonly Layer[]> = {
  // Héros
  swing: [{ wave: 'noise', dur: 0.16, gain: 1, attack: 0.05, lowpass: 900, lowpassTo: 4000, highpass: 400 }],
  arrow: [
    { wave: 'triangle', freq: 320, to: 150, dur: 0.09, gain: 0.6, curve: 3 },
    { wave: 'noise', at: 0.01, dur: 0.14, gain: 0.5, attack: 0.02, highpass: 2000, lowpass: 6000 },
  ],
  bolt: [
    { wave: 'sine', freq: 900, to: 420, dur: 0.18, gain: 0.7, vibrato: { rate: 40, depth: 0.08 } },
    { wave: 'triangle', freq: 1800, to: 840, dur: 0.14, gain: 0.25 },
  ],
  whirlwind: [
    { wave: 'noise', dur: 0.45, gain: 1, attack: 0.15, curve: 1, lowpass: 500, lowpassTo: 3000, highpass: 250, tremolo: 9 },
    { wave: 'triangle', freq: 180, to: 420, dur: 0.4, gain: 0.25, attack: 0.1 },
  ],
  guard: [
    note(520, 0, 0.45, 0.5), note(781, 0, 0.4, 0.35), note(1310, 0, 0.3, 0.2),
    { wave: 'noise', dur: 0.05, gain: 0.5, highpass: 3000 },
  ],
  charge: [
    { wave: 'saw', freq: 90, to: 260, dur: 0.3, gain: 0.5, attack: 0.05, curve: 1, lowpass: 900 },
    { wave: 'noise', dur: 0.3, gain: 0.7, attack: 0.1, lowpass: 1500 },
  ],
  roll: [{ wave: 'noise', dur: 0.22, gain: 1, attack: 0.04, lowpass: 2500, lowpassTo: 500, tremolo: 18 }],
  volley: [0, 0.06, 0.12].flatMap((at): Layer[] => [
    { wave: 'triangle', at, freq: 340, to: 160, dur: 0.09, gain: 0.5, curve: 3 },
    { wave: 'noise', at, dur: 0.12, gain: 0.45, highpass: 2000, lowpass: 6000 },
  ]),
  disarm: [
    { wave: 'square', freq: 1200, dur: 0.04, gain: 0.3, lowpass: 3000 },
    { wave: 'square', at: 0.09, freq: 900, dur: 0.04, gain: 0.3, lowpass: 3000 },
    note(660, 0.18, 0.12), note(990, 0.26, 0.25),
  ],
  fireball: [
    { wave: 'noise', dur: 0.6, gain: 1, attack: 0.08, curve: 1.5, lowpass: 2400, lowpassTo: 250 },
    { wave: 'saw', freq: 220, to: 55, dur: 0.55, gain: 0.45, attack: 0.02, lowpass: 700 },
  ],
  blink: [
    { wave: 'sine', freq: 300, to: 2400, dur: 0.16, gain: 0.6, curve: 0.8 },
    { wave: 'sine', at: 0.12, freq: 2000, to: 500, dur: 0.18, gain: 0.45 },
  ],
  barrier: [
    { wave: 'sine', freq: 330, dur: 0.6, gain: 0.45, attack: 0.15, curve: 1, vibrato: { rate: 9, depth: 0.02 } },
    { wave: 'sine', freq: 495, dur: 0.6, gain: 0.35, attack: 0.2, curve: 1 },
    { wave: 'triangle', freq: 990, to: 1320, dur: 0.45, gain: 0.15, attack: 0.1 },
  ],
  // Archer : un tir qui part avec un bond en arrière, une brume qui se referme, un clou qui cloue, la foudre, des mâchoires qui claquent, du poison qui bouillonne.
  retreat: [
    { wave: 'triangle', freq: 360, to: 160, dur: 0.1, gain: 0.6, curve: 3 },
    { wave: 'noise', at: 0.02, dur: 0.24, gain: 0.9, attack: 0.03, lowpass: 3000, lowpassTo: 600, highpass: 300 },
  ],
  camouflage: [
    { wave: 'sine', freq: 880, to: 330, dur: 0.7, gain: 0.35, attack: 0.15, curve: 1, vibrato: { rate: 7, depth: 0.03 } },
    { wave: 'noise', dur: 0.7, gain: 0.35, attack: 0.25, lowpass: 1800, lowpassTo: 300, tremolo: 6 },
  ],
  bind: [
    ...struck(760, 0, 0.18, 0.55),
    { wave: 'noise', dur: 0.03, gain: 0.8, highpass: 2000, curve: 3 },
    { wave: 'triangle', at: 0.04, freq: 140, to: 70, dur: 0.12, gain: 0.5, curve: 2 },
  ],
  thunder: [
    { wave: 'sine', freq: 2400, to: 160, dur: 0.14, gain: 0.7, curve: 1.2 },
    { wave: 'noise', dur: 0.12, gain: 1, highpass: 1500, curve: 3 },
    { wave: 'noise', at: 0.05, dur: 0.75, gain: 0.8, attack: 0.05, curve: 1.4, lowpass: 900, lowpassTo: 120 },
    { wave: 'saw', at: 0.04, freq: 110, to: 38, dur: 0.7, gain: 0.45, lowpass: 400 },
  ],
  huntertrap: [
    { wave: 'square', freq: 900, dur: 0.025, gain: 0.45, lowpass: 3500 },
    { wave: 'square', at: 0.07, freq: 700, dur: 0.025, gain: 0.45, lowpass: 3500 },
    { wave: 'square', at: 0.14, freq: 500, dur: 0.025, gain: 0.45, lowpass: 3500 },
    ...struck(1300, 0.19, 0.2, 0.4),
  ],
  poison: [
    { wave: 'noise', dur: 0.55, gain: 0.8, attack: 0.1, lowpass: 3200, lowpassTo: 700, highpass: 500, tremolo: 24 },
    { wave: 'sine', freq: 420, to: 180, dur: 0.5, gain: 0.35, vibrato: { rate: 18, depth: 0.12 } },
  ],
  // Épéiste : le sol qui tremble, un coup de lame immense, un souffle qui rend la vie, un grondement de sang, une montée de rage, un chœur de lumière.
  quake: [
    { wave: 'sine', freq: 90, to: 38, dur: 0.7, gain: 0.9, curve: 1.2 },
    { wave: 'noise', dur: 0.6, gain: 0.8, attack: 0.02, curve: 1.6, lowpass: 700, lowpassTo: 140 },
    { wave: 'triangle', at: 0.05, freq: 160, to: 60, dur: 0.3, gain: 0.5, curve: 2 },
  ],
  deathblow: [
    { wave: 'noise', dur: 0.2, gain: 0.7, attack: 0.15, highpass: 600, lowpass: 3500, lowpassTo: 1200 },
    { wave: 'saw', freq: 220, to: 50, dur: 0.25, gain: 0.4, lowpass: 900 },
    ...struck(520, 0.22, 0.4, 0.8),
    { wave: 'noise', at: 0.22, dur: 0.35, gain: 0.7, curve: 2, lowpass: 1500, lowpassTo: 200 },
  ],
  secondwind: [
    { wave: 'sine', freq: 392, dur: 0.7, gain: 0.35, attack: 0.1, curve: 1 },
    { wave: 'sine', at: 0.1, freq: 523, dur: 0.6, gain: 0.3, attack: 0.1, curve: 1 },
    { wave: 'sine', at: 0.2, freq: 659, dur: 0.55, gain: 0.25, attack: 0.1, curve: 1 },
  ],
  bloodlust: [
    { wave: 'saw', freq: 70, to: 55, dur: 0.7, gain: 0.5, lowpass: 500, vibrato: { rate: 12, depth: 0.08 } },
    { wave: 'noise', dur: 0.6, gain: 0.35, attack: 0.2, lowpass: 900, lowpassTo: 300, tremolo: 14 },
  ],
  fury: [
    { wave: 'saw', freq: 110, to: 330, dur: 0.5, gain: 0.45, attack: 0.05, lowpass: 1800, curve: 1.4 },
    { wave: 'square', freq: 220, to: 440, dur: 0.4, gain: 0.25, attack: 0.05, lowpass: 2200 },
    { wave: 'noise', at: 0.35, dur: 0.15, gain: 0.7, highpass: 1200, curve: 3 },
  ],
  divine: [
    { wave: 'sine', freq: 523, dur: 0.9, gain: 0.3, attack: 0.15, curve: 1, vibrato: { rate: 5, depth: 0.01 } },
    { wave: 'sine', freq: 784, dur: 0.9, gain: 0.25, attack: 0.2, curve: 1 },
    { wave: 'triangle', at: 0.25, freq: 1568, to: 1760, dur: 0.5, gain: 0.12, attack: 0.1 },
  ],
  // Mage : le givre qui se fige, la foudre qui saute, une aspiration, une voix qui s'impose, un chant apaisant, un temps qui se fige.
  frostnova: [
    { wave: 'sine', freq: 1800, to: 700, dur: 0.5, gain: 0.35, curve: 1.3, vibrato: { rate: 14, depth: 0.04 } },
    { wave: 'noise', dur: 0.45, gain: 0.5, attack: 0.04, highpass: 3000, curve: 1.8 },
    { wave: 'triangle', at: 0.05, freq: 520, to: 260, dur: 0.35, gain: 0.3, curve: 2 },
  ],
  chainlightning: [
    { wave: 'saw', freq: 2600, to: 400, dur: 0.12, gain: 0.5, curve: 1.2 },
    { wave: 'noise', dur: 0.08, gain: 0.9, highpass: 2000, curve: 3 },
    { wave: 'saw', at: 0.1, freq: 2200, to: 300, dur: 0.1, gain: 0.45, curve: 1.2 },
    { wave: 'noise', at: 0.1, dur: 0.08, gain: 0.8, highpass: 2000, curve: 3 },
    { wave: 'saw', at: 0.2, freq: 1800, to: 250, dur: 0.1, gain: 0.4, curve: 1.2 },
  ],
  rift: [
    { wave: 'sine', freq: 90, to: 400, dur: 0.9, gain: 0.5, attack: 0.1, curve: 1.6 },
    { wave: 'noise', dur: 0.9, gain: 0.45, attack: 0.3, lowpass: 400, lowpassTo: 2400, curve: 1 },
  ],
  dominate: [
    { wave: 'sine', freq: 196, dur: 0.8, gain: 0.4, attack: 0.1, curve: 1, vibrato: { rate: 6, depth: 0.03 } },
    { wave: 'sine', freq: 207, dur: 0.8, gain: 0.35, attack: 0.1, curve: 1, vibrato: { rate: 6.5, depth: 0.03 } },
    { wave: 'noise', at: 0.15, dur: 0.5, gain: 0.2, lowpass: 900, tremolo: 10 },
  ],
  sanctuary: [
    { wave: 'sine', freq: 440, dur: 0.9, gain: 0.3, attack: 0.2, curve: 1 },
    { wave: 'sine', at: 0.15, freq: 554, dur: 0.85, gain: 0.25, attack: 0.2, curve: 1 },
    { wave: 'sine', at: 0.3, freq: 659, dur: 0.8, gain: 0.2, attack: 0.2, curve: 1 },
  ],
  timebreak: [
    { wave: 'sine', freq: 880, to: 55, dur: 0.9, gain: 0.5, curve: 1.8 },
    { wave: 'noise', dur: 0.5, gain: 0.5, attack: 0.02, lowpass: 3000, lowpassTo: 200, curve: 1.5 },
    ...struck(2100, 0.0, 0.5, 0.25),
  ],
  hurt: [
    { wave: 'square', freq: 220, to: 80, dur: 0.22, gain: 0.55, lowpass: 1400 },
    { wave: 'noise', dur: 0.09, gain: 0.8, lowpass: 1800, curve: 3 },
  ],
  'barrier-hit': [
    { wave: 'sine', freq: 760, to: 380, dur: 0.22, gain: 0.7, vibrato: { rate: 30, depth: 0.05 } },
    { wave: 'noise', dur: 0.05, gain: 0.3, highpass: 2500 },
  ],

  // Barricades et gardiens
  'wood-hit': [
    { wave: 'triangle', freq: 190, to: 110, dur: 0.1, gain: 0.9, curve: 3 },
    { wave: 'noise', dur: 0.05, gain: 0.6, lowpass: 2200, curve: 3 },
  ],
  'wood-break': [
    { wave: 'noise', dur: 0.35, gain: 1, lowpass: 3000, lowpassTo: 600, tremolo: 27 },
    { wave: 'triangle', freq: 160, to: 55, dur: 0.22, gain: 0.8 },
  ],
  'enemy-hit': [
    { wave: 'square', freq: 310, to: 190, dur: 0.08, gain: 0.45, lowpass: 2500, curve: 3 },
    { wave: 'noise', dur: 0.06, gain: 0.8, highpass: 900, lowpass: 5000, curve: 3 },
  ],
  'enemy-down': [
    { wave: 'saw', freq: 280, to: 55, dur: 0.4, gain: 0.55, lowpass: 1300, vibrato: { rate: 14, depth: 0.08 } },
    { wave: 'noise', at: 0.22, dur: 0.18, gain: 0.6, lowpass: 700 },
  ],
  alert: muffled(3500, [note(880, 0, 0.09, 0.5, 'square'), note(1320, 0.09, 0.2, 0.5, 'square')]),
  'enemy-swing': [{ wave: 'noise', dur: 0.17, gain: 1, attack: 0.06, lowpass: 600, lowpassTo: 2200, highpass: 250 }],
  'enemy-arrow': [
    { wave: 'triangle', freq: 210, to: 100, dur: 0.11, gain: 0.7, curve: 3 },
    { wave: 'noise', at: 0.02, dur: 0.18, gain: 0.45, attack: 0.04, highpass: 1500, lowpass: 4000 },
  ],
  'enemy-bolt': [
    { wave: 'saw', freq: 420, to: 140, dur: 0.28, gain: 0.5, lowpass: 1800, vibrato: { rate: 26, depth: 0.12 } },
    { wave: 'sine', freq: 210, to: 90, dur: 0.28, gain: 0.45 },
  ],
  heal: [note(523, 0, 0.2, 0.4, 'sine'), note(659, 0.08, 0.2, 0.4, 'sine'), note(784, 0.16, 0.32, 0.4, 'sine')],

  // Pièges
  spikes: [
    { wave: 'noise', dur: 0.09, gain: 0.8, highpass: 2500, curve: 3 },
    { wave: 'triangle', freq: 1500, to: 1100, dur: 0.12, gain: 0.35, curve: 3 },
  ],
  fire: [
    { wave: 'noise', dur: 0.85, gain: 1, attack: 0.12, curve: 0.8, lowpass: 1600, lowpassTo: 900, highpass: 120, tremolo: 13 },
    { wave: 'noise', dur: 0.85, gain: 0.4, attack: 0.2, curve: 0.8, lowpass: 500 },
  ],
  'gate-close': [
    { wave: 'noise', dur: 0.12, gain: 0.5, highpass: 1200, lowpass: 4000, tremolo: 40 },
    { wave: 'square', at: 0.11, freq: 130, to: 70, dur: 0.25, gain: 0.7, lowpass: 900 },
    { wave: 'triangle', at: 0.11, freq: 620, dur: 0.3, gain: 0.25 },
  ],
  'gate-open': [{ wave: 'noise', dur: 0.32, gain: 0.8, attack: 0.05, curve: 1, highpass: 700, lowpass: 2600, tremolo: 24 }],
  blade: [{ wave: 'noise', dur: 0.3, gain: 1, attack: 0.14, curve: 1.4, highpass: 2200, lowpass: 3500, lowpassTo: 7000 }],
  glue: [
    { wave: 'sine', freq: 240, to: 75, dur: 0.22, gain: 0.8, vibrato: { rate: 22, depth: 0.25 } },
    { wave: 'noise', dur: 0.2, gain: 0.35, lowpass: 800, tremolo: 16 },
  ],
  explosion: [
    { wave: 'noise', dur: 0.95, gain: 1, lowpass: 3500, lowpassTo: 120, curve: 2.2 },
    { wave: 'sine', freq: 120, to: 32, dur: 0.7, gain: 1 },
    { wave: 'noise', dur: 0.06, gain: 0.8, highpass: 1500 },
  ],

  // Fin du raid et chrono
  victory: [
    note(523, 0, 0.18), note(659, 0.12, 0.18), note(784, 0.24, 0.18), note(1047, 0.38, 0.7, 0.55),
    note(659, 0.38, 0.7, 0.3), note(784, 0.38, 0.7, 0.3),
    // pièces qui tintent
    ...[0.55, 0.63, 0.7, 0.79, 0.86].map((at, i): Layer => ({ wave: 'sine', at, freq: 2350 + (i % 3) * 290, dur: 0.14, gain: 0.18, curve: 3 })),
  ],
  defeat: [
    ...muffled(1500, [note(392, 0, 0.25, 0.5, 'saw'), note(330, 0.2, 0.25, 0.5, 'saw'), note(262, 0.4, 0.3, 0.5, 'saw'), note(196, 0.62, 0.75, 0.55, 'saw')]),
    { wave: 'sine', at: 0.62, freq: 98, dur: 0.75, gain: 0.5 },
  ],
  timeout: muffled(2000, [note(440, 0, 0.3, 0.5, 'square'), note(440, 0.34, 0.3, 0.5, 'square'), note(294, 0.68, 0.6, 0.55, 'square')]),
  countdown: [{ wave: 'sine', freq: 1040, dur: 0.09, gain: 0.7, curve: 2.5 }],

  // Menus et éditeur
  // Menus et éditeur : du métal et de la pierre.
  click: [
    // Un loquet : un déclic sec et son petit corps grave.
    { wave: 'noise', dur: 0.018, gain: 0.6, highpass: 2500, curve: 3 },
    { wave: 'square', freq: 1900, to: 1500, dur: 0.018, gain: 0.25, lowpass: 5000, curve: 3 },
    { wave: 'triangle', freq: 190, to: 120, dur: 0.06, gain: 0.55, curve: 3 },
  ],
  select: [
    ...struck(740, 0, 0.16, 0.55),
    { wave: 'noise', dur: 0.012, gain: 0.4, highpass: 4000, curve: 3 },
  ],
  toggle: [0, 0.055].flatMap((at, i): Layer[] => [
    { wave: 'noise', at, dur: 0.016, gain: 0.55, highpass: 1800, curve: 3 },
    { wave: 'triangle', at, freq: i === 0 ? 320 : 430, dur: 0.045, gain: 0.6, curve: 3 },
  ]),
  raid: [
    // La chaîne défile, puis la herse tombe et résonne.
    { wave: 'noise', dur: 0.5, gain: 0.45, attack: 0.08, curve: 0.6, highpass: 1400, lowpass: 5000, tremolo: 26 },
    { wave: 'square', freq: 210, to: 150, dur: 0.5, gain: 0.12, curve: 0.6, lowpass: 900, tremolo: 26 },
    { wave: 'sine', at: 0.5, freq: 95, to: 38, dur: 0.55, gain: 1.1, curve: 2.5 },
    { wave: 'noise', at: 0.5, dur: 0.28, gain: 0.9, lowpass: 1500, lowpassTo: 200, curve: 2.5 },
    ...struck(150, 0.5, 0.9, 0.4),
  ],
  place: [
    { wave: 'sine', freq: 150, to: 62, dur: 0.14, gain: 1, curve: 2.5 },
    { wave: 'noise', dur: 0.05, gain: 0.55, lowpass: 1100, curve: 3 },
    ...struck(520, 0.004, 0.09, 0.12),
  ],
  erase: [
    { wave: 'noise', dur: 0.2, gain: 0.85, attack: 0.02, lowpass: 2600, lowpassTo: 420, highpass: 220, tremolo: 32 },
    { wave: 'triangle', freq: 110, to: 60, dur: 0.14, gain: 0.45, curve: 2 },
  ],
  upgrade: [
    // Deux coups d'enclume, puis le gong.
    ...anvil(0), ...anvil(0.22),
    ...struck(196, 0.44, 1.05, 0.75),
    { wave: 'noise', at: 0.44, dur: 0.6, gain: 0.18, attack: 0.05, highpass: 4000 },
  ],
  publish: [
    ...struck(147, 0, 1.4, 0.9),
    ...struck(220, 0.16, 1.2, 0.45),
    { wave: 'sine', freq: 73, dur: 1.2, gain: 0.55, attack: 0.02, curve: 1.6 },
    { wave: 'noise', dur: 0.12, gain: 0.35, lowpass: 2000, curve: 3 },
  ],
  // Atelier
  hire: [
    // Un coup d'enclume, puis deux notes : un travailleur de plus au travail.
    ...anvil(0), note(660, 0.13, 0.22, 0.4), note(880, 0.2, 0.2, 0.3),
  ],
  descend: [
    // Un grondement de roche qui s'enfonce.
    { wave: 'noise', dur: 0.85, gain: 1, attack: 0.1, curve: 1.4, lowpass: 700, lowpassTo: 120, highpass: 60, tremolo: 14 },
    { wave: 'sine', freq: 95, to: 40, dur: 0.8, gain: 0.7, attack: 0.05, curve: 1.6 },
  ],
  warehouse: [
    ...struck(260, 0, 0.4, 0.7), { wave: 'noise', dur: 0.06, gain: 0.5, lowpass: 1800, curve: 3 }, ...struck(390, 0.1, 0.3, 0.35),
  ],
  error: [
    // Un fer sourd et faux.
    ...muffled(900, [
      { wave: 'square', freq: 110, dur: 0.16, gain: 0.55, curve: 2 },
      { wave: 'square', freq: 117, dur: 0.16, gain: 0.55, curve: 2 },
      { wave: 'square', at: 0.14, freq: 92, dur: 0.22, gain: 0.55, curve: 2 },
      { wave: 'square', at: 0.14, freq: 98, dur: 0.22, gain: 0.55, curve: 2 },
    ]),
    { wave: 'noise', dur: 0.03, gain: 0.3, lowpass: 2500, curve: 3 },
  ],
}
