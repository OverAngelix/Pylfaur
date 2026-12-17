import { TICK_RATE } from './config.ts'
import { GUARDIANS } from './content.ts'
import type { SkillDef, SkillEffect } from './content.ts'
import { hasSight, moveBody } from './collision.ts'
import { extraOf, skillExtra } from './extras.ts'
import { UNIT, isqrt } from './fixed.ts'
import { damageGuardian, damageGuardiansAround } from './guardians.ts'
import { stunGuardian } from './statuses.ts'
import { healHero } from './zones.ts'
import type { Ally, Guardian, RaidState, Room } from './types.ts'

// Les compétences de l'épéiste qui durent ou qui ont un état : Frappe fatale (charge), Second souffle, Soif de sang, Fureur, Éveil des sentinelles.
// Les effets de durée vivent dans `hero.buffs` (nul au départ, absent de l'empreinte tant qu'il l'est) et les alliés dans `state.allies`.

const d2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by)
const here = (state: RaidState) => ({ x: state.hero.x, y: state.hero.y })

// Soigne le héros : les soins sont plus forts avec l'arbre (`healPercent`). Ce qui dépasse la vie maximale peut devenir une barrière.
export function heal(state: RaidState, amount: number, barrierCap = 0): void {
  const hero = state.hero
  const percent = state.def.healPercent ?? 0
  const total = percent === 0 ? amount : Math.trunc((amount * (100 + percent)) / 100)
  const room = state.def.maxHp - hero.hp
  healHero(state, total)
  const over = total - room
  if (barrierCap > 0 && over > 0) {
    hero.barrier = Math.min(barrierCap, hero.barrier + over)
    hero.barrierTicks = Math.max(hero.barrierTicks, 10 * TICK_RATE)
  }
}

// Le gardien le plus proche, dans l'arc devant le héros et à portée.
function frontTarget(room: Room, state: RaidState, range: number): Guardian | null {
  const hero = state.hero
  let best: Guardian | null = null
  let bestD = Infinity
  for (const g of state.guardians) {
    if (g.hp <= 0) continue
    const d = d2(g.x, g.y, hero.x, hero.y)
    if (d > range * range || d >= bestD || !hasSight(room, hero.x, hero.y, g.x, g.y)) continue
    const dx = g.x - hero.x
    const dy = g.y - hero.y
    const dot = dx * hero.faceX + dy * hero.faceY
    const len = hero.faceX * hero.faceX + hero.faceY * hero.faceY
    if (d > 400 * 400 && !(dot > 0 && 4 * dot * dot >= d * len)) continue
    best = g
    bestD = d
  }
  return best
}

// --- Frappe fatale -----------------------------------------------------------------------------------------------------------

export function castDeathblow(room: Room, state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'deathblow' }>): { x: number; y: number } | null {
  if (!frontTarget(room, state, effect.range)) return null
  const hero = state.hero
  // Le coup se charge : le héros reste planté, puis la lame tombe sur ce qui est devant lui à cet instant.
  hero.rootTicks = Math.max(hero.rootTicks, effect.root)
  hero.buffs.blowTicks = effect.root
  hero.buffs.blowSlot = state.def.skills.indexOf(skill) + 1
  return here(state)
}

export function releaseBlow(room: Room, state: RaidState): void {
  const hero = state.hero
  const slot = hero.buffs.blowSlot
  hero.buffs.blowSlot = 0
  const skill = state.def.skills[slot - 1]
  if (!skill || skill.effect.type !== 'deathblow') return
  const effect = skill.effect
  const g = frontTarget(room, state, effect.range)
  if (!g) return
  const max = GUARDIANS[g.kind].hp
  let damage = effect.damage
  if (skillExtra(skill, 'blowLow') > 0 && g.hp * 4 < max) damage *= 2
  if (skillExtra(skill, 'blowDouble') > 0) damage *= 2
  if (skillExtra(skill, 'blowExecute') > 0) damage = g.hp * 100 < 15 * max ? 99 : Math.max(1, Math.trunc((damage * 7) / 10))
  damageGuardian(state, g, damage, skill.damagePercent)
  // « Transperce » : le gardien juste derrière, dans la même direction, prend le coup lui aussi.
  if (skillExtra(skill, 'blowPierce') > 0) {
    const behind = state.guardians
      .filter((o) => o !== g && o.hp > 0 && d2(o.x, o.y, g.x, g.y) <= 1600 * 1600 && (o.x - g.x) * hero.faceX + (o.y - g.y) * hero.faceY > 0)
      .sort((a, b) => d2(a.x, a.y, g.x, g.y) - d2(b.x, b.y, g.x, g.y))[0]
    if (behind) damageGuardian(state, behind, damage, skill.damagePercent)
  }
  if (skillExtra(skill, 'blowDouble') > 0) hero.rootTicks = Math.max(hero.rootTicks, 30)
  // Un gardien tué rend la moitié de la recharge.
  if (g.hp <= 0 && skillExtra(skill, 'blowRefund') > 0) hero.skillCooldowns[slot - 1] = Math.trunc((hero.skillCooldowns[slot - 1] as number) / 2)
}

// --- Second souffle ----------------------------------------------------------------------------------------------------------

export function castHeal(state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'heal' }>): { x: number; y: number } {
  const hero = state.hero
  const total = Math.trunc((state.def.maxHp * effect.percent) / 100)
  const barrierCap = skillExtra(skill, 'healBarrier') > 0 ? 15 : 0
  if (skillExtra(skill, 'healSlow') > 0) {
    // Soin étalé sur 8 s, 50 % plus fort.
    hero.buffs.regenLeft += Math.trunc((total * 3) / 2)
    hero.buffs.regenTicks = Math.max(hero.buffs.regenTicks, 8 * TICK_RATE)
  } else {
    heal(state, total, barrierCap)
    const over = skillExtra(skill, 'healOver')
    if (over > 0) {
      hero.buffs.regenLeft += over
      hero.buffs.regenTicks = Math.max(hero.buffs.regenTicks, 3 * TICK_RATE)
    }
  }
  const invuln = skillExtra(skill, 'healInvuln')
  if (invuln > 0) {
    hero.invulnTicks = Math.max(hero.invulnTicks, invuln + 1)
    hero.invulnFromSkill = true
  }
  return here(state)
}

// --- Soif de sang et Fureur --------------------------------------------------------------------------------------------------

export function castBloodlust(state: RaidState, effect: Extract<SkillEffect, { type: 'bloodlust' }>): { x: number; y: number } {
  state.hero.buffs.lustTicks = effect.ticks
  state.hero.buffs.lustHeal = effect.heal
  return here(state)
}

export function castFury(state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'fury' }>): { x: number; y: number } {
  const b = state.hero.buffs
  b.furyTicks = effect.ticks
  b.furySpeed = effect.speed + skillExtra(skill, 'furySpeed')
  b.furyDamage = effect.damage
  b.furyHits = 0
  const stun = skillExtra(skill, 'furyStun')
  if (stun > 0) {
    for (const g of state.guardians) if (g.hp > 0 && d2(g.x, g.y, state.hero.x, state.hero.y) <= 2 * UNIT * 2 * UNIT) stunGuardian(g, stun)
  }
  return here(state)
}

// Le temps de recharge de l'attaque : plus court sous Fureur et sous Soif de sang (« +20 % de vitesse d'attaque »).
export function attackCooldownOf(state: RaidState, base: number): number {
  const b = state.hero.buffs
  let speed = 0
  if (b.furyTicks > 0) speed += b.furySpeed
  if (b.lustTicks > 0) speed += extraOf(state.def, 'lustSpeed')
  return speed === 0 ? base : Math.max(2, Math.trunc((base * 100) / (100 + speed)))
}

// Ce que l'attaque de mêlée rapporte en plus : points de dégâts par coup (Fureur), pourcentage de dégâts (Soif de sang cruelle).
export function strikeBonus(state: RaidState): { damage: number; percent: number } {
  const b = state.hero.buffs
  let damage = 0
  let percent = 0
  if (b.furyTicks > 0) {
    damage += b.furyDamage
    // « Œil du guerrier » : le 3e coup frappe plus fort.
    if ((b.furyHits + 1) % 3 === 0) damage += extraOf(state.def, 'furyThird')
    percent += extraOf(state.def, 'furyPercent')
  }
  if (b.lustTicks > 0) percent += extraOf(state.def, 'lustPain') > 0 ? 40 : 0
  if (b.boom > 0) damage += b.boom
  return { damage, percent }
}

// Après un coup de mêlée : `hit` gardiens touchés, `killed` tués, `first` le premier touché.
export function afterStrike(state: RaidState, hit: number, killed: number, first: Guardian | null): void {
  if (hit === 0) return
  const b = state.hero.buffs
  const def = state.def
  if (b.boom > 0) b.boom = 0
  if (b.furyTicks > 0) {
    b.furyHits++
    if (killed > 0) b.furyTicks += killed * extraOf(def, 'furyKill')
  }
  if (b.lustTicks > 0) {
    let amount = b.lustHeal
    if (first && first.hp * 2 < GUARDIANS[first.kind].hp && extraOf(def, 'lustHalf') > 0) amount *= 2
    if (extraOf(def, 'lustPain') > 0 && state.hero.hp > 1) {
      if (state.report) state.report.damaged = true
      state.hero.hp--
    }
    heal(state, amount + killed * extraOf(def, 'lustKill'), extraOf(def, 'lustBarrier') > 0 ? 15 : 0)
  }
}

// --- Éveil des sentinelles --------------------------------------------------------------------------------------------------------

export function castSummon(state: RaidState, skill: SkillDef, effect: Extract<SkillEffect, { type: 'summon' }>): { x: number; y: number } {
  const hero = state.hero
  const boss = skillExtra(skill, 'allyBoss') > 0
  const count = boss ? 1 : effect.count
  const angle = (n: number) => [[900, 0], [-900, 0], [0, 900], [0, -900], [650, 650], [-650, 650]][n % 6] as [number, number]
  for (let i = 0; i < count; i++) {
    const [ox, oy] = angle(i)
    const ally: Ally = {
      x: hero.x + ox,
      y: hero.y + oy,
      ticks: boss ? effect.ticks * 2 : effect.ticks,
      cooldown: 0,
      power: boss ? 4 : 1,
      percent: skillExtra(skill, 'allyPercent'),
      blast: skillExtra(skill, 'allyBlast') > 0 ? 2 : 0,
      speed: skillExtra(skill, 'allySpeed'),
      heal: skillExtra(skill, 'allyHeal'),
    }
    state.allies.push(ally)
  }
  if (state.allies.length > 6) state.allies.splice(0, state.allies.length - 6)
  return here(state)
}

const ALLY_HALF = 300
const ALLY_SPEED = 110

function updateAllies(room: Room, state: RaidState): void {
  const hero = state.hero
  for (const ally of state.allies) {
    ally.ticks--
    if (ally.cooldown > 0) ally.cooldown--
    if (ally.heal > 0 && ally.ticks % 60 === 0) heal(state, ally.heal)
    let target: Guardian | null = null
    let targetD = 7 * UNIT * 7 * UNIT
    for (const g of state.guardians) {
      if (g.hp <= 0) continue
      const d = d2(g.x, g.y, ally.x, ally.y)
      if (d < targetD && hasSight(room, ally.x, ally.y, g.x, g.y)) {
        target = g
        targetD = d
      }
    }
    // Il va vers sa cible, sinon il reste près du héros.
    const goal = target ?? (d2(hero.x, hero.y, ally.x, ally.y) > 2 * UNIT * 2 * UNIT ? hero : null)
    if (goal) {
      const dx = goal.x - ally.x
      const dy = goal.y - ally.y
      const len = Math.max(1, isqrt(dx * dx + dy * dy))
      if (!target || len > 900) {
        moveBody(room, state, ally, ALLY_HALF, 'x', Math.trunc((dx * ALLY_SPEED) / len))
        moveBody(room, state, ally, ALLY_HALF, 'y', Math.trunc((dy * ALLY_SPEED) / len))
      }
    }
    if (target && ally.cooldown === 0 && targetD <= 1100 * 1100) {
      damageGuardian(state, target, ally.power, ally.percent)
      ally.cooldown = Math.max(6, Math.trunc((24 * 100) / (100 + ally.speed)))
    }
    if (ally.ticks <= 0 && ally.blast > 0) damageGuardiansAround(room, state, ally.x, ally.y, 2 * UNIT, ally.blast, false)
  }
  state.allies = state.allies.filter((a) => a.ticks > 0)
}

// --- Un tick des effets de durée ---------------------------------------------------------------------------------------------

export function updateHeroBuffs(room: Room, state: RaidState): void {
  const hero = state.hero
  const b = hero.buffs
  if (b.lustTicks > 0 && --b.lustTicks === 0) b.lustHeal = 0
  if (b.furyTicks > 0 && --b.furyTicks === 0) {
    b.furySpeed = 0
    b.furyDamage = 0
    b.furyHits = 0
  }
  if (b.regenTicks > 0) {
    const part = Math.ceil(b.regenLeft / b.regenTicks)
    if (part > 0) heal(state, part)
    b.regenLeft = Math.max(0, b.regenLeft - part)
    if (--b.regenTicks === 0) b.regenLeft = 0
  }
  if (b.blowTicks > 0 && --b.blowTicks === 0) releaseBlow(room, state)
  // La garde se termine : une onde frappe ceux qui sont tout près.
  if (b.guardWave > 0 && --b.guardWave === 0) damageGuardiansAround(room, state, hero.x, hero.y, 2 * UNIT, 1, false)
  // Second souffle automatique : sous 25 % de vie, une fois par raid.
  if (b.autoUsed === 0 && hero.hp > 0 && hero.hp * 4 < state.def.maxHp) {
    for (let i = 0; i < state.def.skills.length; i++) {
      const skill = state.def.skills[i] as SkillDef
      if (skill.effect.type !== 'heal' || skillExtra(skill, 'autoHeal') === 0 || (hero.skillCooldowns[i] as number) > 0) continue
      b.autoUsed = 1
      castHeal(state, skill, skill.effect)
      hero.skillCooldowns[i] = skill.cooldown
      break
    }
  }
  if (state.allies.length > 0) updateAllies(room, state)
}

