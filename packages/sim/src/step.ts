import {
  BARRICADE_HP, INPUT_AXIS_MAX, RAID_MAX_TICKS, SKILL_COUNT, TRAP_ACTIVE_TICKS, TRAP_DAMAGE, TRAP_INVULN_TICKS, TRAP_PERIOD,
} from './config.ts'
import { DEFAULT_HERO, HEROES } from './content.ts'
import type { HeroId } from './content.ts'
import { isqrt, UNIT } from './fixed.ts'
import { createRng, nextInt } from './rng.ts'
import type { RaidInput, RaidState, Room, Trap } from './types.ts'

export const IDLE_INPUT: RaidInput = { mx: 0, my: 0, attack: false, skill: 0 }

function clampAxis(v: number): number {
  if (!Number.isFinite(v)) return 0
  return Math.max(-INPUT_AXIS_MAX, Math.min(INPUT_AXIS_MAX, Math.trunc(v)))
}

function clampSkill(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0
  const skill = Math.trunc(v)
  return skill >= 1 && skill <= SKILL_COUNT ? skill : 0
}

// Ramène une entrée à ce que la simulation utilise réellement (entiers bornés).
export function normalizeInput(input: RaidInput): Required<RaidInput> {
  return { mx: clampAxis(input.mx), my: clampAxis(input.my), attack: input.attack === true, skill: clampSkill(input.skill) }
}

export function createRaid(room: Room, seed: number, heroId: HeroId = DEFAULT_HERO): RaidState {
  const rng = createRng(seed)
  return {
    heroId,
    tick: 0,
    status: 'running',
    rng,
    hero: {
      x: room.start.x * UNIT + UNIT / 2,
      y: room.start.y * UNIT + UNIT / 2,
      hp: HEROES[heroId].maxHp,
      attackCooldown: 0,
      invulnTicks: 0,
    },
    barricades: room.barricades.map((b) => ({ x: b.x, y: b.y, hp: BARRICADE_HP })),
    // La phase de départ de chaque piège vient de la graine : deux graines, deux rythmes.
    traps: room.traps.map((t) => ({ x: t.x, y: t.y, phase: nextInt(rng, TRAP_PERIOD) })),
  }
}

export function isTrapActive(trap: Trap, tick: number): boolean {
  return (tick + trap.phase) % TRAP_PERIOD < TRAP_ACTIVE_TICKS
}

function isSolid(room: Room, state: RaidState, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height) return true
  if (room.walls[ty * room.width + tx]) return true
  return state.barricades.some((b) => b.hp > 0 && b.x === tx && b.y === ty)
}

// Déplace le héros sur un axe ; en cas de collision, le colle contre l'obstacle.
function moveAxis(room: Room, state: RaidState, axis: 'x' | 'y', delta: number): void {
  if (delta === 0) return
  const hero = state.hero
  const half = HEROES[state.heroId].half
  const other = axis === 'x' ? 'y' : 'x'
  const next = hero[axis] + delta
  const o0 = Math.floor((hero[other] - half) / UNIT)
  const o1 = Math.floor((hero[other] + half - 1) / UNIT)
  const lead = delta > 0 ? Math.floor((next + half - 1) / UNIT) : Math.floor((next - half) / UNIT)

  for (let o = o0; o <= o1; o++) {
    const blocked = axis === 'x' ? isSolid(room, state, lead, o) : isSolid(room, state, o, lead)
    if (blocked) {
      hero[axis] = delta > 0 ? lead * UNIT - half : (lead + 1) * UNIT + half
      return
    }
  }
  hero[axis] = next
}

function overlapsTile(x: number, y: number, half: number, tile: { x: number; y: number }): boolean {
  return (
    x - half < (tile.x + 1) * UNIT && x + half > tile.x * UNIT &&
    y - half < (tile.y + 1) * UNIT && y + half > tile.y * UNIT
  )
}

// Avance la simulation d'un tick. Modifie `state` sur place.
export function step(room: Room, state: RaidState, rawInput: RaidInput): void {
  if (state.status !== 'running') return
  const input = normalizeInput(rawInput)
  const hero = state.hero
  const def = HEROES[state.heroId]

  const len = isqrt(input.mx * input.mx + input.my * input.my)
  if (len > 0) {
    const magnitude = Math.min(len, INPUT_AXIS_MAX)
    const scale = def.speed * magnitude
    const denominator = INPUT_AXIS_MAX * len
    moveAxis(room, state, 'x', Math.trunc((input.mx * scale) / denominator))
    moveAxis(room, state, 'y', Math.trunc((input.my * scale) / denominator))
  }

  if (hero.attackCooldown > 0) hero.attackCooldown--
  if (input.attack && hero.attackCooldown === 0) {
    hero.attackCooldown = def.attackCooldown
    for (const b of state.barricades) {
      if (b.hp <= 0) continue
      const dx = b.x * UNIT + UNIT / 2 - hero.x
      const dy = b.y * UNIT + UNIT / 2 - hero.y
      if (dx * dx + dy * dy <= def.attackRange * def.attackRange) b.hp--
    }
  }

  if (hero.invulnTicks > 0) hero.invulnTicks--
  if (hero.invulnTicks === 0) {
    for (const trap of state.traps) {
      if (isTrapActive(trap, state.tick) && overlapsTile(hero.x, hero.y, def.half, trap)) {
        hero.hp = Math.max(0, hero.hp - TRAP_DAMAGE)
        hero.invulnTicks = TRAP_INVULN_TICKS
        break
      }
    }
  }

  if (hero.hp <= 0) state.status = 'dead'
  else if (Math.floor(hero.x / UNIT) === room.treasure.x && Math.floor(hero.y / UNIT) === room.treasure.y) state.status = 'won'
  else if (state.tick + 1 >= RAID_MAX_TICKS) state.status = 'timeout'

  state.tick++
}
