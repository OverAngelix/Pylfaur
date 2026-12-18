import { BARRICADE_HP, INPUT_AXIS_MAX, RAID_MAX_TICKS, SKILL_COUNT, TICK_RATE, TRAP_INVULN_TICKS } from './config.ts'
import { BLADE_HALF, BLADE_REACH, DEFAULT_HERO, GLUE_SLOWDOWN, GUARDIANS, GUARDIAN_VISION, HEROES, TRAPS } from './content.ts'
import { DEFAULT_BUILD, applyBuild } from './talents.ts'
import type { HeroBuild } from './talents.ts'
import type { HeroDef, HeroId, SkillDef, SkillEffect } from './content.ts'
import { isqrt, UNIT } from './fixed.ts'
import { boxBlocked, boxesOverlap, ejectFromGates, hasSight, isSolid, isTrapActive, isWall, moveBody, overlapsTile } from './collision.ts'
import {
  anyGuardianAround, blockedBySolidGuardian, createGuardians, damageGuardian, damageGuardiansAround, hurtHero, nearestGuardian, updateGuardians,
} from './guardians.ts'
import { createRng, nextInt } from './rng.ts'
import { HASTE_TICKS, extraOf, skillExtra } from './extras.ts'
import { burnGuardian, poisonGuardian, rootGuardian, slowGuardian, stunGuardian } from './statuses.ts'
import { spawnZone, updateZones } from './zones.ts'
import { ROOM_H, ROOM_W } from './rooms.ts'
import { emptyBuffs } from './types.ts'
import type { Barricade, Guardian, RaidInput, RaidState, Room, Trap } from './types.ts'
import { castChain, castDominate, castNova, castRift, castSanctuary, castTimebreak, updateMageBuffs } from './mage-skills.ts'
import { afterStrike, attackCooldownOf, castBloodlust, castDeathblow, castFury, castHeal, castSummon, heal, strikeBonus, updateHeroBuffs } from './hero-skills.ts'

export { isTrapActive }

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

export function createRaid(room: Room, seed: number, heroId: HeroId = DEFAULT_HERO, build: HeroBuild = DEFAULT_BUILD): RaidState {
  const rng = createRng(seed)
  const def = applyBuild(HEROES[heroId], build)
  return {
    heroId,
    def,
    tick: 0,
    status: 'running',
    rng,
    hero: {
      x: room.start.x * UNIT + UNIT / 2,
      y: room.start.y * UNIT + UNIT / 2,
      hp: def.maxHp,
      attackCooldown: 0,
      invulnTicks: 0,
      skillCooldowns: [0, 0, 0],
      faceX: INPUT_AXIS_MAX,
      faceY: 0,
      dashTicks: 0,
      dashX: 0,
      dashY: 0,
      rootTicks: 0,
      charging: false,
      damageCarry: 0,
      camoTicks: 0,
      camoFresh: 0,
      hasteTicks: 0,
      hastePercent: 0,
      nextArrow: 0,
      chargeLeft: [0, 0, 0],
      chargeWindow: [0, 0, 0],
      volleyLeft: 0,
      seen: 0,
      cooldownRebate: 0,
      bindArrows: 0,
      bindRoot: 0,
      barrier: 0,
      barrierTicks: 0,
      fxSkill: 0,
      fxTick: -1,
      fxX: room.start.x * UNIT + UNIT / 2,
      fxY: room.start.y * UNIT + UNIT / 2,
      fxFromX: room.start.x * UNIT + UNIT / 2,
      fxFromY: room.start.y * UNIT + UNIT / 2,
      invulnFromSkill: false,
      shotTick: -1,
      shotFromX: 0,
      shotFromY: 0,
      shotToX: 0,
      shotToY: 0,
      buffs: emptyBuffs(),
      fxPath: [],
      fxPathTick: -1,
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
      turnedTicks: 0,
    })),
    guardians: createGuardians(room),
    projectiles: [],
    zones: [],
    allies: [],
  }
}

// Zone du piège : la case élargie de `area` cases de chaque côté.
// Déplace le héros sur un axe : obstacles du décor, puis gardien-bouclier (qui le retient sur place).
function moveAxis(room: Room, state: RaidState, axis: 'x' | 'y', delta: number): void {
  if (delta === 0) return
  const hero = state.hero
  const half = state.def.half
  const before = hero[axis]
  const wasInside = blockedBySolidGuardian(state, hero.x, hero.y, half)
  moveBody(room, state, hero, half, axis, delta)
  // « Fantôme » (roulade) et la charge qui écrase : le héros passe à travers les gardiens. Un héros déjà dans un gardien peut en sortir.
  const through = hero.dashTicks > 0 && (extraOf(state.def, 'ghost') > 0 || extraOf(state.def, 'chargeDamage') > 0)
  if (!wasInside && !through && blockedBySolidGuardian(state, hero.x, hero.y, half)) hero[axis] = before
}

function overlapsArea(x: number, y: number, half: number, tile: { x: number; y: number }, area: number): boolean {
  return (
    x - half < (tile.x + 1 + area) * UNIT && x + half > (tile.x - area) * UNIT &&
    y - half < (tile.y + 1 + area) * UNIT && y + half > (tile.y - area) * UNIT
  )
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
  if (!isTrapActive(trap, state.tick) || trap.turnedTicks > 0) return 0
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
function damageBarricadesAround(state: RaidState, x: number, y: number, radius: number, damage: number, only?: (x: number, y: number) => boolean): boolean {
  let hit = false
  for (const b of state.barricades) {
    if (b.hp <= 0) continue
    const c = center(b)
    if (distanceSquared(c.x, c.y, x, y) <= radius * radius && (!only || only(c.x, c.y))) {
      damageBarricade(b, damage)
      hit = true
    }
  }
  return hit
}

// Collé au héros, une cible est touchée quel que soit son côté : son centre peut être derrière celui du héros.
const POINT_BLANK = UNIT / 4
// Recul explosif : dégâts de la secousse (points).
const RETREAT_BLAST_DAMAGE = 4
// Charges d'une compétence : fenêtre pendant laquelle on peut relancer, et délai minimal entre deux lancers.
const CHARGE_WINDOW = 2 * TICK_RATE
const CHARGE_GAP = 12

// Dans l'arc de 120° centré sur la direction du regard : angle d'au plus 60°, soit cos ≥ 1/2, en entiers
// (2·(d·f) ≥ |d|·|f|, élevé au carré ; les valeurs restent bien en deçà de 2^53).
export function inFront(hero: { x: number; y: number; faceX: number; faceY: number }, x: number, y: number): boolean {
  const dx = x - hero.x
  const dy = y - hero.y
  const length = dx * dx + dy * dy
  if (length <= POINT_BLANK * POINT_BLANK) return true
  const dot = dx * hero.faceX + dy * hero.faceY
  return dot > 0 && 4 * dot * dot >= length * (hero.faceX * hero.faceX + hero.faceY * hero.faceY)
}

// Attaque du héros. À distance, le tir est enregistré pour le rendu (flèche ou trait magique) ; les dégâts sont immédiats.
// Un tir, une salve ou une foudre brisent le camouflage, sauf « Ombre longue » ; le camouflage n'a plus de premier tir à donner.
function breakCamouflage(state: RaidState): void {
  if (extraOf(state.def, 'camoKeep') === 0) state.hero.camoTicks = 0
  state.hero.camoFresh = 0
}

// Cible que toucherait une attaque à distance à cet instant, même pendant sa recharge.
export function rangedAttackTarget(room: Room, state: RaidState) {
  const { def, hero } = state
  if (def.attack.targets !== 'nearest' || (hero.camoTicks > 0 && extraOf(def, 'noShootCamo') > 0)) return null
  const range = hero.bindArrows > 0 ? Math.trunc((def.attack.range * (100 + extraOf(def, 'bindRange'))) / 100) : def.attack.range
  const guardian = nearestGuardian(room, state, range)
  if (guardian) return { guardian, barricade: null, point: { x: guardian.x, y: guardian.y } }
  const barricade = nearestBarricade(state, range)
  return barricade ? { guardian: null, barricade, point: center(barricade) } : null
}

function performAttack(room: Room, state: RaidState, def: HeroDef): void {
  const attack = def.attack
  const hero = state.hero
  if (attack.targets === 'front') {
    const ahead = (x: number, y: number) => inFront(hero, x, y)
    const bonus = strikeBonus(state)
    const before = state.guardians.map((g) => g.hp)
    damageBarricadesAround(state, hero.x, hero.y, attack.range, attack.damage + bonus.damage, ahead)
    damageGuardiansAround(room, state, hero.x, hero.y, attack.range, attack.damage + bonus.damage, true, ahead, bonus.percent)
    let hit = 0
    let killed = 0
    let first: Guardian | null = null
    state.guardians.forEach((g, i) => {
      if (g.hp >= (before[i] as number)) return
      hit++
      if (g.hp <= 0) killed++
      first ??= g
    })
    afterStrike(state, hit, killed, first)
    return
  }
  const target = rangedAttackTarget(room, state)
  if (!target) return
  const { guardian, barricade, point: c } = target
  // Bonus de cette flèche : celle que la roulade prépare, et le premier tir sous un camouflage tout neuf.
  const fresh = hero.camoTicks > 0 && hero.camoFresh > 0
  const damage = attack.damage + hero.nextArrow + (fresh ? extraOf(def, 'camoFirstBonus') : 0)
  const firstShotPercent = fresh ? extraOf(def, 'camoFirstPercent') : 0
  hero.nextArrow = 0
  // Un tir sort : le camouflage se brise.
  breakCamouflage(state)
  // La cible est touchée, et avec elle ce qui est à moins de `splash` autour d'elle.
  if (attack.splash > 0) {
    damageBarricadesAround(state, c.x, c.y, attack.splash, attack.damage)
    damageGuardiansAround(room, state, c.x, c.y, attack.splash, attack.damage, false)
  } else if (guardian) {
    const binding = hero.bindArrows > 0
    damageGuardian(state, guardian, damage + (binding ? extraOf(def, 'bindDamage') : 0), firstShotPercent)
    // Une flèche entravante : la cible est clouée sur place (et ses voisins avec le filet).
    if (binding) {
      rootGuardian(guardian, hero.bindRoot)
      const net = extraOf(def, 'bindNet')
      if (net > 0) {
        for (const other of state.guardians) {
          if (other !== guardian && other.hp > 0 && distanceSquared(other.x, other.y, guardian.x, guardian.y) <= net * net) rootGuardian(other, hero.bindRoot)
        }
      }
      hero.bindArrows--
      // La dernière flèche frappe d'un coup en plus.
      const finisher = extraOf(def, 'bindFinisher')
      if (hero.bindArrows === 0 && finisher > 0) damageGuardian(state, guardian, finisher)
    }
  } else if (barricade) damageBarricade(barricade, damage)
  hero.shotTick = state.tick
  hero.shotFromX = hero.x
  hero.shotFromY = hero.y
  hero.shotToX = c.x
  hero.shotToY = c.y
}

function flashLandingBlocked(state: RaidState, x: number, y: number): boolean {
  return state.guardians.some((g) => g.hp > 0 && boxesOverlap(x, y, state.def.half, g.x, g.y, GUARDIANS[g.kind].half))
}

// Déplacement le long de la direction du regard, par pas de 500 unités (jamais plus d'une demi-case : pas de saut par-dessus un mur).
function blink(room: Room, state: RaidState, distance: number): boolean {
  const hero = state.hero
  const len = isqrt(hero.faceX * hero.faceX + hero.faceY * hero.faceY)
  const stepX = Math.trunc((hero.faceX * 500) / len)
  const stepY = Math.trunc((hero.faceY * 500) / len)
  const startX = hero.x
  const startY = hero.y
  let freeX = startX
  let freeY = startY
  for (let moved = 0; moved < distance; moved += 500) {
    const x = hero.x
    const y = hero.y
    if (state.legacyFlash) {
      moveAxis(room, state, 'x', stepX)
      moveAxis(room, state, 'y', stepY)
    } else {
      moveBody(room, state, hero, state.def.half, 'x', stepX)
      moveBody(room, state, hero, state.def.half, 'y', stepY)
    }
    if (hero.x === x && hero.y === y) break
    if (state.legacyFlash || !flashLandingBlocked(state, hero.x, hero.y)) {
      freeX = hero.x
      freeY = hero.y
    }
  }
  hero.x = freeX
  hero.y = freeY
  return freeX !== startX || freeY !== startY
}

// Flash à travers les murs : on s'arrête sur la dernière case libre de la ligne, murs ou pas.
function blinkThroughWalls(room: Room, state: RaidState, distance: number): boolean {
  const hero = state.hero
  const len = isqrt(hero.faceX * hero.faceX + hero.faceY * hero.faceY)
  let best: { x: number; y: number } | null = null
  for (let moved = 500; moved <= distance; moved += 500) {
    const x = hero.x + Math.trunc((hero.faceX * moved) / len)
    const y = hero.y + Math.trunc((hero.faceY * moved) / len)
    const half = state.def.half
    if (!boxBlocked(room, state, x, y, half) && (state.legacyFlash || !flashLandingBlocked(state, x, y))) best = { x, y }
  }
  if (!best) return false
  hero.x = best.x
  hero.y = best.y
  return true
}

// Carré de la distance d'un point à un segment.
function segmentDistanceSquared(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return distanceSquared(px, py, ax, ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
  return distanceSquared(px, py, ax + Math.trunc(t * dx), ay + Math.trunc(t * dy))
}

// Gardiens que le héros voit : à portée de vue et sans mur entre eux (pour « Chasseur solitaire »).
function countGuardiansInView(room: Room, state: RaidState): number {
  const hero = state.hero
  let seen = 0
  for (const g of state.guardians) {
    if (g.hp > 0 && distanceSquared(g.x, g.y, hero.x, hero.y) <= GUARDIAN_VISION * GUARDIAN_VISION && hasSight(room, hero.x, hero.y, g.x, g.y)) seen++
  }
  return seen
}

// Pièges retournés : ils blessent les gardiens qui marchent dessus (un coup toutes les 10 ticks pendant leur fenêtre dangereuse) et ralentissent
// ceux qui sont sur la toile ; le héros n'en souffre plus.
function updateTurnedTraps(state: RaidState): void {
  for (const trap of state.traps) {
    if (trap.turnedTicks <= 0) continue
    trap.turnedTicks--
    const def = TRAPS[trap.kind]
    const dangerous = def.behavior === 'cycle' && (state.tick + trap.phase) % def.period < def.active && state.tick % 10 === 0
    if (!dangerous && def.behavior !== 'always') continue
    for (const g of state.guardians) {
      if (g.hp <= 0 || !overlapsArea(g.x, g.y, GUARDIANS[g.kind].half, trap, def.area)) continue
      if (dangerous) damageGuardian(state, g, Math.max(1, Math.trunc(def.damage / 10)))
      else slowGuardian(g, 30)
    }
  }
}

// Cases libres de la pièce où se trouve le héros : une pièce fait ROOM_W × ROOM_H cases, entourée d'un mur d'une case. On évite le départ, le
// trésor, les pièges, les barricades et les pièges déjà posés par le héros.
function freeTilesOfHeroRoom(room: Room, state: RaidState): { x: number; y: number }[] {
  const col = Math.floor((Math.floor(state.hero.x / UNIT) - 1) / (ROOM_W + 1))
  const row = Math.floor((Math.floor(state.hero.y / UNIT) - 1) / (ROOM_H + 1))
  const x0 = 1 + col * (ROOM_W + 1)
  const y0 = 1 + row * (ROOM_H + 1)
  const tiles: { x: number; y: number }[] = []
  for (let y = y0; y < y0 + ROOM_H; y++) {
    for (let x = x0; x < x0 + ROOM_W; x++) {
      if (isSolid(room, state, x, y)) continue
      if ((x === room.treasure.x && y === room.treasure.y) || (x === room.start.x && y === room.start.y)) continue
      if (state.traps.some((t) => t.x === x && t.y === y)) continue
      if (state.zones.some((z) => z.trap && Math.floor(z.x / UNIT) === x && Math.floor(z.y / UNIT) === y)) continue
      tiles.push({ x, y })
    }
  }
  return tiles
}

// La flèche de la colère de foudre : droit devant le héros par pas de 250 unités, jusqu'à `range` ou au premier obstacle plein.
function thunderReach(room: Room, state: RaidState, range: number, fx: number, fy: number, len: number, pierce: boolean): number {
  const hero = state.hero
  let reach = 0
  while (reach < range) {
    const next = reach + 250
    const x = hero.x + Math.trunc((fx * next) / len)
    const y = hero.y + Math.trunc((fy * next) / len)
    const tx = Math.floor(x / UNIT)
    const ty = Math.floor(y / UNIT)
    // Avec « touche aussi les barricades », la flèche les traverse (en les frappant) : seuls les murs l'arrêtent.
    if (pierce ? isWall(room, tx, ty) : isSolid(room, state, tx, ty)) break
    reach = next
  }
  return reach
}

// Déclenche une compétence ; renvoie le point d'effet (pour l'éclat dessiné), ou null si elle n'avait rien à faire
// (pas de cible) : elle ne se recharge alors pas.
function applySkill(room: Room, state: RaidState, skill: SkillDef): { x: number; y: number } | null {
  const hero = state.hero
  const effect = skill.effect
  const here = { x: hero.x, y: hero.y }
  switch (effect.type) {
    case 'sweep': {
      const barricades = damageBarricadesAround(state, hero.x, hero.y, effect.radius, effect.damage)
      const inReach = state.guardians.filter((g) => g.hp > 0 && distanceSquared(g.x, g.y, hero.x, hero.y) <= effect.radius * effect.radius && hasSight(room, hero.x, hero.y, g.x, g.y))
      let guardians = damageGuardiansAround(room, state, hero.x, hero.y, effect.radius, effect.damage, true, undefined, skill.damagePercent)
      // Une fois sur trois, le Tourbillon frappe une seconde fois.
      if (skillExtra(skill, 'whirlTwice') > 0 && ++hero.buffs.whirlCount % 3 === 0) {
        guardians = damageGuardiansAround(room, state, hero.x, hero.y, effect.radius, effect.damage, true, undefined, skill.damagePercent) || guardians
      }
      // Les gardiens sous 30 % de vie prennent un dégât de plus.
      if (skillExtra(skill, 'whirlWeak') > 0) {
        for (const g of inReach) if (g.hp > 0 && g.hp * 100 < 30 * GUARDIANS[g.kind].hp) damageGuardian(state, g, 1, skill.damagePercent)
      }
      // Vol de vie : chaque gardien touché rend 1 PV.
      if (skillExtra(skill, 'whirlLeech') > 0 && inReach.length > 0) heal(state, inReach.length)
      return barricades || guardians ? here : null
    }
    case 'quake': {
      const cata = skillExtra(skill, 'quakeCata') > 0
      const radius = effect.radius * (cata ? 2 : 1)
      const stun = effect.ticks * (cata ? 2 : 1)
      let hit = false
      if (skillExtra(skill, 'quakeLine') > 0) {
        // Fissure : l'onde part droit devant, sur 8 cases.
        const fx = hero.faceX
        const fy = hero.faceY
        const len = Math.max(1, isqrt(fx * fx + fy * fy))
        for (const g of state.guardians) {
          if (g.hp <= 0) continue
          const rx = g.x - hero.x
          const ry = g.y - hero.y
          const along = Math.trunc((rx * fx + ry * fy) / len)
          const across = Math.abs(Math.trunc((rx * fy - ry * fx) / len))
          if (along < 0 || along > 8 * UNIT || across > 700 || !hasSight(room, hero.x, hero.y, g.x, g.y)) continue
          damageGuardian(state, g, 4, skill.damagePercent)
          stunGuardian(g, stun)
          hit = true
        }
      } else {
        hit = damageBarricadesAround(state, hero.x, hero.y, radius, effect.damage)
        for (const g of state.guardians) {
          if (g.hp <= 0 || distanceSquared(g.x, g.y, hero.x, hero.y) > radius * radius || !hasSight(room, hero.x, hero.y, g.x, g.y)) continue
          damageGuardian(state, g, effect.damage, skill.damagePercent)
          stunGuardian(g, stun)
          hit = true
        }
      }
      // Réplique : une seconde onde une seconde plus tard, moitié moins forte.
      if (skillExtra(skill, 'quakeEcho') > 0) {
        const echo = spawnZone(state, { x: hero.x, y: hero.y, radius, ticks: 32, period: 1000, damage: Math.max(1, Math.trunc(effect.damage / 2)), damagePercent: skill.damagePercent ?? 0, stun: Math.trunc(stun / 2) })
        echo.timer = 30
      }
      // Cataclysme : le sol t'emporte avec lui.
      if (cata) hero.rootTicks = Math.max(hero.rootTicks, 30)
      return hit ? here : null
    }
    case 'deathblow':
      return castDeathblow(room, state, skill, effect)
    case 'heal':
      return castHeal(state, skill, effect)
    case 'bloodlust':
      return castBloodlust(state, effect)
    case 'fury':
      return castFury(state, skill, effect)
    case 'summon':
      return castSummon(state, skill, effect)
    case 'volley': {
      // Rien à portée : la salve ne part pas. Sinon la charge commence ; les dégâts viendront à la décoche (releaseVolley).
      // Le tireur d'élite ne vise que les gardiens.
      const sniper = skillExtra(skill, 'sniper') > 0
      const target =
        (!sniper && state.barricades.some((b) => b.hp > 0 && distanceSquared(center(b).x, center(b).y, hero.x, hero.y) <= effect.range * effect.range)) ||
        anyGuardianAround(room, state, hero.x, hero.y, effect.range, true)
      if (!target) return null
      breakCamouflage(state)
      // Salve rapide : pas de charge, la flèche part tout de suite.
      if (skillExtra(skill, 'volleyInstant') > 0) {
        fireVolley(room, state, skill)
        return here
      }
      hero.volleyLeft = skillExtra(skill, 'volleyBarrage')
      hero.rootTicks = effect.root
      hero.charging = true
      return here
    }
    case 'fireball': {
      const guardian = nearestGuardian(room, state, effect.range)
      const barricade = guardian ? null : nearestBarricade(state, effect.range)
      const c = guardian ? { x: guardian.x, y: guardian.y } : barricade ? center(barricade) : null
      if (!c) return null
      const barricades = damageBarricadesAround(state, c.x, c.y, effect.radius, effect.damage)
      // Dans une faille, la boule frappe plus fort ; elle frappe plus fort encore un gardien ralenti ou gelé ; elle peut faire brûler.
      const inRift = extraOf(state.def, 'riftFire') > 0 && state.zones.some((z) => z.pull > 0 && distanceSquared(z.x, z.y, c.x, c.y) <= z.radius * z.radius)
      const vsSlowed = skillExtra(skill, 'fireVsSlowed')
      const burn = skillExtra(skill, 'fireBurn') > 0 || skillExtra(skill, 'fireBurst') > 0
      let guardians = false
      for (const g of state.guardians) {
        if (g.hp <= 0 || g.dominateTicks > 0 || distanceSquared(g.x, g.y, c.x, c.y) > effect.radius * effect.radius) continue
        const percent = (skill.damagePercent ?? 0) + (g.slowTicks > 0 || g.stunTicks > 0 ? vsSlowed : 0) + (inRift ? extraOf(state.def, 'riftFire') : 0)
        damageGuardian(state, g, effect.damage, percent)
        if (burn) burnGuardian(g, 2 * TICK_RATE, 10)
        guardians = true
      }
      // Une zone de feu reste au sol.
      if (skillExtra(skill, 'fireZone') > 0 && (barricades || guardians)) {
        spawnZone(state, { x: c.x, y: c.y, radius: Math.min(effect.radius, 1500), ticks: 3 * TICK_RATE, period: 30, damage: 1, damagePercent: skill.damagePercent ?? 0 })
      }
      return barricades || guardians ? c : null
    }
    case 'nova':
      return castNova(room, state, skill, effect)
    case 'chain':
      return castChain(room, state, skill, effect)
    case 'rift':
      return castRift(state, skill, effect)
    case 'dominate':
      return castDominate(room, state, skill, effect)
    case 'sanctuary':
      return castSanctuary(state, skill, effect)
    case 'timebreak':
      return castTimebreak(state, skill, effect)
    case 'guard':
      // +1 : l'invulnérabilité est décomptée avant les dégâts du même tick.
      hero.invulnTicks = Math.max(hero.invulnTicks, effect.ticks + 1)
      hero.invulnFromSkill = true
      // « Mur de fer » : on ne bouge plus tant que la garde dure.
      if (skillExtra(skill, 'guardRoot') > 0) hero.rootTicks = Math.max(hero.rootTicks, effect.ticks)
      if (skillExtra(skill, 'guardWave') > 0) hero.buffs.guardWave = effect.ticks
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
    case 'blink': {
      const from = { x: hero.x, y: hero.y }
      const moved = skillExtra(skill, 'blinkWalls') > 0 ? blinkThroughWalls(room, state, effect.distance) : blink(room, state, effect.distance)
      if (!moved) return null
      // Trace électrique touche les gardiens traversés et ceux à proximité du trajet.
      if (skillExtra(skill, 'blinkDamage') > 0) {
        for (const g of state.guardians) {
          if (g.hp > 0 && g.dominateTicks === 0 && segmentDistanceSquared(g.x, g.y, from.x, from.y, hero.x, hero.y) <= 1100 * 1100) damageGuardian(state, g, 1, skill.damagePercent)
        }
      }
      // Une image reste derrière lui et attire les gardiens.
      if (skillExtra(skill, 'blinkDecoy') > 0) spawnZone(state, { x: from.x, y: from.y, radius: 4 * UNIT, ticks: 3 * TICK_RATE, period: 30, pull: 30 })
      return here
    }
    case 'disarm': {
      // Pièges retournés : les pièges coupés blessent les gardiens. Reprogrammation : ils ne sont pas coupés mais retournés pour de bon.
      const turn = skillExtra(skill, 'turnTraps') > 0
      const reprogram = skillExtra(skill, 'reprogram') > 0
      let count = 0
      for (const trap of state.traps) {
        const c = center(trap)
        if (distanceSquared(c.x, c.y, hero.x, hero.y) > effect.radius * effect.radius) continue
        if (reprogram) trap.turnedTicks = effect.ticks
        else {
          trap.disabledTicks = effect.ticks
          if (turn) trap.turnedTicks = effect.ticks
        }
        count++
      }
      if (count === 0) return null
      // Bricoleur : la recharge baisse quand au moins deux pièges sont coupés.
      if (count >= 2) hero.cooldownRebate = skillExtra(skill, 'disarmRebate')
      return here
    }
    case 'barrier':
      hero.barrier = effect.absorb
      hero.barrierTicks = effect.ticks
      return here
    case 'backshot': {
      const guardian = nearestGuardian(room, state, effect.range)
      const barricade = guardian ? null : nearestBarricade(state, effect.range)
      const target = guardian ? { x: guardian.x, y: guardian.y } : barricade ? center(barricade) : null
      if (!target) return null
      const blast = skillExtra(skill, 'retreatBlast')
      if (blast > 0) {
        // Recul explosif : pas de flèche, une secousse autour du héros.
        damageGuardiansAround(room, state, hero.x, hero.y, blast, RETREAT_BLAST_DAMAGE, false, undefined, skill.damagePercent)
      } else {
        if (guardian) {
          damageGuardian(state, guardian, effect.damage, skill.damagePercent)
          // Tir de couverture : la cible est ralentie.
          const slow = skillExtra(skill, 'retreatSlow')
          if (slow > 0) slowGuardian(guardian, slow)
        } else if (barricade) damageBarricade(barricade, effect.damage)
        hero.shotTick = state.tick
        hero.shotFromX = hero.x
        hero.shotFromY = hero.y
        hero.shotToX = target.x
        hero.shotToY = target.y
      }
      // Piège du fuyard : un piège reste là où il se tenait.
      if (skillExtra(skill, 'retreatTrap') > 0) {
        spawnZone(state, { x: hero.x, y: hero.y, radius: 600, ticks: 10 * TICK_RATE, trap: true, damage: 5, damagePercent: skill.damagePercent ?? 0, slow: 3 * TICK_RATE })
      }
      // Pas de côté : invulnérable pendant le recul.
      const dodge = skillExtra(skill, 'retreatInvuln')
      if (dodge > 0) {
        hero.invulnTicks = Math.max(hero.invulnTicks, dodge + 1)
        hero.invulnFromSkill = true
      }
      // Puis il recule, à l'opposé de la cible (droit derrière lui s'il est dessus).
      let dx = hero.x - target.x
      let dy = hero.y - target.y
      if (dx === 0 && dy === 0) {
        dx = -hero.faceX
        dy = -hero.faceY
      }
      const len = isqrt(dx * dx + dy * dy)
      hero.dashTicks = effect.ticks
      hero.dashX = Math.trunc((dx * effect.speed) / len)
      hero.dashY = Math.trunc((dy * effect.speed) / len)
      breakCamouflage(state)
      return here
    }
    case 'camouflage': {
      hero.camoTicks = effect.ticks
      hero.camoFresh = 1
      // Disparition : les gardiens déjà alertés perdent le héros de vue un instant.
      const lose = skillExtra(skill, 'camoLose')
      if (lose > 0) {
        for (const g of state.guardians) {
          if (g.hp > 0 && g.alerted && distanceSquared(g.x, g.y, hero.x, hero.y) <= GUARDIAN_VISION * GUARDIAN_VISION) stunGuardian(g, lose)
        }
      }
      return here
    }
    case 'bind':
      hero.bindArrows = effect.count
      hero.bindRoot = effect.root
      return here
    case 'thunder': {
      const stun = extraOf(state.def, 'thunderStun')
      const storm = extraOf(state.def, 'thunderStorm')
      const hits: { g: Guardian; along: number }[] = []
      let end = here
      if (storm > 0) {
        // Tempête : des éclairs au hasard dans la pièce, 4 dégâts chacun à ceux qui sont tout près de l'impact.
        const free = freeTilesOfHeroRoom(room, state)
        for (let i = 0; i < storm && free.length > 0; i++) {
          const tile = free.splice(nextInt(state.rng, free.length), 1)[0] as { x: number; y: number }
          const x = tile.x * UNIT + UNIT / 2
          const y = tile.y * UNIT + UNIT / 2
          if (i === 0) end = { x, y }
          for (const g of state.guardians) {
            if (g.hp > 0 && distanceSquared(g.x, g.y, x, y) <= 1500 * 1500) {
              damageGuardian(state, g, 4, skill.damagePercent)
              hits.push({ g, along: 0 })
            }
          }
        }
      } else {
        const fx = hero.faceX
        const fy = hero.faceY
        const len = isqrt(fx * fx + fy * fy)
        const pierce = extraOf(state.def, 'thunderBarricade') > 0
        const reach = thunderReach(room, state, effect.range, fx, fy, len, pierce)
        for (const g of state.guardians) {
          if (g.hp <= 0) continue
          const half = GUARDIANS[g.kind].half
          const rx = g.x - hero.x
          const ry = g.y - hero.y
          const along = Math.trunc((rx * fx + ry * fy) / len)
          const across = Math.abs(Math.trunc((rx * fy - ry * fx) / len))
          if (along < 0 || along > reach + half || across > effect.radius + half) continue
          damageGuardian(state, g, effect.damage, skill.damagePercent)
          hits.push({ g, along })
        }
        if (pierce) {
          for (const b of state.barricades) {
            if (b.hp <= 0) continue
            const c = center(b)
            const rx = c.x - hero.x
            const ry = c.y - hero.y
            const along = Math.trunc((rx * fx + ry * fy) / len)
            const across = Math.abs(Math.trunc((rx * fy - ry * fx) / len))
            if (along >= 0 && along <= reach + UNIT / 2 && across <= effect.radius + UNIT / 2) damageBarricade(b, effect.damage)
          }
        }
        // Foudre en chaîne : l'éclair saute du dernier gardien touché au plus proche qui ne l'a pas été.
        const last = hits.reduce<{ g: Guardian; along: number } | null>((best, h) => (best === null || h.along > best.along ? h : best), null)
        if (last && extraOf(state.def, 'thunderChain') > 0) {
          let next: Guardian | null = null
          let nextDistance = 3000 * 3000 + 1
          for (const g of state.guardians) {
            if (g.hp <= 0 || hits.some((h) => h.g === g)) continue
            const d = distanceSquared(g.x, g.y, last.g.x, last.g.y)
            if (d < nextDistance) {
              next = g
              nextDistance = d
            }
          }
          if (next) {
            damageGuardian(state, next, effect.damage, skill.damagePercent)
            hits.push({ g: next, along: last.along })
          }
        }
        end = { x: hero.x + Math.trunc((fx * reach) / len), y: hero.y + Math.trunc((fy * reach) / len) }
      }
      if (hits.length === 0) return null
      if (stun > 0) for (const { g } of hits) stunGuardian(g, stun)
      breakCamouflage(state)
      return end
    }
    case 'huntertrap': {
      const free = freeTilesOfHeroRoom(room, state)
      if (free.length === 0) return null
      const count = Math.min(effect.count, free.length)
      for (let i = 0; i < count; i++) {
        const tile = free.splice(nextInt(state.rng, free.length), 1)[0] as { x: number; y: number }
        spawnZone(state, {
          x: tile.x * UNIT + UNIT / 2, y: tile.y * UNIT + UNIT / 2, radius: effect.radius + skillExtra(skill, 'trapRadius'), ticks: effect.ticks,
          trap: true, damage: effect.damage, damagePercent: skill.damagePercent ?? 0, slow: effect.slow + skillExtra(skill, 'trapSlow'),
          stun: skillExtra(skill, 'trapStun'), net: skillExtra(skill, 'trapNet') > 0,
        })
      }
      return here
    }
    case 'poison': {
      const targets = state.guardians
        .map((g, index) => ({ g, index, d: distanceSquared(g.x, g.y, hero.x, hero.y) }))
        .filter(({ g, d }) => g.hp > 0 && d <= effect.range * effect.range && hasSight(room, hero.x, hero.y, g.x, g.y))
        .sort((a, b) => a.d - b.d || a.index - b.index)
        .slice(0, effect.count)
      if (targets.length === 0) return null
      const percent = state.def.damagePercent + (skill.damagePercent ?? 0)
      const tenths = percent === 0 ? effect.tenths : Math.max(1, Math.trunc((effect.tenths * (100 + percent)) / 100))
      for (const { g } of targets) {
        poisonGuardian(g, effect.ticks, tenths)
        g.alerted = true
        g.hitTick = state.tick
      }
      const first = targets[0]!.g
      hero.shotTick = state.tick
      hero.shotFromX = hero.x
      hero.shotFromY = hero.y
      hero.shotToX = first.x
      hero.shotToY = first.y
      breakCamouflage(state)
      return here
    }
  }
}

// Fin de la charge : la flèche part et touche tout ce qui est à portée à cet instant.
function releaseVolley(room: Room, state: RaidState, def: HeroDef): void {
  const hero = state.hero
  hero.charging = false
  for (const skill of def.skills) {
    if (skill.effect.type !== 'volley') continue
    fireVolley(room, state, skill)
    // Tir de barrage : la salve repart tant qu'il en reste.
    if (hero.volleyLeft > 0) {
      hero.volleyLeft--
      hero.rootTicks = skill.effect.root
      hero.charging = true
    }
  }
}

// La flèche d'une salve : tout ce qui est à portée, ou, pour le tireur d'élite, un seul gardien et plus fort. Zone persistante : un feu au sol
// là où elle a frappé.
function fireVolley(room: Room, state: RaidState, skill: SkillDef): void {
  const hero = state.hero
  const effect = skill.effect as Extract<SkillEffect, { type: 'volley' }>
  const sniper = skillExtra(skill, 'sniper')
  if (sniper > 0) {
    const target = nearestGuardian(room, state, effect.range)
    if (target) damageGuardian(state, target, sniper, skill.damagePercent)
    return
  }
  damageBarricadesAround(state, hero.x, hero.y, effect.range, effect.damage)
  damageGuardiansAround(room, state, hero.x, hero.y, effect.range, effect.damage, true, undefined, skill.damagePercent)
  const burn = skillExtra(skill, 'volleyZone')
  if (burn > 0) {
    const target = nearestGuardian(room, state, effect.range)
    if (target) spawnZone(state, { x: target.x, y: target.y, radius: 2000, ticks: burn, period: TICK_RATE / 2, damage: 1, damagePercent: skill.damagePercent ?? 0 })
  }
}

// Avance la simulation d'un tick. Modifie `state` sur place.
// Ordre : minuteries, regard, compétence, déplacement (ou bond), attaque, gardiens et projectiles, pièges, fin du raid.
export function step(room: Room, state: RaidState, rawInput: RaidInput): void {
  if (state.status !== 'running') return
  const input = normalizeInput(rawInput)
  const hero = state.hero
  const def = state.def

  for (let i = 0; i < hero.skillCooldowns.length; i++) if ((hero.skillCooldowns[i] as number) > 0) (hero.skillCooldowns[i] as number)--
  for (const trap of state.traps) if (trap.disabledTicks > 0) trap.disabledTicks--
  if (hero.barrierTicks > 0 && --hero.barrierTicks === 0) hero.barrier = 0
  if (hero.camoTicks > 0) hero.camoTicks--
  for (let i = 0; i < hero.chargeWindow.length; i++) {
    if ((hero.chargeWindow[i] as number) > 0 && --(hero.chargeWindow[i] as number) === 0 && (hero.chargeLeft[i] as number) > 0) {
      // La fenêtre se ferme avec des charges inutilisées : la recharge commence.
      hero.chargeLeft[i] = 0
      hero.skillCooldowns[i] = Math.max(hero.skillCooldowns[i] as number, (def.skills[i] as SkillDef).cooldown)
    }
  }
  if (def.soloPercent) hero.seen = countGuardiansInView(room, state)
  if (hero.hasteTicks > 0 && --hero.hasteTicks === 0) hero.hastePercent = 0
  updateHeroBuffs(room, state)
  updateMageBuffs(room, state)
  if (hero.rootTicks > 0 && --hero.rootTicks === 0 && hero.charging) releaseVolley(room, state, def)

  if (input.mx !== 0 || input.my !== 0) {
    hero.faceX = input.mx
    hero.faceY = input.my
  }

  // Une compétence maintenue se relance dès qu'elle est prête, comme l'attaque.
  // Fureur frénétique : ni Garde ni Second souffle. Barrière 80 : aucun sort tant qu'elle tient.
  const lockedByFury = (skill: SkillDef) =>
    (hero.buffs.furyTicks > 0 && extraOf(def, 'furyLock') > 0 && (skill.effect.type === 'guard' || skill.effect.type === 'heal')) ||
    (hero.barrier > 0 && extraOf(def, 'barrierLock') > 0)
  if (input.skill > 0 && hero.skillCooldowns[input.skill - 1] === 0 && !lockedByFury(def.skills[input.skill - 1] as SkillDef)) {
    const skill = def.skills[input.skill - 1] as SkillDef
    const focus = applySkill(room, state, skill)
    if (focus) {
      const slot = input.skill - 1
      let cooldown = skill.cooldown
      if (hero.cooldownRebate > 0) {
        cooldown = Math.trunc((cooldown * (100 - hero.cooldownRebate)) / 100)
        hero.cooldownRebate = 0
      }
      // Charges : la première ouvre une fenêtre de 2 s pour relancer sans attendre la recharge, qui ne commence qu'avec la dernière.
      const charges = skillExtra(skill, 'charges')
      if (charges > 0) {
        if (hero.chargeLeft[slot] === 0) {
          hero.chargeLeft[slot] = charges
          hero.chargeWindow[slot] = CHARGE_WINDOW
          cooldown = CHARGE_GAP
        } else {
          const left = (hero.chargeLeft[slot] as number) - 1
          hero.chargeLeft[slot] = left
          if (left === 0) hero.chargeWindow[slot] = 0
          else cooldown = CHARGE_GAP
        }
      }
      if (state.report) state.report.cast = true
      hero.skillCooldowns[slot] = cooldown
      hero.fxSkill = input.skill
      hero.fxTick = state.tick
      hero.fxX = focus.x
      hero.fxY = focus.y
      hero.fxFromX = hero.x
      hero.fxFromY = hero.y
      // Ce que la compétence prépare pour la suite : de la vitesse, une flèche plus forte.
      const haste = skillExtra(skill, 'haste')
      if (haste > 0) {
        hero.hasteTicks = HASTE_TICKS
        hero.hastePercent = Math.max(hero.hastePercent, haste)
      }
      const arrow = skillExtra(skill, 'nextArrow')
      if (arrow > 0) hero.nextArrow = arrow
      // Poussière : la roulade ralentit les gardiens tout près.
      const dust = skillExtra(skill, 'dust')
      if (dust > 0) {
        for (const g of state.guardians) if (g.hp > 0 && distanceSquared(g.x, g.y, hero.x, hero.y) <= 2000 * 2000) slowGuardian(g, dust)
      }
    }
  }

  const crushed = ejectFromGates(room, state, hero, def.half)

  if (hero.dashTicks > 0) {
    moveAxis(room, state, 'x', hero.dashX)
    moveAxis(room, state, 'y', hero.dashY)
    hero.dashTicks--
    const strike = extraOf(def, 'chargeDamage')
    if (strike > 0) {
      for (const g of state.guardians) {
        if (g.hp <= 0 || g.hitTick >= hero.fxTick || distanceSquared(g.x, g.y, hero.x, hero.y) > 900 * 900) continue
        damageGuardian(state, g, strike)
        const stun = extraOf(def, 'chargeStun')
        if (stun > 0) stunGuardian(g, stun)
      }
    }
    if (hero.dashTicks === 0 && extraOf(def, 'chargeBoom') > 0) hero.buffs.boom = extraOf(def, 'chargeBoom') * def.attack.damage
  } else if (hero.rootTicks === 0 || (hero.charging && extraOf(def, 'chargeMove') > 0)) {
    const len = isqrt(input.mx * input.mx + input.my * input.my)
    if (len > 0) {
      const magnitude = Math.min(len, INPUT_AXIS_MAX)
      const bonus = (hero.hasteTicks > 0 ? hero.hastePercent : 0) + (hero.camoTicks > 0 ? extraOf(def, 'camoHaste') : 0) + (hero.buffs.furyTicks > 0 ? extraOf(def, 'furyMove') : 0) + (hero.barrier > 0 ? extraOf(def, 'barrierSpeed') : 0)
      const scale = (bonus > 0 ? Math.trunc((def.speed * (100 + bonus)) / 100) : def.speed) * magnitude
      const denominator = INPUT_AXIS_MAX * len
      // La toile collante divise la vitesse de celui qui est dessus (bonds et éclair ne sont pas ralentis).
      const slowed = state.traps.some(
        (t) => t.kind === 'glue' && t.disabledTicks === 0 && t.turnedTicks === 0 && Math.floor(hero.x / UNIT) === t.x && Math.floor(hero.y / UNIT) === t.y,
      )
      if (slowed) state.report?.traps.add('glue')
      // Tir en mouvement : pendant la charge d'une salve, le héros avance à demi-vitesse.
      const divisor = (slowed ? GLUE_SLOWDOWN : 1) * (hero.rootTicks > 0 ? 2 : 1)
      moveAxis(room, state, 'x', Math.trunc(Math.trunc((input.mx * scale) / denominator) / divisor))
      moveAxis(room, state, 'y', Math.trunc(Math.trunc((input.my * scale) / denominator) / divisor))
    }
  }

  if (hero.attackCooldown > 0) hero.attackCooldown--
  if (input.attack && hero.attackCooldown === 0) {
    hero.attackCooldown = attackCooldownOf(state, def.attack.cooldown)
    performAttack(room, state, def)
  }

  if (hero.invulnTicks > 0) hero.invulnTicks--

  updateZones(room, state)
  updateTurnedTraps(state)
  updateGuardians(room, state)

  // Une mine explose au contact même si le héros est invulnérable : elle est alors gaspillée.
  for (const trap of state.traps) {
    if (trap.kind !== 'mine' || trap.turnedTicks > 0 || !isTrapActive(trap, state.tick) || !overlapsTile(hero.x, hero.y, def.half, trap)) continue
    state.report?.traps.add('mine')
    trap.spent = true
    if (hero.invulnTicks === 0) {
      hurtHero(state, TRAPS.mine.damage)
      hero.invulnTicks = TRAP_INVULN_TICKS
      hero.invulnFromSkill = false
    }
  }

  if (crushed && hero.invulnTicks === 0) {
    state.report?.traps.add('gate')
    hurtHero(state, TRAPS.gate.damage)
    hero.invulnTicks = TRAP_INVULN_TICKS
    hero.invulnFromSkill = false
  }

  if (hero.invulnTicks === 0) {
    for (const trap of state.traps) {
      const damage = trapDamage(room, state, trap, def.half)
      if (damage > 0) {
        state.report?.traps.add(trap.kind.startsWith('blade-') ? 'blade' : trap.kind)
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
