import { hasStatus } from './statuses.ts'
import { BUFF_KEYS } from './types.ts'
import type { RaidState, RaidStatus } from './types.ts'

const STATUS_CODE: Record<RaidStatus, number> = { running: 0, won: 1, dead: 2, timeout: 3 }

// Empreinte FNV-1a 32 bits de tout l'état : client et serveur la comparent pour savoir
// s'ils ont joué exactement le même raid.
export function hashState(state: RaidState): number {
  let h = 0x811c9dc5
  const push = (value: number): void => {
    for (let i = 0; i < 4; i++) h = Math.imul(h ^ ((value >>> (i * 8)) & 0xff), 0x01000193)
  }

  push(state.tick)
  push(STATUS_CODE[state.status])
  push(state.rng.state)
  const hero = state.hero
  push(hero.x)
  push(hero.y)
  push(hero.hp)
  push(hero.attackCooldown)
  push(hero.invulnTicks)
  // Seulement en cours : les raids d'avant la salve qui immobilise gardent leur empreinte.
  if (hero.rootTicks > 0) push(hero.rootTicks)
  if (hero.charging) push(1)
  if (hero.damageCarry > 0) push(hero.damageCarry)
  for (const b of state.barricades) push(b.hp)
  for (const t of state.traps) push(t.phase)
  // Les compétences ne comptent dans l'empreinte que quand elles sont en jeu : un raid sans compétence garde la sienne.
  const skillsActive =
    hero.skillCooldowns.some((c) => c > 0) || hero.dashTicks > 0 || hero.barrier > 0 || hero.barrierTicks > 0 || hero.camoTicks > 0 || hero.bindArrows > 0 ||
    hero.hasteTicks > 0 || hero.nextArrow > 0 || hero.chargeWindow.some((w) => w > 0) || hero.volleyLeft > 0 ||
    state.traps.some((t) => t.disabledTicks > 0 || t.spent || t.turnedTicks > 0)
  if (skillsActive) {
    for (const c of hero.skillCooldowns) push(c)
    push(hero.dashTicks)
    push(hero.barrier)
    push(hero.barrierTicks)
    for (const t of state.traps) {
      push(t.disabledTicks)
      push(t.spent ? 1 : 0)
      if (t.turnedTicks > 0) push(t.turnedTicks)
    }
    // Camouflage et flèches entravantes : seulement en cours, pour que les raids d'avant gardent leur empreinte.
    if (hero.camoTicks > 0 || hero.bindArrows > 0 || hero.hasteTicks > 0 || hero.nextArrow > 0 || hero.chargeWindow.some((w) => w > 0) || hero.volleyLeft > 0) {
      push(hero.camoTicks)
      push(hero.bindArrows)
      push(hero.bindRoot)
      push(hero.camoFresh)
      push(hero.hasteTicks)
      push(hero.hastePercent)
      push(hero.nextArrow)
      for (const left of hero.chargeLeft) push(left)
      for (const window of hero.chargeWindow) push(window)
      push(hero.volleyLeft)
    }
  }
  // Effets de durée (Soif de sang, Fureur, soin étalé…) et alliés : seulement quand l'un d'eux est actif.
  if (BUFF_KEYS.some((key) => hero.buffs[key] !== 0)) for (const key of BUFF_KEYS) push(hero.buffs[key])
  if (state.allies.length > 0) {
    push(state.allies.length)
    for (const a of state.allies) {
      push(a.x)
      push(a.y)
      push(a.ticks)
      push(a.cooldown)
    }
  }
  // Gardiens et projectiles : seulement s'il y en a, pour que les châteaux sans gardien gardent leur empreinte.
  if (state.guardians.length > 0) {
    for (const g of state.guardians) {
      push(g.x)
      push(g.y)
      push(g.hp)
      push(g.alerted ? 1 : 0)
      push(g.cooldown)
      // Seulement tant qu'un statut est actif : les raids sans statut gardent leur empreinte.
      if (hasStatus(g)) {
        push(g.stunTicks)
        push(g.rootTicks)
        push(g.slowTicks)
        push(g.poisonTicks)
        push(g.poisonTenths)
        push(g.burnTicks)
        push(g.burnTenths)
        if (g.dominateTicks > 0) {
          push(g.dominateTicks)
          push(g.dominateBlast)
          push(g.dominatePower)
        }
      }
    }
    push(state.projectiles.length)
    for (const p of state.projectiles) {
      push(p.x)
      push(p.y)
      push(p.ticks)
    }
  }
  if (state.zones.length > 0) {
    push(state.zones.length)
    for (const z of state.zones) {
      push(z.x)
      push(z.y)
      push(z.ticks)
      push(z.timer)
    }
  }
  return h >>> 0
}
