// Cadence fixe de la simulation, identique côté client et serveur.
export const TICK_RATE = 30

export { UNIT, isqrt } from './fixed.ts'
export { createRng, nextU32, nextInt } from './rng.ts'
export type { Rng } from './rng.ts'
