import { render } from './synth.ts'
import type { Layer } from './synth.ts'

// La musique des menus : la citadelle la nuit, en ré mineur. Une nappe grave, des tambours de guerre lents, une cloche et un cor
// lointain, avec quelques impulsions claires pour le côté futuriste. Douze mesures qui bouclent, peu chargées pour ne pas lasser.
export const MUSIC_SAMPLE_RATE = 16000
export const BPM = 64
const BEAT = 60 / BPM
const BAR = 4 * BEAT

// Numéro de note MIDI → fréquence (69 = la 440 Hz).
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

// Une nappe par deux mesures : [basse, quinte ou couleur de l'accord].
const DRONES: readonly (readonly [number, number])[] = [[38, 45], [38, 45], [34, 41], [31, 38], [38, 45], [33, 40]]

// Le cor : [mesure, temps de départ, durée en temps, note]. Il se tait souvent.
const HORN: readonly (readonly [number, number, number, number])[] = [
  [2, 0, 3, 57], [2, 3, 1, 60], [3, 0, 4, 62],
  [4, 0, 3, 65], [4, 3, 1, 64], [5, 0, 4, 62],
  [8, 0, 2, 65], [8, 2, 2, 67], [9, 0, 4, 69],
  [10, 0, 3, 65], [10, 3, 1, 64], [11, 0, 4, 61],
]

// Les impulsions claires : une mesure sur deux dans la seconde moitié.
const PULSES: readonly (readonly [number, readonly number[]])[] = [[6, [74, 81, 77, 81]], [7, [74, 82, 77, 82]], [10, [74, 81, 77, 84]]]

const BELL_BARS = [0, 4, 8]

export function menuMusicLayers(): Layer[] {
  const layers: Layer[] = []

  DRONES.forEach(([bass, fifth], i) => {
    const at = i * 2 * BAR
    const dur = 2 * BAR * 1.18
    layers.push({ wave: 'saw', at, dur, freq: hz(bass), gain: 0.14, attack: 1.6, curve: 0.5, lowpass: 700 })
    // Légèrement désaccordée : la nappe bat lentement.
    layers.push({ wave: 'saw', at, dur, freq: hz(bass) * 1.006, gain: 0.1, attack: 2, curve: 0.5, lowpass: 600 })
    layers.push({ wave: 'sine', at, dur, freq: hz(fifth), gain: 0.09, attack: 1.8, curve: 0.6 })
    // Le médium, seul à rester audible sur un téléphone.
    for (const note of [bass + 24, fifth + 12]) layers.push({ wave: 'triangle', at, dur, freq: hz(note), gain: 0.085, attack: 1.8, curve: 0.6, vibrato: { rate: 4, depth: 0.004 } })
  })

  // Tambour : fort sur le premier temps, un coup retenu avant la mesure suivante ; il s'ajoute au milieu une mesure sur deux.
  for (let bar = 0; bar < 12; bar++) {
    const hits: [number, number][] = [[0, 1], [3.5, 0.45]]
    if (bar % 2 === 1) hits.push([2, 0.6])
    for (const [beat, strength] of hits) {
      const at = bar * BAR + beat * BEAT
      layers.push({ wave: 'sine', at, freq: 150, to: 48, dur: 0.6, gain: 0.34 * strength, curve: 3 })
      layers.push({ wave: 'noise', at, dur: 0.22, gain: 0.34 * strength, lowpass: 1400, lowpassTo: 250, curve: 3 })
    }
  }

  for (const bar of BELL_BARS) {
    for (const [ratio, level, hold] of [[1, 1, 1], [2.76, 0.4, 0.55], [5.4, 0.18, 0.3]]) {
      layers.push({ wave: 'sine', at: bar * BAR, freq: hz(62) * ratio!, dur: 2.4 * BAR * hold! * 0.6, gain: 0.22 * level!, attack: 0.004, curve: 2.2 })
    }
  }

  for (const [bar, beat, length, note] of HORN) {
    const at = bar * BAR + beat * BEAT
    layers.push({ wave: 'triangle', at, dur: length * BEAT, freq: hz(note), gain: 0.27, attack: 0.28, curve: 0.6, vibrato: { rate: 4.5, depth: 0.005 } })
    layers.push({ wave: 'saw', at, dur: length * BEAT, freq: hz(note), gain: 0.1, attack: 0.4, curve: 0.7, lowpass: 1800 })
  }

  for (const [bar, notes] of PULSES) {
    notes.forEach((note, i) => {
      const at = bar * BAR + i * BEAT
      layers.push({ wave: 'sine', at, dur: 0.5, freq: hz(note), gain: 0.09, attack: 0.004, curve: 4 })
      // Son écho, plus faible, comme dans une grande salle.
      layers.push({ wave: 'sine', at: at + 0.42, dur: 0.4, freq: hz(note), gain: 0.033, attack: 0.004, curve: 4 })
    })
  }

  return layers
}

export const LOOP_SECONDS = 12 * BAR

// Les notes qui débordent de la fin sont reportées au début : la boucle s'enchaîne sans coupure.
export function renderMenuMusic(sampleRate: number = MUSIC_SAMPLE_RATE): Float32Array {
  const full = render(menuMusicLayers(), sampleRate)
  const loop = new Float32Array(Math.round(LOOP_SECONDS * sampleRate))
  full.forEach((sample, i) => (loop[i % loop.length]! += sample))
  return loop
}
