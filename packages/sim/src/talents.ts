import { HEROES } from './content.ts'
import type { HeroDef, HeroId, SkillDef, SkillEffect } from './content.ts'
import { HERO_SKILLS, SLOTS, SLOT_COUNT, skillOptions } from './skills.ts'
import type { SlotIndex } from './skills.ts'
import { IMPLEMENTED_EXTRAS } from './extras.ts'
import { ARCHER_TREE } from './trees/archer.ts'
import { MAGE_TREE } from './trees/mage.ts'
import { SWORD_TREE } from './trees/sword.ts'

// L'arbre de talents : le seul moyen de faire progresser un héros. On y dépense des points (4 par niveau de héros) pour des bonus, des
// améliorations de compétences et pour débloquer les autres compétences de chaque emplacement. C'est un graphe façon sphérier : on part du
// moyeu et des trois compétences de base, et on achète un nœud quand il touche un nœud déjà acquis. Les chemins tracés sont le build.
// Tout est en entiers : le « build » d'un raid (les choix d'emplacement et les talents achetés) donne un héros effectif (`applyBuild`)
// que le client et le serveur calculent pareil. Les nœuds eux-mêmes sont des données (`trees/`).
export const MAX_HERO_LEVEL = 50
export const POINTS_PER_LEVEL = 4
// Un petit bonus coûte 2 points, un notable 3, une clé de voûte (un grand avantage payé par un inconvénient) 4, une compétence débloquée 4.
export const BONUS_COST = 2
export const STRONG_COST = 3
export const KEY_COST = 4
export const SKILL_COST = 4
// Remettre l'arbre à zéro coûte 100 or par compétence débloquée en plus des 3 de base, 100 au minimum.
export const RESPEC_GOLD_PER_SKILL = 100
// Rembourser un seul nœud (un choix raté, une clé de voûte qui ne plaît pas) coûte 10 or par point rendu : bien moins que tout remettre à zéro,
// mais pas gratuit, sinon on referait son arbre nœud par nœud sans payer.
export const REFUND_GOLD_PER_POINT = 10

export const pointsOfLevel = (level: number): number => POINTS_PER_LEVEL * Math.min(Math.max(Math.trunc(level), 0), MAX_HERO_LEVEL)

export interface HeroBuild {
  // Compétence choisie à chaque emplacement : son rang dans `skillOptions` (0 = celle de base).
  slots: readonly [number, number, number]
  // Identifiants des nœuds achetés.
  talents: readonly string[]
}

export const DEFAULT_BUILD: HeroBuild = { slots: [0, 0, 0], talents: [] }

export type TalentKind = 'small' | 'notable' | 'key' | 'skill'
// Ce que le nœud touche, pour l'icône : recharge, dégâts, portée, durée, vie, vitesse, soin, effet particulier.
export type TalentTag = 'cd' | 'dmg' | 'rad' | 'dur' | 'hp' | 'spd' | 'heal' | 'fx'

// Caractéristiques du héros (en pourcentage) : vie maximale, vitesse, dégâts sur les gardiens, recharge de toutes ses compétences, dégâts reçus,
// portée (de son attaque et de ses compétences à distance).
export type HeroStat = 'maxHp' | 'speed' | 'damage' | 'cooldown' | 'damageTaken' | 'range' | 'attackSplash' | 'solo' | 'heal' | 'survive' | 'zone' | 'span' | 'status'
// Ce qu'un nœud change dans la compétence équipée. Les distances et rayons sont en unités (1 000 = 1 case), les durées en ticks.
export type SkillParam = 'cooldown' | 'damage' | 'radius' | 'range' | 'distance' | 'duration' | 'invuln' | 'root' | 'absorb' | 'count' | 'heal' | 'extra'

export type TalentMod =
  | { type: 'hero'; stat: HeroStat; percent: number }
  // Un pourcentage ou un ajout, pas les deux.
  // `extra` : un bonus propre à la compétence, nommé par `key` (voir `extras.ts`), toujours en `add`.
  | { type: 'skill'; param: SkillParam; percent?: number; add?: number; key?: string }

export interface TalentNode {
  id: string
  // Le nœud d'où l'on arrive dans l'arbre (un autre nœud ou une racine) ; sert aussi à la disposition de l'écran.
  parent: string
  name: string
  kind: TalentKind
  tag: TalentTag
  // La compétence que le nœud améliore (elle doit être équipée pour que le bonus compte), ou `gen` pour un bonus général.
  skill: string
  // Bras de l'arbre : l'emplacement de compétence dont il part.
  arm: SlotIndex
  text: string
  cost: number
  // Débloque la compétence `option` de l'emplacement `slot` : « scellé » tant que cette compétence n'existe pas.
  unlock?: { slot: SlotIndex; option: number }
  // Vide : l'effet n'est pas encore dans la simulation, le nœud est scellé.
  mods: readonly TalentMod[]
}

export interface NodeData extends Omit<TalentNode, 'cost' | 'mods'> {
  mods?: readonly TalentMod[]
}

type Edge = readonly [string, string]

export interface TreeData {
  nodes: readonly NodeData[]
  links: readonly Edge[]
}

// Nœuds toujours acquis, qui ne s'achètent pas : le moyeu et la compétence de base de chaque emplacement.
export const TALENT_HUB = 'hub'
export const TALENT_ROOTS: readonly string[] = [TALENT_HUB, 's1', 's2', 's3']

const COST: Record<TalentKind, number> = { small: BONUS_COST, notable: STRONG_COST, key: KEY_COST, skill: SKILL_COST }

interface Tree {
  nodes: readonly TalentNode[]
  edges: readonly Edge[]
}

function buildTree(data: TreeData): Tree {
  const nodes = data.nodes.map((node): TalentNode => ({ ...node, cost: COST[node.kind], mods: node.mods ?? [] }))
  const edges: Edge[] = [[TALENT_HUB, 's1'], [TALENT_HUB, 's2'], [TALENT_HUB, 's3']]
  for (const node of nodes) edges.push([node.parent, node.id])
  edges.push(...data.links)
  return { nodes, edges }
}

const TREES: Record<HeroId, Tree> = { sword: buildTree(SWORD_TREE), archer: buildTree(ARCHER_TREE), mage: buildTree(MAGE_TREE) }

// Les nœuds à acheter de chaque héros (le moyeu et les compétences de base n'y sont pas), enfants après parents, dans l'ordre de la disposition.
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

const BY_ID: Record<HeroId, Map<string, TalentNode>> = {
  sword: new Map(TREES.sword.nodes.map((n) => [n.id, n])),
  archer: new Map(TREES.archer.nodes.map((n) => [n.id, n])),
  mage: new Map(TREES.mage.nodes.map((n) => [n.id, n])),
}

export const talentNeighbors = (hero: HeroId, id: string): readonly string[] => NEIGHBORS[hero].get(id) ?? []

export const talentNode = (hero: HeroId, id: string): TalentNode | undefined => BY_ID[hero].get(id)

// La compétence (de n'importe quel emplacement) qui a cet identifiant, si elle existe dans le jeu.
function skillById(hero: HeroId, id: string): SkillDef | undefined {
  for (const slot of SLOTS) {
    const found = skillOptions(hero, slot).find((skill) => skill.id === id)
    if (found) return found
  }
  return undefined
}

// Ce changement a-t-il un sens pour cette compétence ?
export function skillModApplies(effect: SkillEffect, mod: { param: SkillParam; key?: string }): boolean {
  switch (mod.param) {
    case 'cooldown': return true
    case 'damage':
      return ['sweep', 'volley', 'fireball', 'backshot', 'thunder', 'huntertrap', 'poison', 'quake', 'deathblow', 'nova', 'chain'].includes(effect.type)
    case 'radius': return effect.type === 'sweep' || effect.type === 'fireball' || effect.type === 'disarm' || effect.type === 'thunder' || effect.type === 'quake' ||
      ['nova', 'chain', 'rift', 'sanctuary', 'timebreak'].includes(effect.type)
    case 'range': return effect.type === 'volley' || effect.type === 'fireball' || effect.type === 'backshot' || effect.type === 'poison' || effect.type === 'deathblow' || effect.type === 'chain'
    case 'distance': return effect.type === 'blink' || effect.type === 'dash' || effect.type === 'backshot'
    case 'duration': return ['guard', 'disarm', 'barrier', 'camouflage', 'huntertrap', 'poison', 'quake', 'bloodlust', 'fury', 'summon', 'nova', 'rift', 'sanctuary', 'timebreak', 'dominate'].includes(effect.type)
    case 'invuln': return effect.type === 'dash' && effect.invuln > 0
    case 'root': return effect.type === 'volley' || effect.type === 'bind' || effect.type === 'deathblow'
    case 'absorb': return effect.type === 'barrier'
    case 'count': return effect.type === 'bind' || effect.type === 'huntertrap' || effect.type === 'poison' || effect.type === 'summon' || effect.type === 'chain' || effect.type === 'dominate'
    case 'heal': return effect.type === 'heal' || effect.type === 'bloodlust'
    case 'extra': return mod.key !== undefined && IMPLEMENTED_EXTRAS.has(mod.key)
  }
}

// Un nœud scellé est dessiné mais ne s'achète pas : sa compétence n'existe pas encore, ou son effet n'est pas encore géré.
export function isSealed(hero: HeroId, node: TalentNode): boolean {
  if (node.unlock) return skillOptions(hero, node.unlock.slot)[node.unlock.option] === undefined
  if (node.mods.length === 0) return true
  return node.mods.some((mod) => {
    if (mod.type === 'hero') return false
    const skill = skillById(hero, node.skill)
    return !skill || !skillModApplies(skill.effect, mod)
  })
}

// Caractéristiques du héros : +percent sur un entier, arrondi vers le bas.
const scale = (value: number, percent: number): number => Math.max(1, Math.floor((value * (100 + percent)) / 100))

// Compétences : une hausse arrondie vers le haut (sans cela +12 % sur un bond de 4 ou 6 ticks ne changerait jamais rien), une baisse
// arrondie vers le bas (une recharge qui diminue), sans jamais descendre sous 1.
const scaleSkill = (value: number, percent: number): number =>
  Math.max(1, percent >= 0 ? Math.ceil((value * (100 + percent)) / 100) : Math.floor((value * (100 + percent)) / 100))

const change = (value: number, mod: { percent?: number; add?: number }): number =>
  mod.percent !== undefined ? scaleSkill(value, mod.percent) : Math.max(1, value + (mod.add ?? 0))

function applySkillMod(skill: SkillDef, mod: { param: SkillParam; percent?: number; add?: number; key?: string }): SkillDef {
  const effect: SkillEffect = { ...skill.effect }
  const numbers = effect as unknown as Record<string, number>
  let cooldown = skill.cooldown
  let damagePercent = skill.damagePercent ?? 0
  let extra = skill.extra
  switch (mod.param) {
    case 'cooldown': cooldown = change(cooldown, mod); break
    case 'damage': damagePercent += mod.percent ?? 0; break
    case 'radius': numbers.radius = change(numbers.radius as number, mod); break
    case 'range': numbers.range = change(numbers.range as number, mod); break
    case 'distance':
      // Un bond va plus loin en durant plus longtemps, sans courir plus vite : la vitesse par tick reste celle de la compétence.
      if (effect.type === 'dash' || effect.type === 'backshot') effect.ticks = mod.percent !== undefined ? scaleSkill(effect.ticks, mod.percent) : Math.max(1, effect.ticks + Math.ceil((mod.add ?? 0) / effect.speed))
      else numbers.distance = change(numbers.distance as number, mod)
      break
    case 'duration': numbers.ticks = change(numbers.ticks as number, mod); break
    case 'invuln': numbers.invuln = change(numbers.invuln as number, mod); break
    case 'root': numbers.root = change(numbers.root as number, mod); break
    case 'absorb': numbers.absorb = change(numbers.absorb as number, mod); break
    case 'count': numbers.count = change(numbers.count as number, mod); break
    case 'heal':
      if (effect.type === 'heal') effect.percent = change(effect.percent, mod)
      else if (effect.type === 'bloodlust') effect.heal = change(effect.heal, mod)
      break
    case 'extra': if (mod.key) extra = { ...extra, [mod.key]: (extra?.[mod.key] ?? 0) + (mod.add ?? 0) }; break
  }
  return { ...skill, cooldown, effect, ...(damagePercent !== 0 ? { damagePercent } : {}), ...(extra ? { extra } : {}) }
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
  if (sealed) return { ok: false, error: `talent ${sealed} : pas encore disponible` }
  const loose = disconnected(hero, owned)
  if (loose) return { ok: false, error: `talent ${loose} : pas relié au reste de l'arbre` }
  for (const slot of SLOTS) {
    const option = build.slots[slot]
    if (option === 0) continue
    const unlocked = build.talents.some((id) => {
      const unlock = (talentNode(hero, id) as TalentNode).unlock
      return unlock?.slot === slot && unlock.option === option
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

export type RefundRefusal = 'unknown' | 'not-owned' | 'needed'

export type RefundResult = { ok: true; build: HeroBuild; cost: number } | { ok: false; reason: RefundRefusal }

// Or à payer pour rembourser ce nœud (0 si le nœud n'existe pas).
export const refundCostOf = (hero: HeroId, id: string): number => REFUND_GOLD_PER_POINT * (talentNode(hero, id)?.cost ?? 0)

// Rembourse un nœud : permis s'il est acquis et qu'aucun autre nœud acquis n'en dépend (tout ce qui reste doit encore toucher le centre). Si c'était
// la compétence équipée à son emplacement, la compétence de base se rééquipe.
export function refundTalent(hero: HeroId, build: HeroBuild, id: string): RefundResult {
  const node = talentNode(hero, id)
  if (!node) return { ok: false, reason: 'unknown' }
  if (!build.talents.includes(id)) return { ok: false, reason: 'not-owned' }
  const talents = build.talents.filter((t) => t !== id)
  if (disconnected(hero, new Set(talents)) !== undefined) return { ok: false, reason: 'needed' }
  const slots: [number, number, number] = [build.slots[0], build.slots[1], build.slots[2]]
  if (node.unlock && slots[node.unlock.slot] === node.unlock.option) slots[node.unlock.slot] = 0
  return { ok: true, build: canonicalBuild({ slots, talents }), cost: refundCostOf(hero, id) }
}

// Compétences débloquées en plus des trois de base.
export const unlockedSkills = (hero: HeroId, build: HeroBuild): number =>
  build.talents.filter((id) => talentNode(hero, id)?.unlock !== undefined).length

// Prix en or pour remettre l'arbre à zéro ; 0 quand il n'y a rien à rendre.
export function respecCost(hero: HeroId, build: HeroBuild): number {
  if (isDefaultBuild(build)) return 0
  return RESPEC_GOLD_PER_SKILL * Math.max(1, unlockedSkills(hero, build))
}

// Le héros tel qu'il joue ce raid : ses compétences choisies, améliorées, et ses bonus. Le build doit être connu (`checkBuildShape`).
// Les bonus d'une compétence ne comptent que si elle est équipée : ceux d'une autre dorment.
export function applyBuild(base: HeroDef, build: HeroBuild): HeroDef {
  const check = checkBuildShape(base.id, build)
  if (!check.ok) throw new RangeError(check.error)
  const nodes = build.talents.map((id) => talentNode(base.id, id) as TalentNode)

  let maxHp = base.maxHp
  let speed = base.speed
  let damagePercent = base.damagePercent
  let damageTaken = base.damageTakenPercent ?? 0
  let cooldownPercent = 0
  let rangePercent = 0
  let attackSplashPercent = 0
  let solo = 0
  let healPercent = 0
  let surviveOnce = false
  let zonePercent = 0
  let spanPercent = 0
  let statusPercent = 0
  for (const node of nodes) {
    for (const mod of node.mods) {
      if (mod.type !== 'hero') continue
      if (mod.stat === 'maxHp') maxHp = scale(maxHp, mod.percent)
      else if (mod.stat === 'speed') speed = scale(speed, mod.percent)
      else if (mod.stat === 'damage') damagePercent += mod.percent
      else if (mod.stat === 'damageTaken') damageTaken += mod.percent
      else if (mod.stat === 'cooldown') cooldownPercent += mod.percent
      else if (mod.stat === 'solo') solo += mod.percent
      else if (mod.stat === 'heal') healPercent += mod.percent
      else if (mod.stat === 'survive') surviveOnce = true
      else if (mod.stat === 'zone') zonePercent += mod.percent
      else if (mod.stat === 'span') spanPercent += mod.percent
      else if (mod.stat === 'status') statusPercent += mod.percent
      else if (mod.stat === 'attackSplash') attackSplashPercent += mod.percent
      else if (mod.stat === 'range') rangePercent += mod.percent
    }
  }

  const skills = SLOTS.map((slot) => {
    let skill = skillOptions(base.id, slot)[build.slots[slot]] as SkillDef
    for (const node of nodes) {
      if (node.skill !== skill.id) continue
      for (const mod of node.mods) if (mod.type === 'skill' && skillModApplies(skill.effect, mod)) skill = applySkillMod(skill, mod)
    }
    if (cooldownPercent !== 0) skill = applySkillMod(skill, { param: 'cooldown', percent: cooldownPercent })
    if (rangePercent !== 0 && 'range' in skill.effect) skill = applySkillMod(skill, { param: 'range', percent: rangePercent })
    // « Zone des sorts » : le rayon des compétences de zone.
    if (zonePercent !== 0 && 'radius' in skill.effect) skill = applySkillMod(skill, { param: 'radius', percent: zonePercent })
    // Les zones et barrières durent plus longtemps ; les statuts posés (ralentissement, étourdissement…) aussi.
    if (spanPercent !== 0 && ['rift', 'sanctuary', 'barrier', 'timebreak'].includes(skill.effect.type)) skill = applySkillMod(skill, { param: 'duration', percent: spanPercent })
    if (statusPercent !== 0) {
      if (['nova', 'quake', 'timebreak', 'poison'].includes(skill.effect.type)) skill = applySkillMod(skill, { param: 'duration', percent: statusPercent })
      else if (skill.effect.type === 'bind') skill = applySkillMod(skill, { param: 'root', percent: statusPercent })
    }
    return skill
  }) as unknown as HeroDef['skills']

  const attack = rangePercent !== 0 || attackSplashPercent !== 0
    ? { ...base.attack, range: scaleSkill(base.attack.range, rangePercent), splash: base.attack.splash === 0 ? 0 : scaleSkill(base.attack.splash, attackSplashPercent) }
    : base.attack
  return { ...base, maxHp, speed, damagePercent, attack, skills, ...(damageTaken !== 0 ? { damageTakenPercent: damageTaken } : {}), ...(solo !== 0 ? { soloPercent: solo } : {}), ...(healPercent !== 0 ? { healPercent } : {}), ...(surviveOnce ? { surviveOnce } : {}), ...(spanPercent !== 0 ? { spanPercent } : {}), ...(statusPercent !== 0 ? { statusPercent } : {}) }
}

// Le héros de base sans talent : ce que jouaient tous les raids avant les builds.
export const baseHero = (hero: HeroId): HeroDef => HEROES[hero]
