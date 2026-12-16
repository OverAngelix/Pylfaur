import { GUARDIANS, HERO_AFFINITY, RAID_MAX_SECONDS, TICK_RATE, TRAPS, UNIT, isTrapActive, matchup } from '@pylfaur/sim'
import type { GuardianDef, RaidState, Trap, TrapKind } from '@pylfaur/sim'

// Ce qui vient de se passer dans un raid, déduit de deux états successifs : la simulation n'émet rien.
// Le son et les effets visuels s'en servent.
export const RAID_EVENT_KINDS = [
  // Héros : attaque, compétences, coups reçus
  'swing', 'arrow', 'bolt',
  'whirlwind', 'guard', 'charge', 'roll', 'volley', 'disarm', 'fireball', 'blink', 'barrier',
  // Compétences de l'archer à débloquer (leur identifiant dans la simulation).
  'retreat', 'camouflage', 'bind', 'thunder', 'huntertrap', 'poison',
  // Compétences de l'épéiste à débloquer.
  'quake', 'deathblow', 'secondwind', 'bloodlust', 'fury', 'divine',
  // Compétences du mage à débloquer.
  'frostnova', 'chainlightning', 'rift', 'dominate', 'sanctuary', 'timebreak',
  'hurt', 'barrier-hit',
  // Barricades et gardiens
  'wood-hit', 'wood-break', 'enemy-hit', 'enemy-down', 'alert', 'enemy-swing', 'enemy-arrow', 'enemy-bolt', 'heal',
  // Pièges
  'spikes', 'fire', 'gate-close', 'gate-open', 'blade', 'glue', 'explosion',
  // Fin du raid et chrono
  'victory', 'defeat', 'timeout', 'countdown',
] as const

export type RaidEventKind = (typeof RAID_EVENT_KINDS)[number]

export interface RaidEvent {
  kind: RaidEventKind
  // Position en unités, pour ce qui se passe à distance du héros ; absente = sur le héros.
  at?: { x: number; y: number }
  // Dégâts : en points de vie pour le héros, en dixièmes pour un gardien.
  amount?: number
  // Gardien concerné : son rang dans la liste, et l'avantage de classe du héros contre lui.
  guardian?: number
  advantage?: -1 | 0 | 1
}

// Secondes restantes à partir desquelles le chrono se fait entendre.
export const COUNTDOWN_SECONDS = 10

export interface RaidSnapshot {
  tick: number
  status: RaidState['status']
  hp: number
  barrier: number
  attackCooldown: number
  onGlue: boolean
  barricades: number[]
  guardians: { hp: number; alerted: boolean }[]
  traps: { active: boolean; spent: boolean }[]
}

const center = (tile: { x: number; y: number }) => ({ x: tile.x * UNIT + UNIT / 2, y: tile.y * UNIT + UNIT / 2 })

function onGlue(state: RaidState): boolean {
  const x = Math.floor(state.hero.x / UNIT)
  const y = Math.floor(state.hero.y / UNIT)
  return state.traps.some((t) => t.kind === 'glue' && t.disabledTicks === 0 && t.x === x && t.y === y)
}

// À prendre avant chaque tick : la simulation modifie l'état sur place.
export function snapshotRaid(state: RaidState): RaidSnapshot {
  return {
    tick: state.tick,
    status: state.status,
    hp: state.hero.hp,
    barrier: state.hero.barrier,
    attackCooldown: state.hero.attackCooldown,
    onGlue: onGlue(state),
    barricades: state.barricades.map((b) => b.hp),
    guardians: state.guardians.map((g) => ({ hp: g.hp, alerted: g.alerted })),
    traps: state.traps.map((t) => ({ active: isTrapActive(t, state.tick), spent: t.spent })),
  }
}

const TRAP_ON: Partial<Record<TrapKind, RaidEventKind>> = { spikes: 'spikes', fire: 'fire', gate: 'gate-close' }

function trapEvent(before: RaidSnapshot['traps'][number], trap: Trap, tick: number): RaidEventKind | null {
  if (trap.spent) return before.spent ? null : 'explosion'
  const active = isTrapActive(trap, tick)
  const def = TRAPS[trap.kind]
  if (def.behavior === 'blade') {
    // La lame siffle à chaque demi-course.
    return active && (tick + trap.phase) % (def.period / 2) === 0 ? 'blade' : null
  }
  if (def.behavior !== 'cycle' && def.behavior !== 'gate') return null
  if (active === before.active) return null
  if (active) return TRAP_ON[trap.kind] ?? null
  return def.behavior === 'gate' ? 'gate-open' : null
}

const secondsLeft = (tick: number) => RAID_MAX_SECONDS - Math.floor(tick / TICK_RATE)

const GUARDIAN_ACTIONS = (def: GuardianDef): RaidEventKind => {
  if (def.role === 'healer') return 'heal'
  if (def.role === 'melee') return 'enemy-swing'
  return def.affinity === 'magic' ? 'enemy-bolt' : 'enemy-arrow'
}

// Événements du tick qui sépare `before` de `state`.
export function raidEvents(before: RaidSnapshot, state: RaidState): RaidEvent[] {
  if (state.tick === before.tick) return []
  const events: RaidEvent[] = []
  const hero = state.hero
  const def = state.def
  const played = state.tick - 1

  // La mêlée frappe même dans le vide ; à distance, sans cible, il ne se passe rien.
  if (def.attack.targets === 'front') {
    if (hero.attackCooldown === def.attack.cooldown && before.attackCooldown <= 1) events.push({ kind: 'swing' })
  } else if (hero.shotTick === played) {
    events.push({ kind: state.heroId === 'mage' ? 'bolt' : 'arrow' })
  }
  if (hero.fxTick === played && hero.fxSkill > 0) {
    const skill = def.skills[hero.fxSkill - 1]
    if (skill) events.push({ kind: skill.id as RaidEventKind })
  }

  if (hero.hp < before.hp) events.push({ kind: 'hurt', amount: before.hp - hero.hp })
  // Une barrière qui expire tombe aussi à zéro : seule une barrière encore en cours a encaissé.
  if (hero.barrier < before.barrier && hero.barrierTicks > 0) events.push({ kind: 'barrier-hit' })
  if (!before.onGlue && onGlue(state)) events.push({ kind: 'glue' })

  state.barricades.forEach((b, i) => {
    const hp = before.barricades[i] ?? b.hp
    if (b.hp < hp) events.push({ kind: b.hp === 0 ? 'wood-break' : 'wood-hit', at: center(b) })
  })

  state.guardians.forEach((g, i) => {
    const was = before.guardians[i]
    if (!was) return
    const at = { x: g.x, y: g.y }
    if (g.hp < was.hp) {
      const advantage = matchup(HERO_AFFINITY[state.heroId], GUARDIANS[g.kind].affinity)
      events.push({ kind: g.hp === 0 ? 'enemy-down' : 'enemy-hit', at, amount: was.hp - g.hp, guardian: i, advantage })
    }
    if (g.alerted && !was.alerted && g.hp > 0) events.push({ kind: 'alert', at, guardian: i })
    if (g.actTick === played) events.push({ kind: GUARDIAN_ACTIONS(GUARDIANS[g.kind]), at, guardian: i })
  })

  state.traps.forEach((t, i) => {
    const was = before.traps[i]
    const kind = was ? trapEvent(was, t, state.tick) : null
    if (kind) events.push({ kind, at: center(t) })
  })

  if (state.status !== before.status) {
    if (state.status === 'won') events.push({ kind: 'victory' })
    else if (state.status === 'dead') events.push({ kind: 'defeat' })
    else if (state.status === 'timeout') events.push({ kind: 'timeout' })
  } else if (secondsLeft(state.tick) !== secondsLeft(before.tick) && secondsLeft(state.tick) <= COUNTDOWN_SECONDS) {
    events.push({ kind: 'countdown' })
  }

  return events
}
