import { STRONG_COST, TALENT_HUB, isSealed, talentNode } from '@pylfaur/sim'
import type { HeroId, TalentNode, TalentStatus } from '@pylfaur/sim'
import { HERO_INFO } from './hero-info.ts'
import type { IconName } from './ui/icons.ts'

// Les mots de l'arbre : ce que dit le panneau quand on touche un nœud. Tout vient de la définition du nœud dans la simulation.
export interface TalentDescription {
  title: string
  // Ligne au-dessus du titre : la nature du nœud.
  tag: string
  // Ce que le nœud change, en une phrase.
  effect: string
  // Une explication plus longue.
  text: string
  icon: IconName
}

// L'arme de chaque classe : le logo au centre de l'arbre.
export const HERO_EMBLEM: Record<HeroId, IconName> = { sword: 'sword', archer: 'bow', mage: 'staff' }

const percent = (n: number): string => `${n > 0 ? '+' : '−'}${Math.abs(n)} %`
const SLOT_ROLES = ['premier', 'deuxième', 'troisième'] as const

const STAT_TEXT = {
  maxHp: { title: 'Vie', icon: 'heart', what: 'points de vie' },
  damage: { title: 'Dégâts', icon: 'swords', what: 'de dégâts sur les gardiens' },
  speed: { title: 'Vitesse', icon: 'bolt', what: 'de vitesse' },
} as const satisfies Record<string, { title: string; icon: IconName; what: string }>

const POWER_TEXT = {
  damage: { title: 'Dégâts', icon: 'flame', what: 'de dégâts sur les gardiens' },
  reach: { title: 'Portée', icon: 'dash', what: 'de portée' },
  duration: { title: 'Durée', icon: 'barrier', what: 'de durée' },
} as const satisfies Record<string, { title: string; icon: IconName; what: string }>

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
    text: 'La compétence que tu as dès le départ à cet emplacement. Les deux autres compétences de l’emplacement se débloquent plus loin sur ce bras.',
  }
}

export function describeNode(hero: HeroId, node: TalentNode): TalentDescription {
  const strong = node.cost === STRONG_COST ? ' · pièce maîtresse' : ''
  const effect = node.effect
  if (effect.type === 'stat') {
    const t = STAT_TEXT[effect.stat]
    const what = effect.stat === 'maxHp' ? `${percent(effect.percent)} de ${t.what}` : `${percent(effect.percent)} ${t.what}`
    return { title: t.title, tag: `Bonus${strong}`, icon: t.icon, effect: what, text: 'Un bonus permanent, valable pour tous tes raids avec ce héros.' }
  }
  const skill = HERO_INFO[hero].skills[effect.slot]
  if (effect.type === 'upgrade') {
    if (effect.stat === 'cooldown') {
      return { title: 'Recharge', tag: `Amélioration${strong}`, icon: 'hourglass', effect: `${skill?.name} : recharge ${percent(effect.percent)}`, text: `Ta compétence « ${skill?.name} » revient plus vite.` }
    }
    const t = POWER_TEXT[effect.stat as keyof typeof POWER_TEXT]
    return {
      title: t.title,
      tag: `Amélioration${strong}`,
      icon: t.icon,
      effect: `${skill?.name} : ${percent(effect.percent)} ${t.what}`,
      text: `Ta compétence « ${skill?.name} » gagne en puissance.`,
    }
  }
  const sealed = isSealed(hero, node)
  return {
    title: sealed ? 'Compétence à venir' : 'Nouvelle compétence',
    tag: `Compétence · emplacement ${effect.slot + 1}`,
    icon: sealed ? 'lock' : 'sparkle',
    effect: sealed ? 'Cette compétence arrive bientôt.' : `Débloque la ${SLOT_ROLES[effect.option - 1]} compétence de l'emplacement ${effect.slot + 1}.`,
    text: sealed
      ? 'Le nœud est déjà là : il s’ouvrira quand la compétence sera ajoutée au jeu. Un point dépensé plus tôt dans ce bras ne sera pas perdu.'
      : 'Une fois débloquée, tu peux l’équiper à la place de celle de base depuis cet écran.',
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

