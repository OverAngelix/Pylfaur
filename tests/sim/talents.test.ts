import { afterEach, describe, expect, test } from 'vitest'
import {
  BONUS_COST, DEFAULT_BUILD, GUARDIANS, HEROES, HERO_IDS, HERO_SKILLS, MAX_HERO_LEVEL, POINTS_PER_LEVEL, SKILL_COST, SLOTS, SLOT_COUNT, TALENTS, UNIT,
  applyBuild, buildsEqual, canonicalBuild, checkBuildShape, createRaid, damageGuardian, demoRoom, hashState, isDefaultBuild, pointsOfLevel, skillOptions,
  talentNode, upgradeApplies, validateBuild,
} from '@pylfaur/sim'
import type { HeroBuild, HeroId, SlotIndex } from '@pylfaur/sim'
import { newRaid } from './helpers.ts'

const build = (talents: string[], slots: [number, number, number] = [0, 0, 0]): HeroBuild => ({ slots, talents })

describe('catalogue des compétences', () => {
  test('trois emplacements par héros ; la compétence de base de chacun est celle d’aujourd’hui, à la même place', () => {
    expect(SLOT_COUNT).toBe(3)
    expect([...SLOTS]).toEqual([0, 1, 2])
    for (const hero of HERO_IDS) {
      expect(HERO_SKILLS[hero]).toHaveLength(3)
      for (const slot of SLOTS) expect(skillOptions(hero, slot)[0], `${hero} ${slot}`).toBe(HEROES[hero].skills[slot])
    }
  })

  test('chaque compétence de base garde son identifiant : les anciens replays désignent les mêmes', () => {
    expect(HERO_IDS.map((h) => skillOptions(h, 0)[0]!.id + ',' + skillOptions(h, 1)[0]!.id + ',' + skillOptions(h, 2)[0]!.id)).toEqual([
      'whirlwind,guard,charge', 'roll,volley,disarm', 'fireball,blink,barrier',
    ])
  })
})

describe('points', () => {
  test('2 points par niveau, jusqu’au niveau 50', () => {
    expect([POINTS_PER_LEVEL, MAX_HERO_LEVEL]).toEqual([2, 50])
    expect([0, 1, 2, 5, 50].map(pointsOfLevel)).toEqual([0, 2, 4, 10, 100])
    expect([51, 400, -3, 2.9].map(pointsOfLevel)).toEqual([100, 100, 0, 4])
  })

  test('un bonus coûte 2, une compétence 4 : on ne peut pas tout prendre', () => {
    expect([BONUS_COST, SKILL_COST]).toEqual([2, 4])
  })
})

describe('arbre de talents : données', () => {
  test.each(HERO_IDS)('%s : identifiants uniques, prérequis connus et sans boucle, coûts permis', (hero) => {
    const nodes = TALENTS[hero]
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length)
    for (const node of nodes) {
      expect(node.cost, node.id).toBe(node.effect.type === 'skill' ? SKILL_COST : BONUS_COST)
      for (const required of node.requires) expect(talentNode(hero, required), `${node.id} → ${required}`).toBeDefined()
      // Un prérequis est écrit avant le nœud qui en dépend : pas de boucle possible.
      for (const required of node.requires) expect(nodes.findIndex((n) => n.id === required)).toBeLessThan(nodes.indexOf(node))
    }
  })

  test.each(HERO_IDS)('%s : chaque amélioration de compétence a un sens pour la compétence de son emplacement', (hero) => {
    for (const node of TALENTS[hero]) {
      if (node.effect.type !== 'upgrade') continue
      const base = skillOptions(hero, node.effect.slot)[0]!
      expect(upgradeApplies(base.effect, node.effect.stat), `${hero} ${node.id}`).toBe(true)
    }
  })

  test('chaque nœud qui débloque une compétence vise une compétence du catalogue', () => {
    for (const hero of HERO_IDS) {
      for (const node of TALENTS[hero]) {
        if (node.effect.type === 'skill') expect(skillOptions(hero, node.effect.slot)[node.effect.option]).toBeDefined()
      }
    }
  })
})

describe('validateBuild', () => {
  test('le build de base est permis sans aucun point', () => {
    expect(validateBuild('sword', DEFAULT_BUILD, 0)).toEqual({ ok: true, spent: 0 })
  })

  test('les points dépensés ne dépassent pas ceux du niveau : 2 par niveau', () => {
    expect(validateBuild('sword', build(['hp1']), 1)).toEqual({ ok: true, spent: 2 })
    const two = validateBuild('sword', build(['hp1', 'hp2']), 1)
    expect(two).toMatchObject({ ok: false })
    expect((two as { error: string }).error).toContain('4 points dépensés pour 2')
    expect(validateBuild('sword', build(['hp1', 'hp2']), 2)).toEqual({ ok: true, spent: 4 })
  })

  test('un nœud demande ses prérequis', () => {
    const refused = validateBuild('archer', build(['hp2']), 50)
    expect(refused).toMatchObject({ ok: false })
    expect((refused as { error: string }).error).toContain('d\'abord hp1')
    expect(validateBuild('archer', build(['hp2', 'hp1']), 50).ok).toBe(true)
    expect(validateBuild('mage', build(['pow1']), 50).ok).toBe(false)
    expect(validateBuild('mage', build(['cd1', 'pow1']), 50).ok).toBe(true)
  })

  test.each([
    ['talent inconnu', build(['nope'])],
    ['talent d’un autre type', build([3 as unknown as string])],
    ['talent en double', build(['hp1', 'hp1'])],
    ['compétence qui n’existe pas', build([], [1, 0, 0])],
    ['option négative', build([], [-1, 0, 0])],
    ['option décimale', build([], [0.5, 0, 0])],
    ['mauvais nombre d’emplacements', { slots: [0, 0], talents: [] } as unknown as HeroBuild],
    ['talents absents', { slots: [0, 0, 0] } as unknown as HeroBuild],
    ['pas un objet', 'build' as unknown as HeroBuild],
    ['absent', null as unknown as HeroBuild],
  ])('%s : refusé', (_, value) => {
    expect(validateBuild('sword', value, 50).ok).toBe(false)
    expect(checkBuildShape('sword', value).ok).toBe(false)
  })

  test('un talent de l’archer n’existe pas pour l’épéiste s’il n’y est pas défini', () => {
    for (const hero of HERO_IDS) expect(validateBuild(hero, build([...TALENTS[hero].map((n) => n.id), 'inconnu']), 50).ok).toBe(false)
  })
})

describe('compétences débloquées dans l’arbre', () => {
  // Les compétences nouvelles arrivent héros par héros : ici on en ajoute une à la volée pour vérifier la mécanique, puis on la retire.
  const sword = () => ({ options: HERO_SKILLS.sword[1] as unknown as unknown[], talents: TALENTS.sword as unknown as unknown[] })
  afterEach(() => {
    sword().options.length = 1
    sword().talents.length = 11
  })

  test('choisir une compétence qui n’est pas débloquée est refusé ; débloquée, c’est permis', () => {
    sword().options.push({ ...HEROES.sword.skills[1], id: 'bulwark' })
    sword().talents.push({ id: 'unlock-bulwark', cost: SKILL_COST, requires: ['cd2'], effect: { type: 'skill', slot: 1, option: 1 } })
    const chosen = (talents: string[]) => validateBuild('sword', build(talents, [0, 1, 0]), 50)
    expect(chosen([])).toMatchObject({ ok: false })
    expect((chosen([]) as { error: string }).error).toContain('pas débloquée')
    expect(chosen(['unlock-bulwark'])).toMatchObject({ ok: false }) // le prérequis manque
    expect(chosen(['cd2', 'unlock-bulwark'])).toEqual({ ok: true, spent: 6 })
    // Débloquée mais pas choisie : permis aussi (la compétence de base reste équipée).
    expect(validateBuild('sword', build(['cd2', 'unlock-bulwark']), 50).ok).toBe(true)
    expect(applyBuild(HEROES.sword, build(['cd2', 'unlock-bulwark'], [0, 1, 0])).skills[1].id).toBe('bulwark')
  })
})

describe('applyBuild : le héros effectif', () => {
  test('sans talent, exactement le héros de base, et la table de base n’est jamais modifiée', () => {
    for (const hero of HERO_IDS) {
      const before = JSON.stringify(HEROES[hero])
      expect(applyBuild(HEROES[hero], DEFAULT_BUILD)).toEqual(HEROES[hero])
      applyBuild(HEROES[hero], build(TALENTS[hero].map((n) => n.id)))
      expect(JSON.stringify(HEROES[hero])).toBe(before)
    }
  })

  test('points de vie : pourcentage en entiers, qui se cumule', () => {
    expect(applyBuild(HEROES.sword, build(['hp1'])).maxHp).toBe(132)
    expect(applyBuild(HEROES.sword, build(['hp1', 'hp2'])).maxHp).toBe(145)
    expect(applyBuild(HEROES.archer, build(['hp1'])).maxHp).toBe(104)
    expect(applyBuild(HEROES.mage, build(['hp1'])).maxHp).toBe(126)
  })

  test('vitesse : +5 %', () => {
    expect(applyBuild(HEROES.sword, build(['spd1'])).speed).toBe(Math.floor((HEROES.sword.speed * 105) / 100))
    expect(applyBuild(HEROES.archer, build(['spd1'])).speed).toBe(157)
  })

  test('bonus de dégâts : s’additionne', () => {
    expect(applyBuild(HEROES.mage, DEFAULT_BUILD).damagePercent).toBe(0)
    expect(applyBuild(HEROES.mage, build(['dmg1'])).damagePercent).toBe(10)
    expect(applyBuild(HEROES.mage, build(['dmg1', 'dmg2'])).damagePercent).toBe(20)
  })

  test('recharge d’un emplacement : -10 %, sans toucher aux autres', () => {
    const def = applyBuild(HEROES.sword, build(['cd2']))
    expect(def.skills[1].cooldown).toBe(Math.floor((HEROES.sword.skills[1].cooldown * 90) / 100))
    expect(def.skills[0].cooldown).toBe(HEROES.sword.skills[0].cooldown)
    expect(def.skills[2].cooldown).toBe(HEROES.sword.skills[2].cooldown)
  })

  test('puissance d’une compétence selon sa nature : dégâts, durée ou portée', () => {
    const sword = applyBuild(HEROES.sword, build(['cd1', 'pow1', 'cd2', 'pow2', 'cd3', 'pow3']))
    expect(sword.skills[0].damagePercent).toBe(25) // tourbillon : dégâts sur les gardiens
    expect(sword.skills[1].effect).toEqual({ type: 'guard', ticks: Math.floor((45 * 125) / 100) }) // garde : durée
    expect(sword.skills[2].effect).toMatchObject({ type: 'dash', ticks: 7 }) // charge : portée (6 ticks → 7)
    const archer = applyBuild(HEROES.archer, build(['cd1', 'pow1', 'cd2', 'pow2', 'cd3', 'pow3']))
    expect(archer.skills[0].effect).toMatchObject({ type: 'dash', ticks: 5, invuln: 15 }) // roulade : plus loin, invulnérabilité intacte
    expect(archer.skills[1].damagePercent).toBe(25)
    expect(archer.skills[2].effect).toMatchObject({ type: 'disarm', ticks: Math.floor((90 * 125) / 100) })
    const mage = applyBuild(HEROES.mage, build(['cd1', 'pow1', 'cd2', 'pow2', 'cd3', 'pow3']))
    expect(mage.skills[0].damagePercent).toBe(25)
    expect(mage.skills[1].effect).toEqual({ type: 'blink', distance: 5 * UNIT })
    expect(mage.skills[2].effect).toMatchObject({ type: 'barrier', ticks: Math.floor((150 * 125) / 100) })
  })

  test('jamais de valeur décimale ni nulle, avec tous les talents', () => {
    for (const hero of HERO_IDS) {
      const def = applyBuild(HEROES[hero], build(TALENTS[hero].map((n) => n.id)))
      expect(Number.isInteger(def.maxHp) && def.maxHp > 0).toBe(true)
      expect(Number.isInteger(def.speed) && def.speed > 0).toBe(true)
      for (const skill of def.skills) {
        expect(Number.isInteger(skill.cooldown) && skill.cooldown > 0, `${hero} ${skill.id}`).toBe(true)
        for (const value of Object.values(skill.effect)) if (typeof value === 'number') expect(Number.isInteger(value), `${hero} ${skill.id}`).toBe(true)
      }
    }
  })

  test('un build inconnu lève une erreur au lieu de jouer autre chose', () => {
    expect(() => applyBuild(HEROES.sword, build(['nope']))).toThrow(RangeError)
    expect(() => applyBuild(HEROES.sword, build([], [2, 0, 0]))).toThrow(RangeError)
  })
})

describe('le build dans le raid', () => {
  const HALL = ['###############', '#S............#', '#............T#', '###############']
  const hallWithSoldier = ['###############', '#S............#', `#..${GUARDIANS.soldier.char}..........#`, '#............T#', '###############']

  test('le héros commence le raid avec ses points de vie améliorés, et le raid les lit sur `state.def`', () => {
    const base = newRaid(HALL, 1, 'sword').state
    const better = newRaid(HALL, 1, 'sword', build(['hp1', 'hp2'])).state
    expect([base.hero.hp, base.def.maxHp]).toEqual([120, 120])
    expect([better.hero.hp, better.def.maxHp]).toEqual([145, 145])
    expect(better.def.skills[0].id).toBe('whirlwind')
  })

  test('un build vide joue exactement le raid d’avant : même empreinte', () => {
    const a = createRaid(demoRoom(), 5, 'archer')
    const b = createRaid(demoRoom(), 5, 'archer', DEFAULT_BUILD)
    expect(hashState(a)).toBe(hashState(b))
  })

  test('le bonus de dégâts s’ajoute avant le triangle : un coup de plus en plus fort sur un gardien', () => {
    const hit = (talents: string[]) => {
      const { state } = newRaid(hallWithSoldier, 1, 'sword', build(talents))
      const g = state.guardians[0]!
      const before = g.hp
      damageGuardian(state, g, 1)
      return before - g.hp
    }
    expect(hit([])).toBe(10)
    expect(hit(['dmg1'])).toBe(11)
    expect(hit(['dmg1', 'dmg2'])).toBe(12)
    // Le bonus d'une compétence s'ajoute à celui du héros.
    const { state } = newRaid(hallWithSoldier, 1, 'sword', build(['dmg1']))
    const g = state.guardians[0]!
    const before = g.hp
    damageGuardian(state, g, 2, 25)
    expect(before - g.hp).toBe(Math.trunc((2 * 10 * 135) / 100))
  })

  test('canonique et égalité : l’ordre des talents ne compte pas', () => {
    expect(canonicalBuild(build(['hp2', 'hp1']))).toEqual(build(['hp1', 'hp2']))
    expect(buildsEqual(build(['hp2', 'hp1']), build(['hp1', 'hp2']))).toBe(true)
    expect(buildsEqual(build(['hp1']), build(['hp2']))).toBe(false)
    expect(buildsEqual(build([]), DEFAULT_BUILD)).toBe(true)
    expect(isDefaultBuild(DEFAULT_BUILD)).toBe(true)
    expect(isDefaultBuild(build(['hp1']))).toBe(false)
  })

  test('chaque héros garde sa compétence d’origine à chaque emplacement avec n’importe quel talent', () => {
    for (const hero of HERO_IDS as readonly HeroId[]) {
      const def = applyBuild(HEROES[hero], build(TALENTS[hero].map((n) => n.id)))
      expect(def.skills.map((s) => s.id)).toEqual(HEROES[hero].skills.map((s) => s.id))
      expect(SLOTS.every((slot: SlotIndex) => def.skills[slot].id === skillOptions(hero, slot)[0]!.id)).toBe(true)
    }
  })
})
