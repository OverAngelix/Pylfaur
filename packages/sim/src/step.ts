import { BARRICADE_HP, INPUT_AXIS_MAX, RAID_MAX_TICKS, SKILL_COUNT, TRAP_INVULN_TICKS } from './config.ts'
import { BLADE_HALF, BLADE_REACH, DEFAULT_HERO, GLUE_SLOWDOWN, HEROES, TRAPS } from './content.ts'
import type { HeroDef, HeroId, SkillDef } from './content.ts'
import { isqrt, UNIT } from './fixed.ts'
import { createRng, nextInt } from './rng.ts'
import type { Barricade, RaidInput, RaidState, Room, Trap } from './types.ts'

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
      skillCooldowns: [0, 0, 0],
      faceX: INPUT_AXIS_MAX,
      faceY: 0,
      dashTicks: 0,
      dashX: 0,
      dashY: 0,
      barrier: 0,
      barrierTicks: 0,
      fxSkill: 0,
      fxTick: -1,
      fxX: room.start.x * UNIT + UNIT / 2,
      fxY: room.start.y * UNIT + UNIT / 2,
      invulnFromSkill: false,
    },
    barricades: room.barricades.map((b) => ({ x: b.x, y: b.y, hp: BARRICADE_HP })),
    // La phase de départ de chaque piège à rythme vient de la graine : deux graines, deux rythmes.
    // Les pièges sans période (toile, mine) ne tirent rien.
    traps: room.traps.map((t) => ({
      x: t.x,
      y: t.y,
      kind: t.kind,
      phase: TRAPS[t.kind].period > 0 ? nextInt(rng, TRAPS[t.kind].period) : 0,
      disabledTicks: 0,
      spent: false,
    })),
  }
}

// Le piège est-il en train d'agir ? Pointes et brasier : dans leur fenêtre dangereuse ; herse : fermée ; toile et lame :
// toujours ; mine : tant qu'elle n'a pas explosé. Un piège désarmé n'agit plus.
export function isTrapActive(trap: Trap, tick: number): boolean {
  if (trap.disabledTicks > 0) return false
  const def = TRAPS[trap.kind]
  switch (def.behavior) {
    case 'cycle':
    case 'gate':
      return (tick + trap.phase) % def.period < def.active
    case 'always':
    case 'blade':
      return true
    case 'mine':
      return !trap.spent
  }
}

function isSolid(room: Room, state: RaidState, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height) return true
  if (room.walls[ty * room.width + tx]) return true
  if (state.barricades.some((b) => b.hp > 0 && b.x === tx && b.y === ty)) return true
  return state.traps.some((t) => t.kind === 'gate' && t.x === tx && t.y === ty && isTrapActive(t, state.tick))
}

// Le rectangle du héros à cette position touche-t-il un obstacle ?
function boxBlocked(room: Room, state: RaidState, x: number, y: number, half: number): boolean {
  for (let ty = Math.floor((y - half) / UNIT); ty <= Math.floor((y + half - 1) / UNIT); ty++) {
    for (let tx = Math.floor((x - half) / UNIT); tx <= Math.floor((x + half - 1) / UNIT); tx++) {
      if (isSolid(room, state, tx, ty)) return true
    }
  }
  return false
}

// Une herse fermée sur le héros le chasse de la case par le côté libre le plus proche (à égalité : droite, gauche, bas, haut).
// Renvoie vrai s'il y avait une herse fermée sur lui. Appelé avant le déplacement, sinon la collision le rejetterait au loin.
function ejectFromGates(room: Room, state: RaidState, half: number): boolean {
  const hero = state.hero
  let crushed = false
  for (const gate of state.traps) {
    if (gate.kind !== 'gate' || !isTrapActive(gate, state.tick) || !overlapsTile(hero.x, hero.y, half, gate)) continue
    crushed = true
    const exits = [
      { x: (gate.x + 1) * UNIT + half, y: hero.y },
      { x: gate.x * UNIT - half, y: hero.y },
      { x: hero.x, y: (gate.y + 1) * UNIT + half },
      { x: hero.x, y: gate.y * UNIT - half },
    ]
    let best: { x: number; y: number } | null = null
    let bestDistance = Number.MAX_SAFE_INTEGER
    for (const exit of exits) {
      const distance = Math.abs(exit.x - hero.x) + Math.abs(exit.y - hero.y)
      if (distance < bestDistance && !boxBlocked(room, state, exit.x, exit.y, half)) {
        best = exit
        bestDistance = distance
      }
    }
    if (best) {
      hero.x = best.x
      hero.y = best.y
    }
  }
  return crushed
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

// Zone du piège : la case élargie de `area` cases de chaque côté.
function overlapsArea(x: number, y: number, half: number, tile: { x: number; y: number }, area: number): boolean {
  return (
    x - half < (tile.x + 1 + area) * UNIT && x + half > (tile.x - area) * UNIT &&
    y - half < (tile.y + 1 + area) * UNIT && y + half > (tile.y - area) * UNIT
  )
}

function isWall(room: Room, x: number, y: number): boolean {
  return x < 0 || y < 0 || x >= room.width || y >= room.height || room.walls[y * room.width + x] === true
}

// Position de la lame : aller-retour entre les deux cases voisines de sa case, sur une période. Un mur l'arrête de son côté.
export function bladeCenter(room: Room, trap: Trap, tick: number): { x: number; y: number } {
  const def = TRAPS[trap.kind]
  const half = def.period / 2
  const p = (tick + trap.phase) % def.period
  const t = p < half ? p : def.period - p
  let offset = Math.floor((t * 2 * BLADE_REACH) / half) - BLADE_REACH
  const dx = trap.kind === 'blade-h' ? 1 : 0
  const dy = 1 - dx
  if (offset < 0 && isWall(room, trap.x - dx, trap.y - dy)) offset = 0
  if (offset > 0 && isWall(room, trap.x + dx, trap.y + dy)) offset = 0
  return { x: trap.x * UNIT + UNIT / 2 + dx * offset, y: trap.y * UNIT + UNIT / 2 + dy * offset }
}

// Dégâts que ce piège inflige au héros à ce tick (0 s'il ne le touche pas). Les mines sont traitées à part.
function trapDamage(room: Room, state: RaidState, trap: Trap, half: number): number {
  const def = TRAPS[trap.kind]
  if (!isTrapActive(trap, state.tick)) return 0
  const hero = state.hero
  if (def.behavior === 'cycle') return overlapsArea(hero.x, hero.y, half, trap, def.area) ? def.damage : 0
  if (def.behavior === 'blade') {
    const c = bladeCenter(room, trap, state.tick)
    const reach = BLADE_HALF + half
    return Math.abs(c.x - hero.x) < reach && Math.abs(c.y - hero.y) < reach ? def.damage : 0
  }
  return 0
}

const center = (tile: { x: number; y: number }) => ({ x: tile.x * UNIT + UNIT / 2, y: tile.y * UNIT + UNIT / 2 })

function distanceSquared(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx
  const dy = ay - by
  return dx * dx + dy * dy
}

function damageBarricade(b: Barricade, damage: number): void {
  b.hp = Math.max(0, b.hp - damage)
}

// La barricade vivante la plus proche à portée ; à égalité, la première de la liste (ordre fixe).
function nearestBarricade(state: RaidState, range: number): Barricade | null {
  const hero = state.hero
  let best: Barricade | null = null
  let bestDistance = range * range + 1
  for (const b of state.barricades) {
    if (b.hp <= 0) continue
    const c = center(b)
    const d = distanceSquared(c.x, c.y, hero.x, hero.y)
    if (d < bestDistance) {
      best = b
      bestDistance = d
    }
  }
  return best
}

// Dégâts de zone autour d'un point ; renvoie vrai si au moins une barricade vivante a été touchée.
function damageBarricadesAround(state: RaidState, x: number, y: number, radius: number, damage: number): boolean {
  let hit = false
  for (const b of state.barricades) {
    if (b.hp <= 0) continue
    const c = center(b)
    if (distanceSquared(c.x, c.y, x, y) <= radius * radius) {
      damageBarricade(b, damage)
      hit = true
    }
  }
  return hit
}

function performAttack(state: RaidState, def: HeroDef): void {
  const attack = def.attack
  const hero = state.hero
  if (attack.targets === 'all') {
    damageBarricadesAround(state, hero.x, hero.y, attack.range, attack.damage)
    return
  }
  const target = nearestBarricade(state, attack.range)
  if (!target) return
  const c = center(target)
  // La cible est touchée, et avec elle les barricades à moins de `splash` autour d'elle.
  if (attack.splash > 0) damageBarricadesAround(state, c.x, c.y, attack.splash, attack.damage)
  else damageBarricade(target, attack.damage)
}

// Dégâts reçus par le héros : la barrière d'énergie absorbe d'abord.
function hurtHero(state: RaidState, amount: number): void {
  const hero = state.hero
  let remaining = amount
  if (hero.barrier > 0) {
    const absorbed = Math.min(hero.barrier, remaining)
    hero.barrier -= absorbed
    remaining -= absorbed
  }
  hero.hp = Math.max(0, hero.hp - remaining)
}

// Déplacement le long de la direction du regard, par pas de 500 unités (jamais plus d'une demi-case : pas de saut par-dessus un mur).
function blink(room: Room, state: RaidState, distance: number): boolean {
  const hero = state.hero
  const len = isqrt(hero.faceX * hero.faceX + hero.faceY * hero.faceY)
  const stepX = Math.trunc((hero.faceX * 500) / len)
  const stepY = Math.trunc((hero.faceY * 500) / len)
  const startX = hero.x
  const startY = hero.y
  for (let moved = 0; moved < distance; moved += 500) {
    const x = hero.x
    const y = hero.y
    moveAxis(room, state, 'x', stepX)
    moveAxis(room, state, 'y', stepY)
    if (hero.x === x && hero.y === y) break
  }
  return hero.x !== startX || hero.y !== startY
}

// Déclenche une compétence ; renvoie le point d'effet (pour l'éclat dessiné), ou null si elle n'avait rien à faire
// (pas de cible) : elle ne se recharge alors pas.
function applySkill(room: Room, state: RaidState, skill: SkillDef): { x: number; y: number } | null {
  const hero = state.hero
  const effect = skill.effect
  const here = { x: hero.x, y: hero.y }
  switch (effect.type) {
    case 'sweep':
      return damageBarricadesAround(state, hero.x, hero.y, effect.radius, effect.damage) ? here : null
    case 'volley':
      return damageBarricadesAround(state, hero.x, hero.y, effect.range, effect.damage) ? here : null
    case 'fireball': {
      const target = nearestBarricade(state, effect.range)
      if (!target) return null
      const c = center(target)
      return damageBarricadesAround(state, c.x, c.y, effect.radius, effect.damage) ? c : null
    }
    case 'guard':
      // +1 : l'invulnérabilité est décomptée avant les dégâts du même tick.
      hero.invulnTicks = Math.max(hero.invulnTicks, effect.ticks + 1)
      hero.invulnFromSkill = true
      return here
    case 'dash': {
      const len = isqrt(hero.faceX * hero.faceX + hero.faceY * hero.faceY)
      hero.dashTicks = effect.ticks
      hero.dashX = Math.trunc((hero.faceX * effect.speed) / len)
      hero.dashY = Math.trunc((hero.faceY * effect.speed) / len)
      if (effect.invuln > 0) {
        hero.invulnTicks = Math.max(hero.invulnTicks, effect.invuln + 1)
        hero.invulnFromSkill = true
      }
      return here
    }
    case 'blink':
      return blink(room, state, effect.distance) ? here : null
    case 'disarm': {
      let disarmed = false
      for (const trap of state.traps) {
        const c = center(trap)
        if (distanceSquared(c.x, c.y, hero.x, hero.y) <= effect.radius * effect.radius) {
          trap.disabledTicks = effect.ticks
          disarmed = true
        }
      }
      return disarmed ? here : null
    }
    case 'barrier':
      hero.barrier = effect.absorb
      hero.barrierTicks = effect.ticks
      return here
  }
}

// Avance la simulation d'un tick. Modifie `state` sur place.
// Ordre : minuteries, regard, compétence, déplacement (ou bond), attaque, pièges, fin du raid.
export function step(room: Room, state: RaidState, rawInput: RaidInput): void {
  if (state.status !== 'running') return
  const input = normalizeInput(rawInput)
  const hero = state.hero
  const def = HEROES[state.heroId]

  for (let i = 0; i < hero.skillCooldowns.length; i++) if ((hero.skillCooldowns[i] as number) > 0) (hero.skillCooldowns[i] as number)--
  for (const trap of state.traps) if (trap.disabledTicks > 0) trap.disabledTicks--
  if (hero.barrierTicks > 0 && --hero.barrierTicks === 0) hero.barrier = 0

  if (input.mx !== 0 || input.my !== 0) {
    hero.faceX = input.mx
    hero.faceY = input.my
  }

  // Une compétence maintenue se relance dès qu'elle est prête, comme l'attaque.
  if (input.skill > 0 && hero.skillCooldowns[input.skill - 1] === 0) {
    const skill = def.skills[input.skill - 1] as SkillDef
    const focus = applySkill(room, state, skill)
    if (focus) {
      hero.skillCooldowns[input.skill - 1] = skill.cooldown
      hero.fxSkill = input.skill
      hero.fxTick = state.tick
      hero.fxX = focus.x
      hero.fxY = focus.y
    }
  }

  const crushed = ejectFromGates(room, state, def.half)

  if (hero.dashTicks > 0) {
    moveAxis(room, state, 'x', hero.dashX)
    moveAxis(room, state, 'y', hero.dashY)
    hero.dashTicks--
  } else {
    const len = isqrt(input.mx * input.mx + input.my * input.my)
    if (len > 0) {
      const magnitude = Math.min(len, INPUT_AXIS_MAX)
      const scale = def.speed * magnitude
      const denominator = INPUT_AXIS_MAX * len
      // La toile collante divise la vitesse de celui qui est dessus (bonds et éclair ne sont pas ralentis).
      const slowed = state.traps.some(
        (t) => t.kind === 'glue' && t.disabledTicks === 0 && Math.floor(hero.x / UNIT) === t.x && Math.floor(hero.y / UNIT) === t.y,
      )
      const divisor = slowed ? GLUE_SLOWDOWN : 1
      moveAxis(room, state, 'x', Math.trunc(Math.trunc((input.mx * scale) / denominator) / divisor))
      moveAxis(room, state, 'y', Math.trunc(Math.trunc((input.my * scale) / denominator) / divisor))
    }
  }

  if (hero.attackCooldown > 0) hero.attackCooldown--
  if (input.attack && hero.attackCooldown === 0) {
    hero.attackCooldown = def.attack.cooldown
    performAttack(state, def)
  }

  if (hero.invulnTicks > 0) hero.invulnTicks--

  // Une mine explose au contact même si le héros est invulnérable : elle est alors gaspillée.
  for (const trap of state.traps) {
    if (trap.kind !== 'mine' || !isTrapActive(trap, state.tick) || !overlapsTile(hero.x, hero.y, def.half, trap)) continue
    trap.spent = true
    if (hero.invulnTicks === 0) {
      hurtHero(state, TRAPS.mine.damage)
      hero.invulnTicks = TRAP_INVULN_TICKS
      hero.invulnFromSkill = false
    }
  }

  if (crushed && hero.invulnTicks === 0) {
    hurtHero(state, TRAPS.gate.damage)
    hero.invulnTicks = TRAP_INVULN_TICKS
    hero.invulnFromSkill = false
  }

  if (hero.invulnTicks === 0) {
    for (const trap of state.traps) {
      const damage = trapDamage(room, state, trap, def.half)
      if (damage > 0) {
        hurtHero(state, damage)
        hero.invulnTicks = TRAP_INVULN_TICKS
        hero.invulnFromSkill = false
        break
      }
    }
  }

  if (hero.hp <= 0) state.status = 'dead'
  else if (Math.floor(hero.x / UNIT) === room.treasure.x && Math.floor(hero.y / UNIT) === room.treasure.y) state.status = 'won'
  else if (state.tick + 1 >= RAID_MAX_TICKS) state.status = 'timeout'

  state.tick++
}
