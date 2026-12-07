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
  for (const b of state.barricades) push(b.hp)
  for (const t of state.traps) push(t.phase)
  return h >>> 0
}
