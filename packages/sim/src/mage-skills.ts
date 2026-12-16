import { TICK_RATE } from './config.ts'
import { GUARDIANS } from './content.ts'
import type { SkillDef, SkillEffect } from './content.ts'
import { hasSight, moveBody } from './collision.ts'
import { extraOf, skillExtra } from './extras.ts'
import { UNIT, isqrt } from './fixed.ts'
import { damageGuardian, damageGuardiansAround, nearestGuardian } from './guardians.ts'
import { burnGuardian, poisonGuardian, slowGuardian, stunGuardian } from './statuses.ts'
import { spawnZone } from './zones.ts'
import type { Guardian, RaidState, Room } from './types.ts'

// Les compétences du mage qui ont leur propre mécanique : Nova de givre, Chaîne d'éclair, Faille, Emprise, Sanctuaire, Brise-temps, et ce qui dure
// (recharge accélérée, Barrière qui se reforme, gardiens contrôlés, explosions de brûlés).

const d2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by)
const here = (state: RaidState) => ({ x: state.hero.x, y: state.hero.y })
const alive = (state: RaidState): Guardian[] => state.guardians.filter((g) => g.hp > 0 && g.dominateTicks === 0)

// --- Nova de givre -----------------------------------------------------------------------------------------------------------

export function castNova(room: Room, state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'nova' }>): { x: number; y: number } | null {
  const hero = state.hero
  const field = skillExtra(skill, 'novaField') > 0
  const radius = effect.radius * (field ? 2 : 1)
  const freeze = skillExtra(skill, 'novaFreeze')
  const chill = skillExtra(skill, 'novaChill') > 0
  let hit = false
  for (const g of alive(state)) {
    if (d2(g.x, g.y, hero.x, hero.y) > radius * radius || !hasSight(room, hero.x, hero.y, g.x, g.y)) continue
    // Le champ de givre ne blesse pas : il ralentit tant que le gardien y reste.
    if (!field) damageGuardian(state, g, effect.damage, skill.damagePercent)
    slowGuardian(g, effect.ticks)
    if (freeze > 0) stunGuardian(g, freeze)
    if (chill) poisonGuardian(g, effect.ticks, 10)
    hit = true
  }
  if (!hit) return null
  if (field) spawnZone(state, { x: hero.x, y: hero.y, radius, ticks: effect.ticks, period: 15, slow: 30 })
  return here(state)
}

// --- Chaîne d'éclair ---------------------------------------------------------------------------------------------------------

export function castChain(room: Room, state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'chain' }>): { x: number; y: number } | null {
  const hero = state.hero
  const first = nearestGuardian(room, state, effect.range)
  if (!first) return null
  const path: Guardian[] = [first]
  if (skillExtra(skill, 'chainAll') > 0) {
    // Tous les gardiens de la pièce, un dégât chacun.
    for (const g of alive(state)) if (g !== first && d2(g.x, g.y, hero.x, hero.y) <= 8 * UNIT * 8 * UNIT) path.push(g)
  } else {
    const hops = skillExtra(skill, 'chainEndless') > 0 ? 12 : effect.count
    for (let i = 0; i < hops; i++) {
      const last = path[path.length - 1] as Guardian
      let next: Guardian | null = null
      let best = effect.radius * effect.radius
      for (const g of alive(state)) {
        if (path.includes(g)) continue
        const d = d2(g.x, g.y, last.x, last.y)
        if (d <= best && hasSight(room, last.x, last.y, g.x, g.y)) {
          next = g
          best = d
        }
      }
      if (!next) break
      path.push(next)
    }
  }
  const all = skillExtra(skill, 'chainAll') > 0
  const endless = skillExtra(skill, 'chainEndless') > 0
  const keep = skillExtra(skill, 'chainKeep') > 0
  const stun = skillExtra(skill, 'chainStun')
  const burnBonus = skillExtra(skill, 'chainBurn')
  hero.fxPath = [hero.x, hero.y]
  path.forEach((g, i) => {
    // 4, 3, 2… : un point de moins à chaque saut (la moitié des sauts avec « Conduction ») ; jamais moins de 1.
    const lost = endless ? i : keep ? Math.trunc((i + 1) / 2) : i
    const damage = all ? 1 : Math.max(1, effect.damage - lost)
    damageGuardian(state, g, damage, (skill.damagePercent ?? 0) + (g.burnTicks > 0 ? burnBonus : 0))
    if (stun > 0) stunGuardian(g, stun)
    hero.fxPath.push(g.x, g.y)
  })
  hero.fxPathTick = state.tick
  return { x: first.x, y: first.y }
}

// --- Faille ------------------------------------------------------------------------------------------------------------------

export function castRift(state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'rift' }>): { x: number; y: number } | null {
  const hero = state.hero
  const all = skillExtra(skill, 'riftAll') > 0
  const radius = all ? 20 * UNIT : effect.radius
  if (!alive(state).some((g) => d2(g.x, g.y, hero.x, hero.y) <= radius * radius)) return null
  const stun = all ? 0 : skillExtra(skill, 'riftStun')
  spawnZone(state, {
    x: hero.x, y: hero.y, radius, ticks: effect.ticks, period: 30, pull: 80, stun,
    slow: all ? 0 : skillExtra(skill, 'riftSlow') > 0 ? 30 : 0,
    damage: skillExtra(skill, 'riftDamage'), damagePercent: skill.damagePercent ?? 0,
  })
  // « Singularité » : le héros ne bouge plus tant que la faille dure.
  if (skillExtra(skill, 'riftRoot') > 0) hero.rootTicks = Math.max(hero.rootTicks, effect.ticks)
  return here(state)
}

// --- Emprise -----------------------------------------------------------------------------------------------------------------

export function castDominate(room: Room, state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'dominate' }>): { x: number; y: number } | null {
  const hero = state.hero
  const targets = alive(state)
    .map((g, index) => ({ g, index, d: d2(g.x, g.y, hero.x, hero.y) }))
    .filter(({ g, d }) => d <= 7 * UNIT * 7 * UNIT && hasSight(room, hero.x, hero.y, g.x, g.y))
    .sort((a, b) => a.d - b.d || a.index - b.index)
    .slice(0, effect.count)
  if (targets.length === 0) return null
  const kamikaze = skillExtra(skill, 'dominateKamikaze') > 0
  for (const { g } of targets) {
    g.dominateTicks = effect.ticks
    g.dominateBlast = kamikaze ? 6 : skillExtra(skill, 'dominateBlast') > 0 ? 2 : 0
    g.dominatePower = skillExtra(skill, 'dominateDamage')
    g.alerted = true
    const hp = skillExtra(skill, 'dominateHp')
    if (hp > 0) g.hp = Math.trunc((g.hp * (100 + hp)) / 100)
  }
  return here(state)
}

const REACH_FALLBACK = 900

// Un gardien contrôlé se bat pour le héros : il va vers le gardien hostile le plus proche et le frappe de sa force habituelle.
function actDominated(room: Room, state: RaidState, g: Guardian): void {
  const def = GUARDIANS[g.kind]
  if (g.cooldown > 0) g.cooldown--
  if (g.stunTicks > 0) return
  let target: Guardian | null = null
  let best = 9 * UNIT * 9 * UNIT
  for (const other of state.guardians) {
    if (other === g || other.hp <= 0 || other.dominateTicks > 0) continue
    const d = d2(other.x, other.y, g.x, g.y)
    if (d < best && hasSight(room, g.x, g.y, other.x, other.y)) {
      target = other
      best = d
    }
  }
  if (!target) return
  const reach = Math.min(def.reach, def.role === 'melee' ? REACH_FALLBACK : def.reach)
  if (best > reach * reach) {
    if (g.rootTicks > 0 || def.speed === 0) return
    const dx = target.x - g.x
    const dy = target.y - g.y
    const len = Math.max(1, isqrt(dx * dx + dy * dy))
    const speed = g.slowTicks > 0 ? Math.trunc(def.speed / 2) : def.speed
    moveBody(room, state, g, def.half, 'x', Math.trunc((dx * speed) / len))
    moveBody(room, state, g, def.half, 'y', Math.trunc((dy * speed) / len))
    return
  }
  if (g.cooldown === 0 && def.damage > 0) {
    const hit = Math.max(1, Math.trunc((def.damage * (100 + g.dominatePower)) / 100))
    target.hp = Math.max(0, target.hp - hit)
    target.alerted = true
    target.hitTick = state.tick
    g.cooldown = def.cooldown
    g.actTick = state.tick
  }
}

function endDomination(room: Room, state: RaidState, g: Guardian): void {
  const blast = g.dominateBlast
  g.dominateBlast = 0
  g.dominatePower = 0
  if (blast <= 0) return
  const radius = blast >= 6 ? 3 * UNIT : 2 * UNIT
  for (const other of state.guardians) {
    if (other === g || other.hp <= 0 || other.dominateTicks > 0 || d2(other.x, other.y, g.x, g.y) > radius * radius) continue
    damageGuardian(state, other, blast)
  }
  // Un gardien qui se jette sur ses alliés y laisse la vie.
  if (blast >= 6) g.hp = 0
  void room
}

// --- Sanctuaire --------------------------------------------------------------------------------------------------------------

export function castSanctuary(state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'sanctuary' }>): { x: number; y: number } {
  const hero = state.hero
  const rate = skillExtra(skill, 'sanctuaryRate')
  const period = Math.max(4, Math.trunc((15 * 100) / (100 + rate)))
  const common = { x: hero.x, y: hero.y, radius: effect.radius, ticks: effect.ticks }
  spawnZone(state, {
    ...common, period, heal: effect.heal, slow: skillExtra(skill, 'sanctuarySlow') > 0 ? 45 : 30,
    follow: skillExtra(skill, 'sanctuaryFollow') > 0, shield: skillExtra(skill, 'sanctuaryShield') > 0,
  })
  // « Lumière sainte » : les gardiens dedans brûlent doucement (une seconde de période, une zone à part).
  if (skillExtra(skill, 'sanctuaryDamage') > 0) spawnZone(state, { ...common, period: 30, damage: 1, damagePercent: skill.damagePercent ?? 0, follow: skillExtra(skill, 'sanctuaryFollow') > 0 })
  return here(state)
}

// --- Brise-temps -------------------------------------------------------------------------------------------------------------

export function castTimebreak(state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'timebreak' }>): { x: number; y: number } | null {
  const hero = state.hero
  const frozen = alive(state).filter((g) => d2(g.x, g.y, hero.x, hero.y) <= effect.radius * effect.radius)
  if (frozen.length === 0) return null
  for (const g of frozen) stunGuardian(g, effect.ticks)
  hero.buffs.timeTicks = effect.ticks
  hero.buffs.timeRate = skillExtra(skill, 'timeRate')
  hero.buffs.timeAcc = 0
  return here(state)
}

// --- Un tick des effets de durée du mage -------------------------------------------------------------------------------------

export function updateMageBuffs(room: Room, state: RaidState): void {
  const hero = state.hero
  const b = hero.buffs
  // Pendant le Brise-temps, les compétences se rechargent plus vite : un tick de plus de temps en temps.
  if (b.timeTicks > 0) {
    b.timeAcc += b.timeRate
    while (b.timeAcc >= 100) {
      b.timeAcc -= 100
      for (let i = 0; i < hero.skillCooldowns.length; i++) if ((hero.skillCooldowns[i] as number) > 0) (hero.skillCooldowns[i] as number)--
    }
    if (--b.timeTicks === 0) {
      b.timeRate = 0
      b.timeAcc = 0
    }
  }
  // La Barrière se reforme toute seule, sans recharge, toutes les 8 s.
  if (extraOf(state.def, 'barrierAuto') > 0) {
    const skill = state.def.skills.find((s) => s.effect.type === 'barrier')
    if (skill && skill.effect.type === 'barrier') {
      if (hero.barrier > 0) b.barrierWait = 0
      else if (++b.barrierWait >= 8 * TICK_RATE) {
        hero.barrier = skill.effect.absorb
        hero.barrierTicks = skill.effect.ticks
        b.barrierWait = 0
      }
    }
  }
  const burst = extraOf(state.def, 'fireBurst') > 0
  for (const g of state.guardians) {
    // Un brûlé qui meurt explose.
    if (burst && g.hp <= 0 && g.burnTicks > 0) {
      g.burnTicks = 0
      g.burnTenths = 0
      damageGuardiansAround(room, state, g.x, g.y, 2 * UNIT, 3, false)
    }
    if (g.hp <= 0) continue
    if (g.dominateTicks > 0) {
      actDominated(room, state, g)
      if (extraOf(state.def, 'dominateAura') > 0) {
        for (const other of state.guardians) if (other.hp > 0 && other.dominateTicks === 0 && d2(other.x, other.y, g.x, g.y) <= 2 * UNIT * 2 * UNIT) slowGuardian(other, 15)
      }
      if (--g.dominateTicks === 0) endDomination(room, state, g)
    }
  }
}
