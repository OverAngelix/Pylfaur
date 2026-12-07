// Générateur mulberry32. L'état tient dans un entier 32 bits, donc il se copie,
// se compare et se hache facilement.
export interface Rng {
  state: number
}

export function createRng(seed: number): Rng {
  return { state: seed >>> 0 }
}

export function nextU32(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0
  let t = rng.state
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return (t ^ (t >>> 14)) >>> 0
}

// Entier dans [0, maxExclusive[. Le léger biais du modulo est sans importance ici.
export function nextInt(rng: Rng, maxExclusive: number): number {
  return nextU32(rng) % maxExclusive
}
