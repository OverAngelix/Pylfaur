import type { Guardian, RaidState } from './types.ts'

// Statuts des gardiens : des minuteurs en ticks sur chaque gardien. Une compétence les pose, `tickStatuses` les décompte à chaque tick, et
// `guardians.ts` les lit : un gardien étourdi ne fait rien, un gardien immobilisé ne bouge plus mais attaque encore, un gardien ralenti avance
// deux fois moins vite, un gardien empoisonné perd de la vie chaque seconde.
export const POISON_PERIOD = 30

// Un nouveau statut ne s'ajoute pas à l'ancien : on garde le plus long.
export function stunGuardian(g: Guardian, ticks: number): void {
  g.stunTicks = Math.max(g.stunTicks, ticks)
}

export function rootGuardian(g: Guardian, ticks: number): void {
  g.rootTicks = Math.max(g.rootTicks, ticks)
}

export function slowGuardian(g: Guardian, ticks: number): void {
  g.slowTicks = Math.max(g.slowTicks, ticks)
}

// Poison : `ticks` de durée (un multiple de POISON_PERIOD fait un nombre rond de coups), `tenths` dixièmes de point de vie perdus à chaque seconde.
export function poisonGuardian(g: Guardian, ticks: number, tenths: number): void {
  g.poisonTicks = Math.max(g.poisonTicks, ticks)
  g.poisonTenths = Math.max(g.poisonTenths, tenths)
}

// Brûlure : comme le poison, un minuteur à part ; poison et brûlure frappent chacun à leur tour, et leurs dégâts s'ajoutent.
export function burnGuardian(g: Guardian, ticks: number, tenths: number): void {
  g.burnTicks = Math.max(g.burnTicks, ticks)
  g.burnTenths = Math.max(g.burnTenths, tenths)
}

export const hasStatus = (g: Guardian): boolean => g.stunTicks > 0 || g.rootTicks > 0 || g.slowTicks > 0 || g.poisonTicks > 0 || g.burnTicks > 0

// Décompte d'un tick, et coup de poison à chaque seconde écoulée. Le poison ignore le triangle : c'est un mal qui ronge, pas un coup.
export function tickStatuses(state: RaidState, g: Guardian): void {
  if (g.stunTicks > 0) g.stunTicks--
  if (g.rootTicks > 0) g.rootTicks--
  if (g.slowTicks > 0) g.slowTicks--
  if (g.poisonTicks > 0) {
    g.poisonTicks--
    if (g.poisonTicks % POISON_PERIOD === 0) {
      g.hp = Math.max(0, g.hp - g.poisonTenths)
      g.alerted = true
      g.hitTick = state.tick
    }
    if (g.poisonTicks === 0) g.poisonTenths = 0
  }
  if (g.burnTicks > 0) {
    g.burnTicks--
    if (g.burnTicks % POISON_PERIOD === 0) {
      g.hp = Math.max(0, g.hp - g.burnTenths)
      g.alerted = true
      g.hitTick = state.tick
    }
    if (g.burnTicks === 0) g.burnTenths = 0
  }
}
