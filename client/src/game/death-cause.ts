import { GUARDIANS, HERO_AFFINITY, TICK_RATE, TRAPS, UNIT, isTrapActive, matchup } from '@pylfaur/sim'
import type { GuardianKind, RaidState, RaidStatus, TrapKind } from '@pylfaur/sim'
import { HERO_INFO } from '../hero-info.ts'
import { GUARDIAN_LABEL } from '../scene/guardian-style.ts'
import { TRAP_LABEL } from '../scene/trap-style.ts'

// D'où vient le dernier coup reçu par le héros : de quoi dire à la fin d'un raid ce qui l'a arrêté. Déduit côté client de l'état de la
// simulation (elle ne retient pas l'auteur des dégâts) ; une estimation, jamais utilisée pour le résultat.
export type HurtCause = { kind: 'guardian'; guardian: GuardianKind } | { kind: 'trap'; trap: TrapKind }

// Un projectile de gardien touche un peu après le tir : un gardien qui a agi dans ce délai peut en être l'auteur.
const SHOT_DELAY_TICKS = TICK_RATE * 2

// À appeler juste après un tick où les points de vie du héros ont baissé.
export function hurtCause(state: RaidState): HurtCause | null {
  const played = state.tick - 1
  const hero = state.hero
  const alive = state.guardians.filter((g) => g.hp > 0 || g.hitTick === played)
  const distance = (x: number, y: number) => Math.hypot(x - hero.x, y - hero.y)

  // 1. Un gardien a frappé ou tiré à ce tick : le plus proche.
  const strikers = alive.filter((g) => g.actTick === played).sort((a, b) => distance(a.x, a.y) - distance(b.x, b.y))
  if (strikers[0]) return { kind: 'guardian', guardian: strikers[0].kind }

  // 2. Un piège actif sous ou autour du héros : le plus proche.
  let best: { trap: TrapKind; distance: number } | null = null
  for (const trap of state.traps) {
    if (trap.kind === 'glue' || trap.turnedTicks > 0) continue
    const def = TRAPS[trap.kind]
    const triggered = trap.kind === 'mine' ? trap.spent : isTrapActive(trap, played)
    if (!triggered) continue
    // Distance en cases, sur le plus grand des deux axes ; la lame se promène d'une case voisine à l'autre.
    const reach = def.behavior === 'blade' ? 2 : def.area + 1
    const d = Math.max(Math.abs(trap.x * UNIT + UNIT / 2 - hero.x), Math.abs(trap.y * UNIT + UNIT / 2 - hero.y)) / UNIT
    if (d <= reach && (!best || d < best.distance)) best = { trap: trap.kind, distance: d }
  }
  if (best) return { kind: 'trap', trap: best.trap }

  // 3. Un tir en vol : le gardien qui a agi le plus récemment.
  const shooters = alive.filter((g) => g.actTick >= 0 && played - g.actTick <= SHOT_DELAY_TICKS).sort((a, b) => b.actTick - a.actTick)
  if (shooters[0]) return { kind: 'guardian', guardian: shooters[0].kind }
  return null
}

export interface VerdictCause {
  text: string
  // Un conseil, quand on sait en donner un.
  tip?: string
}

// Ce que dit l'écran de fin d'un raid perdu ; rien pour une victoire.
export function verdictCause(status: Exclude<RaidStatus, 'running'>, heroId: RaidState['heroId'], cause: HurtCause | null): VerdictCause | null {
  if (status === 'won') return null
  if (status === 'timeout') return { text: 'Le temps est écoulé avant d’atteindre le trésor.' }
  if (!cause) return { text: 'Ton héros est tombé.' }
  if (cause.kind === 'trap') return { text: `Tombé dans un piège : ${TRAP_LABEL[cause.trap].label}.`, tip: 'Les pièges se lisent : regarde leur rythme avant de passer.' }
  const name = GUARDIAN_LABEL[cause.guardian].label
  const weak = matchup(HERO_AFFINITY[heroId], GUARDIANS[cause.guardian].affinity) === -1
  return {
    text: `Vaincu par un gardien : ${name}.`,
    tip: weak ? `Ton ${HERO_INFO[heroId].name} est faible contre lui : essaie un autre héros.` : undefined,
  }
}
