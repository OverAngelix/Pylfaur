import { describe, expect, test } from 'vitest'
import { HERO_IDS, STRONG_COST, TALENTS, TALENT_HUB, talentNode } from '@pylfaur/sim'
import { HERO_INFO } from '../../client/src/hero-info.ts'
import { HERO_EMBLEM, STATUS_LABEL, describe as describeTalent } from '../../client/src/talent-text.ts'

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

  test('le moyeu : le héros et son rôle', () => {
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

  test('un bonus : le signe et le pourcentage, « pièce maîtresse » à 3 points', () => {
    const plain = describeTalent('sword', 'hp1')!
    expect(plain.title).toBe('Vie')
    expect(plain.effect).toMatch(/^\+\d+ % de points de vie$/)
    expect(plain.tag).toBe('Bonus')
    const strongId = TALENTS.sword.find((n) => n.cost === STRONG_COST && n.effect.type === 'stat')!.id
    expect(describeTalent('sword', strongId)!.tag).toContain('pièce maîtresse')
  })

  test('une recharge est une baisse, une puissance une hausse, avec le nom de la compétence', () => {
    const cd = describeTalent('archer', 's1cd1')!
    expect(cd.effect).toBe(`${HERO_INFO.archer.skills[0]!.name} : recharge −5 %`)
    const pow = describeTalent('archer', 's1pow1')!
    expect(pow.effect).toMatch(/^.+ : \+12 % de (portée|dégâts sur les gardiens|durée)$/)
  })

  test('une compétence pas encore ajoutée est dite « à venir »', () => {
    const d = describeTalent('archer', 's1u1')!
    expect(talentNode('archer', 's1u1')).toBeDefined()
    expect(d.title).toBe('Compétence à venir')
    expect(d.tag).toContain('emplacement 1')
    expect(d.icon).toBe('lock')
  })

  test('chaque état a son libellé', () => {
    expect(Object.keys(STATUS_LABEL).sort()).toEqual(['available', 'locked', 'owned', 'poor', 'root', 'sealed'])
    expect(STATUS_LABEL.root).toBe(STATUS_LABEL.owned)
  })
})
