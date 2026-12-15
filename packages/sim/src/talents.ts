import { HEROES } from './content.ts'
import type { HeroDef, HeroId, SkillDef, SkillEffect } from './content.ts'
import { HERO_SKILLS, SLOTS, SLOT_COUNT, skillOptions } from './skills.ts'
import type { SlotIndex } from './skills.ts'

// L'arbre de talents : le seul moyen de faire progresser un héros. On y dépense des points (2 par niveau de héros) pour des bonus, des
// améliorations de compétences et pour débloquer les autres compétences de chaque emplacement. Tout est en entiers : le « build » d'un raid
// (les choix d'emplacement et les talents achetés) donne un héros effectif (`applyBuild`) que le client et le serveur calculent pareil.
export const MAX_HERO_LEVEL = 50
export const POINTS_PER_LEVEL = 2
// Un bonus (caractéristique ou amélioration de compétence) coûte 2 points, une compétence débloquée 4.
export const BONUS_COST = 2
export const SKILL_COST = 4

export const pointsOfLevel = (level: number): number => POINTS_PER_LEVEL * Math.min(Math.max(Math.trunc(level), 0), MAX_HERO_LEVEL)

export interface HeroBuild {
  // Compétence choisie à chaque emplacement : son rang dans `skillOptions` (0 = celle de base).
  slots: readonly [number, number, number]
  // Identifiants des nœuds achetés.
  talents: readonly string[]
}

export const DEFAULT_BUILD: HeroBuild = { slots: [0, 0, 0], talents: [] }

export type StatBonus = 'maxHp' | 'speed' | 'damage'
export type SkillUpgrade = 'cooldown' | 'damage' | 'reach' | 'duration'

export type TalentEffect =
  | { type: 'stat'; stat: StatBonus; percent: number }
  // Débloque la compétence `option` de l'emplacement `slot`.
  | { type: 'skill'; slot: SlotIndex; option: number }
  | { type: 'upgrade'; slot: SlotIndex; stat: SkillUpgrade; percent: number }

export interface TalentNode {
  id: string
  cost: number
  // Nœuds à posséder avant celui-ci.
  requires: readonly string[]
  effect: TalentEffect
}

const stat = (id: string, statName: StatBonus, percent: number, requires: string[] = []): TalentNode => ({
  id, cost: BONUS_COST, requires, effect: { type: 'stat', stat: statName, percent },
})
const upgrade = (id: string, slot: SlotIndex, upgradeStat: SkillUpgrade, percent: number, requires: string[] = []): TalentNode => ({
  id, cost: BONUS_COST, requires, effect: { type: 'upgrade', slot, stat: upgradeStat, percent },
})

// Arbre provisoire : de quoi faire marcher et tester la mécanique ; le vrai arbre (avec sa disposition) vient avec l'écran, à l'étape 3.
// `cd` : recharge d'un emplacement ; `pow` : sa puissance (dégâts, portée ou durée selon la compétence de base).
export const TALENTS: Record<HeroId, readonly TalentNode[]> = {
  sword: [
    stat('hp1', 'maxHp', 10), stat('hp2', 'maxHp', 10, ['hp1']), stat('dmg1', 'damage', 10), stat('dmg2', 'damage', 10, ['dmg1']), stat('spd1', 'speed', 5),
    upgrade('cd1', 0, 'cooldown', -10), upgrade('cd2', 1, 'cooldown', -10), upgrade('cd3', 2, 'cooldown', -10),
    upgrade('pow1', 0, 'damage', 25, ['cd1']), upgrade('pow2', 1, 'duration', 25, ['cd2']), upgrade('pow3', 2, 'reach', 25, ['cd3']),
  ],
  archer: [
    stat('hp1', 'maxHp', 10), stat('hp2', 'maxHp', 10, ['hp1']), stat('dmg1', 'damage', 10), stat('dmg2', 'damage', 10, ['dmg1']), stat('spd1', 'speed', 5),
    upgrade('cd1', 0, 'cooldown', -10), upgrade('cd2', 1, 'cooldown', -10), upgrade('cd3', 2, 'cooldown', -10),
    upgrade('pow1', 0, 'reach', 25, ['cd1']), upgrade('pow2', 1, 'damage', 25, ['cd2']), upgrade('pow3', 2, 'duration', 25, ['cd3']),
  ],
  mage: [
    stat('hp1', 'maxHp', 10), stat('hp2', 'maxHp', 10, ['hp1']), stat('dmg1', 'damage', 10), stat('dmg2', 'damage', 10, ['dmg1']), stat('spd1', 'speed', 5),
    upgrade('cd1', 0, 'cooldown', -10), upgrade('cd2', 1, 'cooldown', -10), upgrade('cd3', 2, 'cooldown', -10),
    upgrade('pow1', 0, 'damage', 25, ['cd1']), upgrade('pow2', 1, 'reach', 25, ['cd2']), upgrade('pow3', 2, 'duration', 25, ['cd3']),
  ],
}

export const talentNode = (hero: HeroId, id: string): TalentNode | undefined => TALENTS[hero].find((node) => node.id === id)

// Cette amélioration a-t-elle un sens pour cette compétence ?
export function upgradeApplies(effect: SkillEffect, upgradeStat: SkillUpgrade): boolean {
  if (upgradeStat === 'cooldown') return true
  if (upgradeStat === 'damage') return effect.type === 'sweep' || effect.type === 'volley' || effect.type === 'fireball'
  if (upgradeStat === 'reach') {
    return effect.type === 'sweep' || effect.type === 'volley' || effect.type === 'fireball' || effect.type === 'dash' || effect.type === 'blink' || effect.type === 'disarm'
  }
  return effect.type === 'guard' || effect.type === 'dash' || effect.type === 'disarm' || effect.type === 'barrier'
}

// +percent sur un entier, sans jamais descendre sous 1 pour une durée ou une portée.
const scale = (value: number, percent: number): number => Math.max(1, Math.floor((value * (100 + percent)) / 100))

function upgradeSkill(skill: SkillDef, upgradeStat: SkillUpgrade, percent: number): SkillDef {
  const effect: SkillEffect = { ...skill.effect }
  const numbers = effect as unknown as Record<string, number>
  let damagePercent = skill.damagePercent ?? 0
  if (upgradeStat === 'damage') damagePercent += percent
  else if (upgradeStat === 'reach') {
    for (const key of ['radius', 'range', 'distance']) if (key in effect) numbers[key] = scale(numbers[key] as number, percent)
    // Un bond va plus loin en durant plus longtemps, sans courir plus vite : la vitesse par tick reste celle de la compétence.
    if (effect.type === 'dash') effect.ticks = scale(effect.ticks, percent)
  } else if (upgradeStat === 'duration') {
    if ('ticks' in effect && effect.type !== 'dash') effect.ticks = scale(effect.ticks, percent)
    if (effect.type === 'dash' && effect.invuln > 0) effect.invuln = scale(effect.invuln, percent)
  }
  return {
    ...skill,
    cooldown: upgradeStat === 'cooldown' ? scale(skill.cooldown, percent) : skill.cooldown,
    effect,
    ...(damagePercent !== 0 ? { damagePercent } : {}),
  }
}

// --- Builds -----------------------------------------------------------------------------------------------------------------

export function isDefaultBuild(build: HeroBuild): boolean {
  return build.slots.every((option) => option === 0) && build.talents.length === 0
}

// Forme canonique : les talents rangés par identifiant, pour comparer et enregistrer.
export function canonicalBuild(build: HeroBuild): HeroBuild {
  return { slots: [build.slots[0], build.slots[1], build.slots[2]], talents: [...build.talents].sort() }
}

export function buildsEqual(a: HeroBuild, b: HeroBuild): boolean {
  const x = canonicalBuild(a)
  const y = canonicalBuild(b)
  return x.slots.every((option, i) => option === y.slots[i]) && x.talents.length === y.talents.length && x.talents.every((id, i) => id === y.talents[i])
}

export type BuildCheck = { ok: true; spent: number } | { ok: false; error: string }

// Forme et existence seulement, sans regarder les points : de quoi rejouer sans planter (le serveur reçoit des builds venus d'un client).
export function checkBuildShape(hero: HeroId, value: unknown): BuildCheck {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { ok: false, error: 'build invalide' }
  const { slots, talents } = value as Record<string, unknown>
  if (!Array.isArray(slots) || slots.length !== SLOT_COUNT) return { ok: false, error: 'emplacements invalides' }
  for (const slot of SLOTS) {
    const option = slots[slot]
    if (typeof option !== 'number' || !Number.isInteger(option) || option < 0 || option >= HERO_SKILLS[hero][slot].length) {
      return { ok: false, error: `compétence ${String(option)} inconnue à l'emplacement ${slot + 1}` }
    }
  }
  if (!Array.isArray(talents) || talents.length > TALENTS[hero].length) return { ok: false, error: 'talents invalides' }
  const seen = new Set<string>()
  let spent = 0
  for (const id of talents as unknown[]) {
    const node = typeof id === 'string' ? talentNode(hero, id) : undefined
    if (!node) return { ok: false, error: `talent ${String(id)} inconnu` }
    if (seen.has(node.id)) return { ok: false, error: `talent ${node.id} en double` }
    seen.add(node.id)
    spent += node.cost
  }
  return { ok: true, spent }
}

// Le build est-il permis à ce niveau de héros ? Points, prérequis, et compétences choisies bien débloquées.
export function validateBuild(hero: HeroId, value: unknown, level: number): BuildCheck {
  const shape = checkBuildShape(hero, value)
  if (!shape.ok) return shape
  const build = value as HeroBuild
  const owned = new Set(build.talents)
  for (const id of build.talents) {
    const missing = (talentNode(hero, id) as TalentNode).requires.find((required) => !owned.has(required))
    if (missing) return { ok: false, error: `talent ${id} : il faut d'abord ${missing}` }
  }
  for (const slot of SLOTS) {
    const option = build.slots[slot]
    if (option === 0) continue
    const unlocked = build.talents.some((id) => {
      const effect = (talentNode(hero, id) as TalentNode).effect
      return effect.type === 'skill' && effect.slot === slot && effect.option === option
    })
    if (!unlocked) return { ok: false, error: `compétence ${option} de l'emplacement ${slot + 1} pas débloquée` }
  }
  if (shape.spent > pointsOfLevel(level)) return { ok: false, error: `${shape.spent} points dépensés pour ${pointsOfLevel(level)} disponibles` }
  return shape
}

// Le héros tel qu'il joue ce raid : ses compétences choisies, améliorées, et ses bonus. Le build doit être connu (`checkBuildShape`).
export function applyBuild(base: HeroDef, build: HeroBuild): HeroDef {
  const check = checkBuildShape(base.id, build)
  if (!check.ok) throw new RangeError(check.error)
  const nodes = build.talents.map((id) => talentNode(base.id, id) as TalentNode)

  const skills = SLOTS.map((slot) => {
    let skill = skillOptions(base.id, slot)[build.slots[slot]] as SkillDef
    for (const node of nodes) {
      const effect = node.effect
      if (effect.type === 'upgrade' && effect.slot === slot) skill = upgradeSkill(skill, effect.stat, effect.percent)
    }
    return skill
  }) as unknown as HeroDef['skills']

  let maxHp = base.maxHp
  let speed = base.speed
  let damagePercent = base.damagePercent
  for (const node of nodes) {
    const effect = node.effect
    if (effect.type !== 'stat') continue
    if (effect.stat === 'maxHp') maxHp = scale(maxHp, effect.percent)
    else if (effect.stat === 'speed') speed = scale(speed, effect.percent)
    else damagePercent += effect.percent
  }
  return { ...base, maxHp, speed, damagePercent, skills }
}

// Le héros de base sans talent : ce que jouaient tous les raids avant les builds.
export const baseHero = (hero: HeroId): HeroDef => HEROES[hero]
