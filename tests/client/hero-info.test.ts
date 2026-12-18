import { describe, expect, test } from 'vitest'
import { HERO_IDS, HERO_SKILLS, HEROES, TICK_RATE } from '@pylfaur/sim'
import { ICONS } from '../../client/src/ui/icons.ts'
import { HERO_INFO, cooldownSeconds, skillInfo, speedInTiles } from '../../client/src/hero-info.ts'

describe('textes des héros', () => {
  test.each(HERO_IDS)('%s : un nom, un rôle, une attaque et trois compétences décrites', (id) => {
    const info = HERO_INFO[id]
    for (const text of [info.name, info.role, info.attack]) expect(text.length).toBeGreaterThan(2)
    expect(info.skills).toHaveLength(3)
    for (const skill of info.skills) {
      expect(skill.name.length).toBeGreaterThan(2)
      expect(skill.description.length).toBeGreaterThan(5)
    }
    expect(new Set(info.skills.map((s) => s.name)).size).toBe(3)
  })

  test.each(HERO_IDS)('%s : chaque compétence a une icône qui existe, différente de celles de ses autres compétences', (id) => {
    const icons = HERO_INFO[id].skills.map((s) => s.icon)
    for (const icon of icons) expect(Object.keys(ICONS)).toContain(icon)
    expect(new Set(icons).size).toBe(3)
  })

  test('chaque compétence de l’archer a un nom, une icône et une description, de base ou à débloquer', () => {
    for (const slot of [0, 1, 2] as const) {
      for (const skill of HERO_SKILLS.archer[slot]) {
        const info = skillInfo('archer', skill.id)
        expect(info, skill.id).toBeDefined()
        expect(info!.name, skill.id).not.toBe('')
        expect(info!.description, skill.id).not.toBe('')
      }
    }
    expect(skillInfo('archer', 'roll')).toBe(HERO_INFO.archer.skills[0])
    expect(skillInfo('archer', 'inconnue')).toBeUndefined()
  })

  test('noms uniques', () => {
    expect(new Set(HERO_IDS.map((id) => HERO_INFO[id].name)).size).toBe(HERO_IDS.length)
  })

  test('le triangle : archer > épéiste > mage > archer, chacun bat exactement une classe et est battu par une autre', () => {
    expect(HERO_INFO.archer.strongAgainst).toBe('sword')
    expect(HERO_INFO.sword.strongAgainst).toBe('mage')
    expect(HERO_INFO.mage.strongAgainst).toBe('archer')
    expect(new Set(HERO_IDS.map((id) => HERO_INFO[id].strongAgainst)).size).toBe(3)
  })

  test('les recharges affichées viennent de la simulation', () => {
    for (const id of HERO_IDS) {
      for (let i = 0; i < 3; i++) expect(cooldownSeconds(id, i)).toBeCloseTo(HEROES[id].skills[i]!.cooldown / TICK_RATE, 1)
    }
    expect(cooldownSeconds('sword', 0)).toBe(5)
    expect(cooldownSeconds('mage', 2)).toBe(15)
  })

  test('vitesse en cases par seconde, virgule française', () => {
    expect(speedInTiles(HEROES.sword.speed)).toBe('3,5')
    expect(speedInTiles(HEROES.archer.speed)).toBe('4,5')
    expect(speedInTiles(HEROES.mage.speed)).toBe('3,9')
  })
})
