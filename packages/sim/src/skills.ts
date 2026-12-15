import { SKILL_COUNT } from './config.ts'
import { HEROES, HERO_EXTRA_SKILLS, HERO_IDS } from './content.ts'
import type { HeroId, SkillDef } from './content.ts'

// Les compétences d'un héros tiennent dans 3 emplacements fixes (boutons et touches 1, 2, 3) ; chaque emplacement peut porter plusieurs
// compétences, une seule à la fois. La première de chaque emplacement est celle de base : choisie au départ, jamais à débloquer.
// Les autres se débloquent dans l'arbre de talents (`talents.ts`).
export const SLOT_COUNT = SKILL_COUNT

export type SlotIndex = 0 | 1 | 2

export const SLOTS: readonly SlotIndex[] = [0, 1, 2]

export type SlotSkills = readonly [readonly SkillDef[], readonly SkillDef[], readonly SkillDef[]]

function baseSkills(hero: HeroId): SlotSkills {
  const [a, b, c] = HEROES[hero].skills
  const [x, y, z] = HERO_EXTRA_SKILLS[hero]
  return [[a, ...x], [b, ...y], [c, ...z]]
}

// Chaque compétence actuelle reste à son emplacement : l'entrée `skill` d'un ancien replay désigne toujours la même compétence.
export const HERO_SKILLS: Record<HeroId, SlotSkills> = Object.fromEntries(HERO_IDS.map((hero) => [hero, baseSkills(hero)])) as Record<HeroId, SlotSkills>

export function skillOptions(hero: HeroId, slot: SlotIndex): readonly SkillDef[] {
  return HERO_SKILLS[hero][slot]
}
