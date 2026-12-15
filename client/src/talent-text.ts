import { HEROES, TALENTS, TALENT_HUB, isSealed, skillOptions, talentNode } from '@pylfaur/sim'
import type { HeroBuild, HeroId, TalentKind, TalentNode, TalentStatus, TalentTag } from '@pylfaur/sim'
import { HERO_INFO } from './hero-info.ts'
import type { IconName } from './ui/icons.ts'

// Les mots de l'arbre : ce que dit le panneau quand on touche un nœud. Le nom et l'effet viennent de la définition du nœud dans la simulation.
export interface TalentDescription {
  title: string
  // Ligne au-dessus du titre : la nature du nœud et sa compétence.
  tag: string
  // Ce que le nœud change, en une phrase.
  effect: string
  // Une explication plus longue.
  text: string
  icon: IconName
}

// L'arme de chaque classe : le logo au centre de l'arbre.
export const HERO_EMBLEM: Record<HeroId, IconName> = { sword: 'sword', archer: 'bow', mage: 'staff' }

export const KIND_LABEL: Record<TalentKind, string> = { small: 'Petit bonus', notable: 'Notable', key: 'Clé de voûte', skill: 'Compétence à débloquer' }

const TAG_ICON: Record<TalentTag, IconName> = {
  cd: 'refresh', dmg: 'swords', rad: 'dash', dur: 'hourglass', hp: 'heart', spd: 'bolt', heal: 'shield', fx: 'sparkle',
}

export function describeRoot(hero: HeroId, id: string): TalentDescription {
  if (id === TALENT_HUB) {
    return { title: 'Centre', tag: 'Point de départ', icon: HERO_EMBLEM[hero], effect: `${HERO_INFO[hero].name} · ${HERO_INFO[hero].role}`, text: 'Tous les chemins partent d’ici : tu achètes un nœud quand il touche un nœud que tu as déjà.' }
  }
  const slot = Number(id.slice(1)) - 1
  const skill = HERO_INFO[hero].skills[slot]
  return {
    title: skill?.name ?? id,
    tag: `Compétence de base · emplacement ${slot + 1}`,
    icon: skill?.icon ?? 'sparkle',
    effect: skill?.description ?? '',
    text: 'La compétence que tu as dès le départ à cet emplacement. Les deux autres compétences de l’emplacement se débloquent plus loin dans cette partie de l’arbre.',
  }
}

// Le nom d'une compétence, qu'elle soit de base ou à débloquer.
export function skillName(hero: HeroId, skillId: string): string {
  const base = HEROES[hero].skills.findIndex((skill) => skill.id === skillId)
  if (base >= 0) return HERO_INFO[hero].skills[base]?.name ?? skillId
  return TALENTS[hero].find((node) => node.unlock && node.skill === skillId)?.name ?? skillId
}

// La compétence équipée à l'emplacement de ce nœud est-elle celle qu'il améliore ? Sinon son bonus dort.
export function isDormant(hero: HeroId, build: HeroBuild, node: TalentNode): boolean {
  if (node.skill === 'gen' || node.unlock) return false
  return skillOptions(hero, node.arm)[build.slots[node.arm]]?.id !== node.skill
}

export function describeNode(hero: HeroId, node: TalentNode): TalentDescription {
  const owner = node.skill === 'gen' || node.unlock ? '' : ` · ${skillName(hero, node.skill)}`
  const sealed = isSealed(hero, node)
  let text: string
  if (node.unlock) {
    text = sealed
      ? 'Le nœud est déjà là : il s’ouvrira quand la compétence sera ajoutée au jeu. Les points dépensés avant ne sont pas perdus.'
      : `Une fois débloquée, tu peux l’équiper à l’emplacement ${node.unlock.slot + 1}, à la place des autres choix.`
  } else if (sealed) {
    text = 'Cet effet n’est pas encore dans le jeu : le nœud s’ouvrira quand il y sera.'
  } else if (node.kind === 'key') {
    text = 'Une clé de voûte : un grand avantage payé par un inconvénient. À choisir avec soin.'
  } else if (node.skill === 'gen') {
    text = 'Un bonus permanent, valable pour tous tes raids avec ce héros.'
  } else {
    text = `Ne compte que quand « ${skillName(hero, node.skill)} » est équipée.`
  }
  return {
    title: node.name,
    tag: `${KIND_LABEL[node.kind]}${owner}`,
    icon: sealed ? 'lock' : node.kind === 'key' ? 'crown' : node.unlock ? 'sparkle' : TAG_ICON[node.tag],
    effect: node.text,
    text,
  }
}

export function describe(hero: HeroId, id: string): TalentDescription | undefined {
  const node = talentNode(hero, id)
  if (node) return describeNode(hero, node)
  return id === TALENT_HUB || /^s[1-3]$/.test(id) ? describeRoot(hero, id) : undefined
}

export const STATUS_LABEL: Record<TalentStatus | 'root', string> = {
  owned: 'Acquis', available: 'Achetable', poor: 'Pas assez de points', locked: 'Verrouillé', sealed: 'Bientôt', root: 'Acquis',
}
