// Petit synthétiseur hors ligne : des couches (onde ou bruit) → des échantillons → un fichier WAV.
// Sert uniquement à fabriquer les sons de départ ; le jeu, lui, ne lit que des fichiers.

export const SAMPLE_RATE = 22050

export interface Layer {
  wave: 'sine' | 'triangle' | 'square' | 'saw' | 'noise'
  // Départ et durée, en secondes.
  at?: number
  dur: number
  // Fréquence au départ et à la fin (glissando) ; sans effet pour le bruit.
  freq?: number
  to?: number
  gain: number
  // Montée, en secondes (très courte par défaut : un coup sec).
  attack?: number
  // Forme de la descente : 1 = linéaire, plus grand = plus percussif, plus petit = plus tenu.
  curve?: number
  // Filtres, avec glissando possible pour le passe-bas.
  lowpass?: number
  lowpassTo?: number
  highpass?: number
  // Vibrato : vitesse en Hz, profondeur en part de la fréquence.
  vibrato?: { rate: number; depth: number }
  // Hachage de l'amplitude (flammes, grincements), en Hz.
  tremolo?: number
}

// Bruit reproductible : regénérer un son donne le même fichier.
function noiseSource(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return (s / 0xffffffff) * 2 - 1
  }
}

const sweep = (from: number, to: number, t: number) => from * Math.pow(to / from, t)

function oscillator(wave: Layer['wave'], phase: number): number {
  const p = phase - Math.floor(phase)
  if (wave === 'sine') return Math.sin(p * 2 * Math.PI)
  if (wave === 'triangle') return 1 - 4 * Math.abs(p - 0.5)
  if (wave === 'square') return p < 0.5 ? 1 : -1
  return p * 2 - 1
}

export function render(layers: readonly Layer[], sampleRate: number = SAMPLE_RATE): Float32Array {
  const length = Math.ceil(Math.max(...layers.map((l) => (l.at ?? 0) + l.dur)) * sampleRate)
  const out = new Float32Array(length)
  layers.forEach((layer, index) => {
    const start = Math.round((layer.at ?? 0) * sampleRate)
    const count = Math.round(layer.dur * sampleRate)
    const attack = layer.attack ?? 0.003
    const curve = layer.curve ?? 2
    const noise = noiseSource(0x9e3779b9 * (index + 1))
    const low = [0, 0]
    let high = 0
    let highInput = 0
    let phase = 0
    for (let i = 0; i < count && start + i < length; i++) {
      const t = i / count
      const time = i / sampleRate
      let value: number
      if (layer.wave === 'noise') value = noise()
      else {
        const base = sweep(layer.freq ?? 440, layer.to ?? layer.freq ?? 440, t)
        const vibrato = layer.vibrato ? 1 + layer.vibrato.depth * Math.sin(2 * Math.PI * layer.vibrato.rate * time) : 1
        phase += (base * vibrato) / sampleRate
        value = oscillator(layer.wave, phase)
      }
      if (layer.lowpass) {
        const cutoff = sweep(layer.lowpass, layer.lowpassTo ?? layer.lowpass, t)
        const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate)
        low[0]! += a * (value - low[0]!)
        low[1]! += a * (low[0]! - low[1]!)
        value = low[1]!
      }
      if (layer.highpass) {
        const rc = 1 / (2 * Math.PI * layer.highpass)
        const a = rc / (rc + 1 / sampleRate)
        high = a * (high + value - highInput)
        highInput = value
        value = high
      }
      let envelope = Math.min(1, time / attack) * Math.pow(1 - t, curve)
      if (layer.tremolo) envelope *= 0.6 + 0.4 * Math.sign(Math.sin(2 * Math.PI * layer.tremolo * time))
      out[start + i]! += value * envelope * layer.gain
    }
  })
  return out
}

// Niveau commun à tous les fichiers : la différence de volume se règle dans la table des sons.
export function normalize(samples: Float32Array, peak = 0.9): Float32Array {
  let max = 0
  for (const s of samples) max = Math.max(max, Math.abs(s))
  if (max === 0) return samples
  return samples.map((s) => (s * peak) / max)
}

// WAV PCM 16 bits mono.
export function encodeWav(samples: Float32Array, sampleRate: number = SAMPLE_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  view.setUint32(4, bytes.length - 8, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true))
  return bytes
}
