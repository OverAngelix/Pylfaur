import { HEROES } from './content.ts'
import type { HeroDef, HeroId, SkillDef, SkillEffect } from './content.ts'
import { HERO_SKILLS, SLOTS, SLOT_COUNT, skillOptions } from './skills.ts'
import type { SlotIndex } from './skills.ts'

// L'arbre de talents : le seul moyen de faire progresser un héros. On y dépense des points (2 par niveau de héros) pour des bonus, des
// améliorations de compétences et pour débloquer les autres compétences de chaque emplacement. C'est un graphe façon sphérier : on part du
// moyeu et des trois compétences de base, et on achète un nœud quand il touche un nœud déjà acquis. Les chemins tracés sont le build.
// Tout est en entiers : le « build » d'un raid (les choix d'emplacement et les talents achetés) donne un héros effectif (`applyBuild`)
// que le client et le serveur calculent pareil.
export const MAX_HERO_LEVEL = 50
export const POINTS_PER_LEVEL = 2
// Un bonus (caractéristique ou amélioration de compétence) coûte 2 points, une pièce maîtresse (bonus très fort, au bout d'une branche) 3, une
// compétence débloquée 4.
export const BONUS_COST = 2
export const STRONG_COST = 3
export const SKILL_COST = 4
// Remettre l'arbre à zéro coûte 100 or par compétence débloquée en plus des 3 de base, 100 au minimum.
export const RESPEC_GOLD_PER_SKILL = 100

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
  // Débloque la compétence `option` de l'emplacement `slot` : « scellé » tant que cette compétence n'existe pas.
  | { type: 'skill'; slot: SlotIndex; option: number }
  | { type: 'upgrade'; slot: SlotIndex; stat: SkillUpgrade; percent: number }

// Les six branches : un bras par emplacement de compétence (s1, s2, s3) et trois anneaux de bonus entre les bras.
export type TalentBranch = 's1' | 's2' | 's3' | 'hp' | 'dmg' | 'spd'

export interface TalentNode {
  id: string
  cost: number
  branch: TalentBranch
  // Rang dans sa branche (1 = le plus près du moyeu) ; sert à la disposition de l'écran.
  tier: number
  effect: TalentEffect
}

// Nœuds toujours acquis, qui ne s'achètent pas : le moyeu et la compétence de base de chaque emplacement.
export const TALENT_HUB = 'hub'
export const TALENT_ROOTS: readonly string[] = [TALENT_HUB, 's1', 's2', 's3']

const TIERS = 4
const RING_TIERS = { hp: 8, dmg: 8, spd: 4 } as const
// Valeurs de chaque palier, à régler à l'équilibrage. Le dernier palier de chaque branche est une pièce maîtresse : plus forte, à 3 points.
const COOLDOWN_STEP = -5
const POWER_STEP = 12
const RING_STEP = { hp: 6, dmg: 6, spd: 4 } as const
const COOLDOWN_STRONG = -15
const POWER_STRONG = 30
const RING_STRONG = { hp: 15, dmg: 15, spd: 10 } as const
// Où s'ouvrent les deux autres compétences de chaque emplacement : après quel palier du bras. Une au début, une au milieu, une au bout, selon
// l'emplacement : on ne les trouve pas toujours au même endroit.
const UNLOCK_AT: readonly (readonly [number, number])[] = [[2, 4], [1, 3], [3, 4]]

// Ce que chaque bras améliore en plus de la recharge : dégâts, portée ou durée selon la compétence de base de l'emplacement.
const POWER: Record<HeroId, readonly [SkillUpgrade, SkillUpgrade, SkillUpgrade]> = {
  sword: ['damage', 'duration', 'reach'],
  archer: ['reach', 'damage', 'duration'],
  mage: ['damage', 'reach', 'duration'],
}

type Edge = readonly [string, string]

interface Tree {
  nodes: readonly TalentNode[]
  edges: readonly Edge[]
}

function buildTree(hero: HeroId): Tree {
  const nodes: TalentNode[] = []
  const edges: Edge[] = []
  const node = (id: string, cost: number, branch: TalentBranch, tier: number, effect: TalentEffect): void => {
    nodes.push({ id, cost, branch, tier, effect })
  }

  for (const slot of SLOTS) {
    const key = `s${slot + 1}` as 's1' | 's2' | 's3'
    edges.push([TALENT_HUB, key])
    for (let tier = 1; tier <= TIERS; tier++) {
      const strong = tier === TIERS
      node(`${key}cd${tier}`, strong ? STRONG_COST : BONUS_COST, key, tier, { type: 'upgrade', slot, stat: 'cooldown', percent: strong ? COOLDOWN_STRONG : COOLDOWN_STEP })
      node(`${key}pow${tier}`, strong ? STRONG_COST : BONUS_COST, key, tier, { type: 'upgrade', slot, stat: POWER[hero][slot], percent: strong ? POWER_STRONG : POWER_STEP })
      edges.push([tier === 1 ? key : `${key}cd${tier - 1}`, `${key}cd${tier}`], [tier === 1 ? key : `${key}pow${tier - 1}`, `${key}pow${tier}`])
      // Un barreau entre les deux voies : on peut passer de l'une à l'autre à chaque palier.
      edges.push([`${key}cd${tier}`, `${key}pow${tier}`])
    }
    // Les deux autres compétences de l'emplacement, accrochées entre les deux voies du bras au palier voulu.
    const [first, second] = UNLOCK_AT[slot] as readonly [number, number]
    node(`${key}u1`, SKILL_COST, key, first, { type: 'skill', slot, option: 1 })
    node(`${key}u2`, SKILL_COST, key, second, { type: 'skill', slot, option: 2 })
    edges.push([`${key}cd${first}`, `${key}u1`], [`${key}pow${first}`, `${key}u1`], [`${key}cd${second}`, `${key}u2`], [`${key}pow${second}`, `${key}u2`])
  }

  const ring = (branch: 'hp' | 'dmg' | 'spd', stat: StatBonus): void => {
    for (let tier = 1; tier <= RING_TIERS[branch]; tier++) {
      const strong = tier === RING_TIERS[branch]
      node(`${branch}${tier}`, strong ? STRONG_COST : BONUS_COST, branch, tier, { type: 'stat', stat, percent: strong ? RING_STRONG[branch] : RING_STEP[branch] })
      edges.push([tier === 1 ? TALENT_HUB : `${branch}${tier - 1}`, `${branch}${tier}`])
    }
  }
  ring('hp', 'maxHp')
  ring('dmg', 'damage')
  ring('spd', 'speed')
  // Chaque anneau touche les deux bras voisins, par la voie qui lui fait face (la puissance du bras qui le précède, la recharge de celui qui le
  // suit, dans le sens des aiguilles d'une montre) : on entre dans un bras par l'anneau, et inversement.
  edges.push(
    ['hp2', 's1pow1'], ['hp3', 's2cd1'], ['hp5', 's1pow3'], ['hp6', 's2cd3'],
    ['dmg2', 's2pow1'], ['dmg3', 's3cd1'], ['dmg5', 's2pow3'], ['dmg6', 's3cd3'],
    ['spd2', 's3pow1'], ['spd3', 's1cd1'],
  )
  return { nodes, edges }
}

const TREES: Record<HeroId, Tree> = { sword: buildTree('sword'), archer: buildTree('archer'), mage: buildTree('mage') }

// Les nœuds à acheter de chaque héros (le moyeu et les compétences de base n'y sont pas).
export const TALENTS: Record<HeroId, readonly TalentNode[]> = { sword: TREES.sword.nodes, archer: TREES.archer.nodes, mage: TREES.mage.nodes }

// Les liens de l'arbre, deux par deux, moyeu et compétences de base compris : pour dessiner les chemins.
export const TALENT_EDGES: Record<HeroId, readonly Edge[]> = { sword: TREES.sword.edges, archer: TREES.archer.edges, mage: TREES.mage.edges }

function neighborMap(edges: readonly Edge[]): Map<string, readonly string[]> {
  const map = new Map<string, string[]>()
  const push = (a: string, b: string): void => {
    const list = map.get(a)
    if (list) list.push(b)
    else map.set(a, [b])
  }
  for (const [a, b] of edges) {
    push(a, b)
    push(b, a)
  }
  return map
}

const NEIGHBORS: Record<HeroId, Map<string, readonly string[]>> = {
  sword: neighborMap(TREES.sword.edges),
  archer: neighborMap(TREES.archer.edges),
  mage: neighborMap(TREES.mage.edges),
}

export const talentNeighbors = (hero: HeroId, id: string): readonly string[] => NEIGHBORS[hero].get(id) ?? []

export const talentNode = (hero: HeroId, id: string): TalentNode | undefined => TALENTS[hero].find((node) => node.id === id)

// Une compétence qui n'existe pas encore : son nœud est dessiné mais ne s'achète pas.
export function isSealed(hero: HeroId, node: TalentNode): boolean {
  return node.effect.type === 'skill' && skillOptions(hero, node.effect.slot)[node.effect.option] === undefined
}

// Cette amélioration a-t-elle un sens pour cette compétence ?
export function upgradeApplies(effect: SkillEffect, upgradeStat: SkillUpgrade): boolean {
  if (upgradeStat === 'cooldown') return true
  if (upgradeStat === 'damage') return effect.type === 'sweep' || effect.type === 'volley' || effect.type === 'fireball'
  if (upgradeStat === 'reach') {
    return effect.type === 'sweep' || effect.type === 'volley' || effect.type === 'fireball' || effect.type === 'dash' || effect.type === 'blink' || effect.type === 'disarm'
  }
  return effect.type === 'guard' || effect.type === 'dash' || effect.type === 'disarm' || effect.type === 'barrier'
}

// Caractéristiques du héros : +percent sur un entier, arrondi vers le bas.
const scale = (value: number, percent: number): number => Math.max(1, Math.floor((value * (100 + percent)) / 100))

// Compétences : une hausse arrondie vers le haut (sans cela +12 % sur un bond de 4 ou 6 ticks ne changerait jamais rien), une baisse
// arrondie vers le bas (une recharge qui diminue), sans jamais descendre sous 1.
const scaleSkill = (value: number, percent: number): number =>
  Math.max(1, percent >= 0 ? Math.ceil((value * (100 + percent)) / 100) : Math.floor((value * (100 + percent)) / 100))

function upgradeSkill(skill: SkillDef, upgradeStat: SkillUpgrade, percent: number): SkillDef {
  const effect: SkillEffect = { ...skill.effect }
  const numbers = effect as unknown as Record<string, number>
  let damagePercent = skill.damagePercent ?? 0
  if (upgradeStat === 'damage') damagePercent += percent
  else if (upgradeStat === 'reach') {
    for (const key of ['radius', 'range', 'distance']) if (key in effect) numbers[key] = scaleSkill(numbers[key] as number, percent)
    // Un bond va plus loin en durant plus longtemps, sans courir plus vite : la vitesse par tick reste celle de la compétence.
    if (effect.type === 'dash') effect.ticks = scaleSkill(effect.ticks, percent)
  } else if (upgradeStat === 'duration') {
    if ('ticks' in effect && effect.type !== 'dash') effect.ticks = scaleSkill(effect.ticks, percent)
    if (effect.type === 'dash' && effect.invuln > 0) effect.invuln = scaleSkill(effect.invuln, percent)
  }
  return {
    ...skill,
    cooldown: upgradeStat === 'cooldown' ? scaleSkill(skill.cooldown, percent) : skill.cooldown,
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

// Les nœuds acquis relient-ils tous le moyeu ? On part des racines et on ne traverse que des nœuds acquis.
function disconnected(hero: HeroId, owned: ReadonlySet<string>): string | undefined {
  const reached = new Set<string>(TALENT_ROOTS)
  const queue = [...TALENT_ROOTS]
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const next of talentNeighbors(hero, id)) {
      if (owned.has(next) && !reached.has(next)) {
        reached.add(next)
        queue.push(next)
      }
    }
  }
  return [...owned].find((id) => !reached.has(id))
}

// Le build est-il permis à ce niveau de héros ? Points, chemins reliés au moyeu, compétences nouvelles qui existent, choix bien débloqués.
export function validateBuild(hero: HeroId, value: unknown, level: number): BuildCheck {
  const shape = checkBuildShape(hero, value)
  if (!shape.ok) return shape
  const build = value as HeroBuild
  const owned = new Set(build.talents)
  const sealed = build.talents.find((id) => isSealed(hero, talentNode(hero, id) as TalentNode))
  if (sealed) return { ok: false, error: `talent ${sealed} : compétence à venir` }
  const loose = disconnected(hero, owned)
  if (loose) return { ok: false, error: `talent ${loose} : pas relié au reste de l'arbre` }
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

export const spentPoints = (hero: HeroId, build: HeroBuild): number =>
  build.talents.reduce((sum, id) => sum + (talentNode(hero, id)?.cost ?? 0), 0)

// État d'un nœud pour ce build : acquis, scellé, achetable, trop cher pour l'instant, ou pas encore atteignable.
export type TalentStatus = 'owned' | 'sealed' | 'available' | 'poor' | 'locked'

export function talentStatus(hero: HeroId, build: HeroBuild, level: number, id: string): TalentStatus | undefined {
  const node = talentNode(hero, id)
  if (!node) return undefined
  if (build.talents.includes(id)) return 'owned'
  if (isSealed(hero, node)) return 'sealed'
  const owned = new Set([...TALENT_ROOTS, ...build.talents])
  if (!talentNeighbors(hero, id).some((next) => owned.has(next))) return 'locked'
  return spentPoints(hero, build) + node.cost <= pointsOfLevel(level) ? 'available' : 'poor'
}

export type BuyRefusal = 'unknown' | 'owned' | 'sealed' | 'not-linked' | 'not-enough-points'

export type BuyResult = { ok: true; build: HeroBuild } | { ok: false; reason: BuyRefusal }

// Achète un nœud : permis s'il touche un nœud acquis (ou le moyeu, ou une compétence de base) et qu'il reste assez de points.
export function buyTalent(hero: HeroId, build: HeroBuild, level: number, id: string): BuyResult {
  const status = talentStatus(hero, build, level, id)
  if (status === undefined) return { ok: false, reason: 'unknown' }
  if (status === 'owned') return { ok: false, reason: 'owned' }
  if (status === 'sealed') return { ok: false, reason: 'sealed' }
  if (status === 'locked') return { ok: false, reason: 'not-linked' }
  if (status === 'poor') return { ok: false, reason: 'not-enough-points' }
  return { ok: true, build: canonicalBuild({ slots: build.slots, talents: [...build.talents, id] }) }
}

// Compétences débloquées en plus des trois de base.
export const unlockedSkills = (hero: HeroId, build: HeroBuild): number =>
  build.talents.filter((id) => talentNode(hero, id)?.effect.type === 'skill').length

// Prix en or pour remettre l'arbre à zéro ; 0 quand il n'y a rien à rendre.
export function respecCost(hero: HeroId, build: HeroBuild): number {
  if (isDefaultBuild(build)) return 0
  return RESPEC_GOLD_PER_SKILL * Math.max(1, unlockedSkills(hero, build))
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
