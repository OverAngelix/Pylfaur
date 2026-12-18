import { HEROES, TICK_RATE, UNIT } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import type { IconName } from './ui/icons.ts'

// Textes d'interface des héros. Les chiffres (points de vie, vitesse, recharges) viennent des définitions de la simulation.
export interface SkillInfo {
  name: string
  icon: IconName
  description: string
}

export interface HeroInfo {
  name: string
  role: string
  attack: string
  skills: readonly [SkillInfo, SkillInfo, SkillInfo]
  // Classe que ce héros bat dans le triangle (l'effet s'ajoute avec les gardiens).
  strongAgainst: HeroId
}

export const HERO_INFO: Record<HeroId, HeroInfo> = {
  sword: {
    name: 'Épéiste',
    role: 'Solide et lent',
    attack: 'Frappe tout ce qui est devant lui, dans un arc de 120°.',
    skills: [
      { name: 'Tourbillon', icon: 'whirl', description: '2 dégâts aux barricades à 1,5 case.' },
      { name: 'Garde', icon: 'shield', description: 'Invulnérable pendant 1,5 s.' },
      { name: 'Charge', icon: 'dash', description: 'Fonce de 3 cases devant lui.' },
    ],
    strongAgainst: 'mage',
  },
  archer: {
    name: 'Archer',
    role: 'Rapide et fragile',
    attack: 'Tire de loin (4 cases) sur la barricade la plus proche.',
    skills: [
      { name: 'Roulade', icon: 'roll', description: 'Bond de 2 cases, invulnérable 0,5 s.' },
      { name: 'Salve', icon: 'volley', description: 'Charge 0,5 s une flèche, un genou à terre, puis 1 dégât à toutes les barricades à 5 cases.' },
      { name: 'Désamorçage', icon: 'disarm', description: 'Désactive les pièges à 3 cases pendant 3 s.' },
    ],
    strongAgainst: 'sword',
  },
  mage: {
    name: 'Mage',
    role: 'Polyvalent, dégâts de zone',
    attack: 'Lance un éclat (3 cases) qui touche aussi les barricades voisines.',
    skills: [
      { name: 'Boule de feu', icon: 'flame', description: '3 dégâts en zone sur la barricade la plus proche.' },
      { name: 'Flash', icon: 'bolt', description: 'Se téléporte jusqu’à 4 cases devant lui en traversant les gardiens.' },
      { name: 'Barrière', icon: 'barrier', description: 'Absorbe 30 dégâts pendant 5 s.' },
    ],
    strongAgainst: 'archer',
  },
}

// Les compétences à débloquer, par identifiant de la simulation (les trois de base sont dans `HERO_INFO`).
const EXTRA_SKILLS: Record<string, SkillInfo> = {
  retreat: { name: 'Repli', icon: 'retreat', description: 'Tire une grosse flèche (5 dégâts) sur la cible la plus proche, puis recule de 3 cases.' },
  camouflage: { name: 'Camouflage', icon: 'camouflage', description: 'Pendant 4 s, les gardiens qui ne t’ont pas encore vu ne te voient pas. Un tir le brise.' },
  bind: { name: 'Flèche entravante', icon: 'bind', description: 'Tes 5 prochaines flèches immobilisent leur cible 2 s.' },
  thunder: { name: 'Colère de foudre', icon: 'thunder', description: 'Une flèche en ligne droite jusqu’au premier mur : 6 dégâts à chaque gardien touché.' },
  huntertrap: { name: 'Piège de chasseur', icon: 'trap', description: 'Pose 3 pièges dans la pièce pendant 10 s : 5 dégâts et ralentissement à chaque gardien piégé.' },
  poison: { name: 'Flèche de poison', icon: 'poison', description: 'Empoisonne les 3 gardiens les plus proches : 1 dégât par seconde pendant 4 s.' },
  quake: { name: 'Séisme', icon: 'quake', description: 'Onde de choc de 3 cases autour de toi : 2 dégâts et gardiens étourdis 1,5 s.' },
  deathblow: { name: 'Frappe fatale', icon: 'deathblow', description: 'Un coup d’épée immense sur le gardien en face (0,4 s de charge) : 12 dégâts, seul le chef y survit.' },
  secondwind: { name: 'Second souffle', icon: 'heal', description: 'Rend 30 % de tes points de vie.' },
  bloodlust: { name: 'Soif de sang', icon: 'drop', description: 'Pendant 8 s, chaque coup donné te rend 2 PV.' },
  fury: { name: 'Fureur', icon: 'fury', description: 'Pendant 6 s : attaque 60 % plus rapide et +1 dégât par coup.' },
  frostnova: { name: 'Nova de givre', icon: 'snow', description: 'Onde de 2,5 cases autour de toi : 2 dégâts et gardiens ralentis de moitié 3 s.' },
  chainlightning: { name: 'Chaîne d’éclair', icon: 'chain', description: 'Foudroie le gardien le plus proche (4 dégâts) puis rebondit sur 2 voisins (3, puis 2).' },
  rift: { name: 'Faille', icon: 'rift', description: 'Attire pendant 2 s les gardiens à moins de 4,5 cases vers toi.' },
  dominate: { name: 'Emprise', icon: 'mind', description: 'Prend le contrôle d’un gardien en vue pendant 10 s : il combat les autres.' },
  sanctuary: { name: 'Sanctuaire', icon: 'sanctuary', description: 'Zone de 2 cases pendant 5 s : tu t’y soignes (1 PV toutes les 0,5 s) et les gardiens y sont ralentis.' },
  timebreak: { name: 'Brise-temps', icon: 'clock', description: 'Fige les gardiens de la pièce pendant 3 s ; ils peuvent encore subir des dégâts.' },
  divine: { name: 'Éveil des sentinelles', icon: 'halo', description: 'Éveille une petite sentinelle de béton qui combat à tes côtés pendant 10 s.' },
}

// Nom, icône et description d'une compétence, de base ou à débloquer.
export function skillInfo(hero: HeroId, skillId: string): SkillInfo | undefined {
  const base = HEROES[hero].skills.findIndex((skill) => skill.id === skillId)
  return base >= 0 ? HERO_INFO[hero].skills[base] : EXTRA_SKILLS[skillId]
}

// Recharge d'une compétence, en secondes (virgule française).
export const skillSeconds = (cooldown: number): string => String(Math.round((cooldown / TICK_RATE) * 10) / 10).replace('.', ',')

const oneDecimal = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')

// Vitesse en cases par seconde.
export function speedInTiles(hero: HeroId): string {
  return oneDecimal((HEROES[hero].speed * TICK_RATE) / UNIT)
}

// Recharge d'une compétence en secondes.
export function cooldownSeconds(hero: HeroId, skillIndex: number): number {
  return Math.round(((HEROES[hero].skills[skillIndex]?.cooldown ?? 0) / TICK_RATE) * 10) / 10
}
