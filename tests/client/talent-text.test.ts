import { describe, expect, test } from 'vitest'
import { DEFAULT_BUILD, HERO_IDS, HERO_SKILLS, TALENTS, TALENT_HUB, talentNode } from '@pylfaur/sim'
import type { HeroBuild } from '@pylfaur/sim'
import { HERO_INFO } from '../../client/src/hero-info.ts'
import { HERO_EMBLEM, KIND_LABEL, STATUS_LABEL, describe as describeTalent, isDormant, skillName } from '../../client/src/talent-text.ts'

describe('textes de l’arbre', () => {
  test.each(HERO_IDS)('%s : chaque nœud et chaque racine a une description complète', (hero) => {
    for (const id of [TALENT_HUB, 's1', 's2', 's3', ...TALENTS[hero].map((n) => n.id)]) {
      const d = describeTalent(hero, id)
      expect(d, id).toBeDefined()
      expect(d!.title, id).not.toBe('')
      expect(d!.tag, id).not.toBe('')
      expect(d!.effect, id).not.toBe('')
      expect(d!.text, id).not.toBe('')
    }
  })

  test('un identifiant inconnu n’a pas de description', () => {
    expect(describeTalent('archer', 'nimporte')).toBeUndefined()
  })

  test('le moyeu : le héros et son rôle, avec son arme', () => {
    const d = describeTalent('archer', TALENT_HUB)!
    expect(d.title).toBe('Centre')
    expect(d.effect).toContain(HERO_INFO.archer.name)
    expect([HERO_EMBLEM.sword, HERO_EMBLEM.archer, HERO_EMBLEM.mage]).toEqual(['sword', 'bow', 'staff'])
    expect(d.icon).toBe('bow')
  })

  test('une compétence de base reprend le nom et la description de la compétence', () => {
    const d = describeTalent('mage', 's2')!
    expect(d.title).toBe(HERO_INFO.mage.skills[1]!.name)
    expect(d.effect).toBe(HERO_INFO.mage.skills[1]!.description)
    expect(d.tag).toContain('emplacement 2')
  })

  test('un nœud : son nom et son effet viennent de ses données, avec sa nature et sa compétence', () => {
    const node = talentNode('sword', 'whirlwind.p1')!
    const d = describeTalent('sword', node.id)!
    expect(d.title).toBe(node.name)
    expect(d.effect).toBe(node.text)
    expect(d.tag).toBe(`${KIND_LABEL.small} · Tourbillon`)
    expect(d.text).toContain('Ne compte que quand « Tourbillon » est équipée')
  })

  test('un bonus général est valable pour tout le héros, sans compétence dans son étiquette', () => {
    const d = describeTalent('sword', 'g0R0')!
    expect(d.tag).toBe(KIND_LABEL.small)
    expect(d.text).toContain('valable pour tous tes raids')
  })

  test('une clé de voûte le dit ; un notable aussi', () => {
    expect(describeTalent('sword', 'gk0R')!.text).toContain('grand avantage payé par un inconvénient')
    expect(describeTalent('sword', 'gk0R')!.icon).toBe('crown')
    expect(describeTalent('sword', 'whirlwind.nA')!.tag).toBe(`${KIND_LABEL.notable} · Tourbillon`)
  })

  test('un nœud sans effet géré est « pas encore dans le jeu » ; une compétence à venir est scellée avec un cadenas', () => {
    const sealed = describeTalent('sword', 'whirlwind.k1')!
    expect(sealed.text).toContain('pas encore dans le jeu')
    expect(sealed.icon).toBe('lock')
    // Toutes les compétences existent : on en retire une le temps du test.
    const options = HERO_SKILLS.mage[0] as unknown as unknown[]
    const removed = options.pop()
    try {
      const skill = describeTalent('mage', 'chainlightning')!
      expect(skill.title).toBe('Chaîne d’éclair')
      expect(skill.tag).toBe(KIND_LABEL.skill)
      expect(skill.text).toContain('s’ouvrira quand la compétence sera ajoutée')
    } finally {
      options.push(removed)
    }
    expect(describeTalent('mage', 'chainlightning')!.text).toContain('Une fois débloquée')
  })

  test('le nom d’une compétence, de base ou à débloquer', () => {
    expect(skillName('archer', 'roll')).toBe(HERO_INFO.archer.skills[0]!.name)
    expect(skillName('sword', 'quake')).toBe('Séisme')
    expect(skillName('sword', 'inconnue')).toBe('inconnue')
  })

  test('un bonus dort quand une autre compétence occupe son emplacement', () => {
    const options = HERO_SKILLS.sword[0] as unknown as unknown[]
    options.push({ ...HERO_SKILLS.sword[0][0]!, id: 'quake' })
    try {
      const node = talentNode('sword', 'whirlwind.p1')!
      const base: HeroBuild = DEFAULT_BUILD
      expect(isDormant('sword', base, node)).toBe(false)
      expect(isDormant('sword', { slots: [1, 0, 0], talents: [] }, node)).toBe(true)
      // Les bonus généraux et les compétences à débloquer ne dorment jamais.
      expect(isDormant('sword', { slots: [1, 0, 0], talents: [] }, talentNode('sword', 'g0R0')!)).toBe(false)
      expect(isDormant('sword', { slots: [1, 0, 0], talents: [] }, talentNode('sword', 'quake')!)).toBe(false)
    } finally {
      options.length = 1
    }
  })

  test('chaque état a son libellé', () => {
    expect(Object.keys(STATUS_LABEL).sort()).toEqual(['available', 'locked', 'owned', 'poor', 'root', 'sealed'])
    expect(STATUS_LABEL.root).toBe(STATUS_LABEL.owned)
  })
})
