import { render } from './synth.ts'
import type { Layer } from './synth.ts'

// La musique des menus : une petite ballade en la mineur, seize mesures qui bouclent. Calme, pour ne pas lasser.
export const MUSIC_SAMPLE_RATE = 16000
export const BPM = 84
const BEAT = 60 / BPM
const BAR = 4 * BEAT

// Numéro de note MIDI → fréquence (69 = la 440 Hz).
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

interface Chord {
  bass: number
  notes: readonly [number, number, number]
}
const Am: Chord = { bass: 45, notes: [57, 60, 64] }
const F: Chord = { bass: 41, notes: [57, 60, 65] }
const C: Chord = { bass: 48, notes: [55, 60, 64] }
const G: Chord = { bass: 43, notes: [55, 59, 62] }
const E: Chord = { bass: 40, notes: [56, 59, 64] }

const CHORDS: readonly Chord[] = [Am, F, C, G, Am, F, G, Am, F, C, G, Am, F, C, E, E]

// La mélodie, mesure par mesure : [temps de départ, durée en temps, note].
type Phrase = readonly (readonly [number, number, number])[]
const MELODY: readonly Phrase[] = [
  [[0, 2, 76], [2, 1, 74], [3, 1, 72]],
  [[0, 3, 69], [3, 1, 72]],
  [[0, 2, 76], [2, 2, 79]],
  [[0, 4, 74]],
  [[0, 2, 76], [2, 1, 74], [3, 1, 72]],
  [[0, 2, 69], [2, 2, 72]],
  [[0, 1, 74], [1, 1, 72], [2, 2, 71]],
  [[0, 4, 69]],
  [[0, 1, 72], [1, 1, 74], [2, 2, 77]],
  [[0, 3, 76], [3, 1, 72]],
  [[0, 2, 74], [2, 2, 79]],
  [[0, 4, 76]],
  [[0, 1, 77], [1, 1, 76], [2, 2, 72]],
  [[0, 2, 76], [2, 2, 67]],
  [[0, 3, 71], [3, 1, 74]],
  [[0, 2, 76], [2, 2, 71]],
]

// Accompagnement pincé : la position dans l'accord de chaque croche.
const ARPEGGIO = [0, 1, 2, 1, 0, 1, 2, 1]

export function menuMusicLayers(): Layer[] {
  const layers: Layer[] = []
  CHORDS.forEach((chord, bar) => {
    const start = bar * BAR
    for (const beat of [0, 2]) {
      layers.push({ wave: 'triangle', at: start + beat * BEAT, dur: 1.9 * BEAT, freq: hz(chord.bass), gain: 0.32, attack: 0.02, curve: 1.2 })
    }
    for (const note of chord.notes) layers.push({ wave: 'sine', at: start, dur: BAR * 1.15, freq: hz(note), gain: 0.07, attack: 0.5, curve: 0.7 })
    ARPEGGIO.forEach((position, i) => {
      layers.push({ wave: 'triangle', at: start + (i * BEAT) / 2, dur: BEAT * 0.9, freq: hz(chord.notes[position]! + 12), gain: 0.09, attack: 0.005, curve: 3, lowpass: 2500 })
    })
    for (const [at, length, note] of MELODY[bar]!) {
      // Une flûte : attaque douce, léger vibrato.
      layers.push({ wave: 'sine', at: start + at * BEAT, dur: length * BEAT, freq: hz(note), gain: 0.2, attack: 0.07, curve: 0.8, vibrato: { rate: 5, depth: 0.006 } })
      layers.push({ wave: 'triangle', at: start + at * BEAT, dur: length * BEAT, freq: hz(note), gain: 0.05, attack: 0.09, curve: 1 })
    }
  })
  return layers
}

export const LOOP_SECONDS = CHORDS.length * BAR

// Les notes qui débordent de la fin sont reportées au début : la boucle s'enchaîne sans coupure.
export function renderMenuMusic(sampleRate: number = MUSIC_SAMPLE_RATE): Float32Array {
  const full = render(menuMusicLayers(), sampleRate)
  const loop = new Float32Array(Math.round(LOOP_SECONDS * sampleRate))
  full.forEach((sample, i) => (loop[i % loop.length]! += sample))
  return loop
}
