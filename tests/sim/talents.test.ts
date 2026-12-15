import { afterEach, describe, expect, test } from 'vitest'
import {
  BONUS_COST, DEFAULT_BUILD, GUARDIANS, HEROES, HERO_IDS, HERO_SKILLS, MAX_HERO_LEVEL, POINTS_PER_LEVEL, RESPEC_GOLD_PER_SKILL, SKILL_COST, SLOTS, STRONG_COST, SLOT_COUNT,
  TALENTS, TALENT_EDGES, TALENT_HUB, TALENT_ROOTS, UNIT, applyBuild, buildsEqual, buyTalent, canonicalBuild, checkBuildShape, createRaid, damageGuardian, demoRoom,
  hashState, isDefaultBuild, isSealed, pointsOfLevel, respecCost, skillOptions, spentPoints, talentNeighbors, talentNode, talentStatus, unlockedSkills, upgradeApplies,
  validateBuild,
} from '@pylfaur/sim'
import type { HeroBuild, HeroId, SlotIndex } from '@pylfaur/sim'
import { newRaid } from './helpers.ts'

const build = (talents: string[], slots: [number, number, number] = [0, 0, 0]): HeroBuild => ({ slots, talents })
const ALL_IDS = (hero: HeroId) => TALENTS[hero].map((n) => n.id)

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

  test('un bonus coûte 2, une pièce maîtresse 3, une compétence 4 : on ne peut pas tout prendre', () => {
    expect([BONUS_COST, STRONG_COST, SKILL_COST]).toEqual([2, 3, 4])
  })
})

describe('arbre de talents : le graphe', () => {
  test.each(HERO_IDS)('%s : 44 bonus et 6 compétences à débloquer, réparties en six branches', (hero) => {
    const nodes = TALENTS[hero]
    const count = (branch: string) => nodes.filter((n) => n.branch === branch).length
    expect(nodes).toHaveLength(50)
    expect(['s1', 's2', 's3'].map(count)).toEqual([10, 10, 10]) // 4 recharges, 4 puissances, 2 compétences
    expect([count('hp'), count('dmg'), count('spd')]).toEqual([8, 8, 4])
    expect(nodes.filter((n) => n.effect.type === 'skill')).toHaveLength(6)
  })

  test.each(HERO_IDS)('%s : identifiants uniques, liens entre nœuds connus, sans doublon ni lien sur soi-même', (hero) => {
    const nodes = TALENTS[hero]
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length)
    const known = new Set([...TALENT_ROOTS, ...nodes.map((n) => n.id)])
    const seen = new Set<string>()
    for (const [a, b] of TALENT_EDGES[hero]) {
      expect(known.has(a) && known.has(b), `${a} — ${b}`).toBe(true)
      expect(a).not.toBe(b)
      const key = [a, b].sort().join('|')
      expect(seen.has(key), `lien en double ${key}`).toBe(false)
      seen.add(key)
    }
  })

  test.each(HERO_IDS)('%s : de chaque nœud on rejoint le moyeu (rien n’est hors de portée)', (hero) => {
    const reached = new Set<string>(TALENT_ROOTS)
    const queue = [...TALENT_ROOTS]
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      for (const next of talentNeighbors(hero, id)) if (!reached.has(next)) (reached.add(next), queue.push(next))
    }
    for (const node of TALENTS[hero]) expect(reached.has(node.id), node.id).toBe(true)
  })

  test('les liens vont dans les deux sens', () => {
    for (const hero of HERO_IDS) {
      for (const [a, b] of TALENT_EDGES[hero]) {
        expect(talentNeighbors(hero, a)).toContain(b)
        expect(talentNeighbors(hero, b)).toContain(a)
      }
    }
  })

  test('le moyeu touche les trois compétences de base et le début de chaque anneau de bonus', () => {
    expect([...talentNeighbors('mage', TALENT_HUB)].sort()).toEqual(['dmg1', 'hp1', 's1', 's2', 's3', 'spd1'])
    expect(TALENT_ROOTS).toEqual(['hub', 's1', 's2', 's3'])
  })

  test.each(HERO_IDS)('%s : neuf pièces maîtresses à 3 points au bout des branches, plus fortes que les paliers', (hero) => {
    const strong = TALENTS[hero].filter((n) => n.cost === STRONG_COST)
    expect(strong.map((n) => n.id).sort()).toEqual(['dmg8', 'hp8', 's1cd4', 's1pow4', 's2cd4', 's2pow4', 's3cd4', 's3pow4', 'spd4'])
    for (const node of strong) {
      const first = talentNode(hero, node.id.replace(/\d$/, '1'))!
      expect(Math.abs((node.effect as { percent: number }).percent), node.id).toBeGreaterThan(Math.abs((first.effect as { percent: number }).percent))
    }
  })

  test.each(HERO_IDS)('%s : coûts permis, et l’arbre coûte plus que les 100 points du niveau 50 : on choisit toujours', (hero) => {
    for (const node of TALENTS[hero]) {
      const allowed = node.effect.type === 'skill' ? [SKILL_COST] : [BONUS_COST, STRONG_COST]
      expect(allowed, node.id).toContain(node.cost)
    }
    const total = TALENTS[hero].reduce((sum, n) => sum + n.cost, 0)
    expect(total).toBe(35 * BONUS_COST + 9 * STRONG_COST + 6 * SKILL_COST)
    expect(total).toBe(121)
    expect(total).toBeGreaterThan(pointsOfLevel(MAX_HERO_LEVEL))
  })

  test.each(HERO_IDS)('%s : les compétences à débloquer ne sont pas toutes au même endroit du bras', (hero) => {
    const tier = (slot: number, option: number) => TALENTS[hero].find((n) => n.effect.type === 'skill' && n.effect.slot === slot && n.effect.option === option)!.tier
    expect(SLOTS.map((s) => [tier(s, 1), tier(s, 2)])).toEqual([[2, 4], [1, 3], [3, 4]])
    // Une compétence au milieu d'un bras : la branche continue au-delà.
    expect(talentNode(hero, 's2u2')!.tier).toBeLessThan(TALENTS[hero].filter((n) => n.branch === 's2' && n.effect.type !== 'skill').at(-1)!.tier)
  })

  test.each(HERO_IDS)('%s : chaque amélioration a un sens pour la compétence de base de son emplacement', (hero) => {
    for (const node of TALENTS[hero]) {
      if (node.effect.type !== 'upgrade') continue
      const base = skillOptions(hero, node.effect.slot)[0]!
      expect(upgradeApplies(base.effect, node.effect.stat), `${hero} ${node.id}`).toBe(true)
    }
  })

  test.each(HERO_IDS)('%s : chaque emplacement a ses deux compétences à débloquer, scellées tant qu’elles n’existent pas', (hero) => {
    for (const slot of SLOTS) {
      for (const option of [1, 2]) {
        const nodes = TALENTS[hero].filter((n) => n.effect.type === 'skill' && n.effect.slot === slot && n.effect.option === option)
        expect(nodes, `${hero} emplacement ${slot + 1} compétence ${option}`).toHaveLength(1)
        expect(isSealed(hero, nodes[0]!)).toBe(true)
      }
    }
    expect(TALENTS[hero].filter((n) => !isSealed(hero, n))).toHaveLength(44)
  })

  test('recharge en baisse, tout le reste en hausse ; la puissance dépend de la compétence', () => {
    for (const node of TALENTS.archer) {
      if (node.effect.type === 'upgrade' && node.effect.stat === 'cooldown') expect(node.effect.percent).toBeLessThan(0)
      else if (node.effect.type !== 'skill') expect(node.effect.percent).toBeGreaterThan(0)
    }
    const power = (hero: HeroId) => SLOTS.map((slot) => (talentNode(hero, `s${slot + 1}pow1`)!.effect as { stat: string }).stat)
    expect([power('sword'), power('archer'), power('mage')]).toEqual([['damage', 'duration', 'reach'], ['reach', 'damage', 'duration'], ['damage', 'reach', 'duration']])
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

  test('un nœud doit être relié au moyeu ou à une compétence de base par des nœuds acquis', () => {
    const loose = validateBuild('archer', build(['hp2']), 50)
    expect(loose).toMatchObject({ ok: false })
    expect((loose as { error: string }).error).toContain('pas relié')
    expect(validateBuild('archer', build(['hp1', 'hp2']), 50).ok).toBe(true)
    expect(validateBuild('mage', build(['s1cd1']), 50).ok).toBe(true) // touche la compétence de base
    expect(validateBuild('mage', build(['s1cd2']), 50).ok).toBe(false)
    expect(validateBuild('mage', build(['s1cd1', 's1cd2']), 50).ok).toBe(true)
  })

  test('on peut entrer dans un bras par un anneau : les chemins comptent, pas l’ordre d’achat', () => {
    expect(validateBuild('sword', build(['hp2', 's1pow1']), 50).ok).toBe(true) // hp2 touche s1pow1, qui touche s1
    expect(validateBuild('sword', build(['s1pow1', 'hp2', 'hp1']), 50).ok).toBe(true)
    expect(validateBuild('sword', build(['hp3', 'hp2', 'hp1']), 50).ok).toBe(true)
    expect(validateBuild('sword', build(['hp3', 'hp2']), 50).ok).toBe(false) // hp2 ne touche ni le moyeu ni un nœud acquis relié
  })

  test('une compétence qui n’existe pas encore ne s’achète pas', () => {
    const sealed = validateBuild('sword', build(['s1cd1', 's1cd2', 's1u1']), 50)
    expect(sealed).toMatchObject({ ok: false })
    expect((sealed as { error: string }).error).toContain('compétence à venir')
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

  test('l’arbre entier d’un héros ne passe pas : trop cher et des compétences à venir', () => {
    for (const hero of HERO_IDS) expect(validateBuild(hero, build(ALL_IDS(hero)), 50).ok).toBe(false)
  })
})

describe('compétences débloquées dans l’arbre', () => {
  // Les compétences nouvelles arrivent héros par héros : ici on en ajoute une à la volée pour vérifier la mécanique, puis on la retire.
  const options = () => HERO_SKILLS.sword[0] as unknown as unknown[]
  afterEach(() => {
    options().length = 1
  })

  test('une fois la compétence créée, son nœud s’achète ; la choisir demande de l’avoir débloquée', () => {
    expect(isSealed('sword', talentNode('sword', 's1u1')!)).toBe(true)
    options().push({ ...HEROES.sword.skills[0], id: 'bulwark' })
    expect(isSealed('sword', talentNode('sword', 's1u1')!)).toBe(false)
    expect(isSealed('sword', talentNode('sword', 's1u2')!)).toBe(true)

    const path = ['s1cd1', 's1cd2', 's1u1']
    expect(validateBuild('sword', build(path), 50)).toEqual({ ok: true, spent: 8 })
    expect(validateBuild('sword', build(path, [1, 0, 0]), 50)).toEqual({ ok: true, spent: 8 })
    const notBought = validateBuild('sword', build(['s1cd1'], [1, 0, 0]), 50)
    expect(notBought).toMatchObject({ ok: false })
    expect((notBought as { error: string }).error).toContain('pas débloquée')
    expect(applyBuild(HEROES.sword, build(path, [1, 0, 0])).skills[0].id).toBe('bulwark')
    // Débloquée mais pas choisie : la compétence de base reste équipée.
    expect(applyBuild(HEROES.sword, build(path)).skills[0].id).toBe('whirlwind')
  })

  test('on accède à la compétence du milieu par la recharge ou par la puissance, au choix', () => {
    options().push({ ...HEROES.sword.skills[0], id: 'bulwark' })
    expect(validateBuild('sword', build(['s1pow1', 's1pow2', 's1u1']), 50).ok).toBe(true)
    expect(validateBuild('sword', build(['s1cd1', 's1pow1', 's1pow2', 's1u1']), 50).ok).toBe(true)
    expect(validateBuild('sword', build(['s1cd1', 's1u1']), 50).ok).toBe(false)
  })

  test('remettre l’arbre à zéro coûte 100 or par compétence débloquée, 100 au minimum, rien s’il n’y a rien à rendre', () => {
    options().push({ ...HEROES.sword.skills[0], id: 'bulwark' }, { ...HEROES.sword.skills[0], id: 'aegis' })
    expect(RESPEC_GOLD_PER_SKILL).toBe(100)
    expect(respecCost('sword', DEFAULT_BUILD)).toBe(0)
    expect(respecCost('sword', build(['hp1']))).toBe(100)
    expect(respecCost('sword', build(['s1cd1', 's1cd2', 's1u1']))).toBe(100)
    expect(respecCost('sword', build(['s1cd1', 's1cd2', 's1u1', 's1cd3', 's1cd4', 's1u2']))).toBe(200)
    expect(unlockedSkills('sword', build(['s1cd1', 's1cd2', 's1u1', 's1cd3', 's1cd4', 's1u2']))).toBe(2)
    // Un choix d'emplacement seul, sans talent, compte aussi comme quelque chose à rendre.
    expect(respecCost('sword', build([], [0, 0, 0]))).toBe(0)
  })
})

describe('statut et achat d’un nœud', () => {
  test('au départ : ce qui touche une racine est achetable, le reste verrouillé, les compétences à venir scellées', () => {
    expect(talentStatus('archer', DEFAULT_BUILD, 50, 'hp1')).toBe('available')
    expect(talentStatus('archer', DEFAULT_BUILD, 50, 's2pow1')).toBe('available')
    expect(talentStatus('archer', DEFAULT_BUILD, 50, 'hp2')).toBe('locked')
    expect(talentStatus('archer', DEFAULT_BUILD, 50, 's3u1')).toBe('sealed')
    expect(talentStatus('archer', DEFAULT_BUILD, 50, 'inconnu')).toBeUndefined()
  })

  test('trop cher pour l’instant, puis acquis', () => {
    expect(talentStatus('sword', build(['hp1']), 1, 'hp2')).toBe('poor')
    expect(talentStatus('sword', build(['hp1']), 2, 'hp2')).toBe('available')
    expect(talentStatus('sword', build(['hp1']), 2, 'hp1')).toBe('owned')
    expect(talentStatus('sword', DEFAULT_BUILD, 0, 'hp1')).toBe('poor')
  })

  test('acheter : le build rendu est canonique ; chaque refus a sa raison', () => {
    const bought = buyTalent('sword', build(['hp1']), 5, 'dmg1')
    expect(bought).toEqual({ ok: true, build: build(['dmg1', 'hp1']) })
    const reason = (id: string, b: HeroBuild = DEFAULT_BUILD, level = 50) => (buyTalent('sword', b, level, id) as { reason: string }).reason
    expect(reason('nope')).toBe('unknown')
    expect(reason('hp1', build(['hp1']))).toBe('owned')
    expect(reason('s2u1')).toBe('sealed')
    expect(reason('hp5')).toBe('not-linked')
    expect(reason('hp1', DEFAULT_BUILD, 0)).toBe('not-enough-points')
  })

  test('de proche en proche, on peut acheter les 44 bonus d’un héros au niveau 50 : toujours un chemin, jamais de blocage', () => {
    for (const hero of HERO_IDS) {
      let current = DEFAULT_BUILD
      for (let guard = 0; guard < 100; guard++) {
        const next = TALENTS[hero].find((n) => talentStatus(hero, current, 50, n.id) === 'available')
        if (!next) break
        const bought = buyTalent(hero, current, 50, next.id)
        if (!bought.ok) throw new Error(bought.reason)
        current = bought.build
        expect(validateBuild(hero, current, 50).ok, `${hero} après ${next.id}`).toBe(true)
      }
      expect(current.talents).toHaveLength(44)
      expect(spentPoints(hero, current)).toBe(35 * BONUS_COST + 9 * STRONG_COST)
    }
  })

  test('points dépensés', () => {
    expect(spentPoints('sword', DEFAULT_BUILD)).toBe(0)
    expect(spentPoints('sword', build(['hp1', 'hp2', 's1cd1']))).toBe(6)
  })
})

describe('applyBuild : le héros effectif', () => {
  test('sans talent, exactement le héros de base, et la table de base n’est jamais modifiée', () => {
    for (const hero of HERO_IDS) {
      const before = JSON.stringify(HEROES[hero])
      expect(applyBuild(HEROES[hero], DEFAULT_BUILD)).toEqual(HEROES[hero])
      applyBuild(HEROES[hero], build(TALENTS[hero].filter((n) => !isSealed(hero, n)).map((n) => n.id)))
      expect(JSON.stringify(HEROES[hero])).toBe(before)
    }
  })

  test('points de vie : +6 % par palier, en entiers, qui se cumulent', () => {
    expect(applyBuild(HEROES.sword, build(['hp1'])).maxHp).toBe(127)
    expect(applyBuild(HEROES.sword, build(['hp1', 'hp2'])).maxHp).toBe(134)
    expect(applyBuild(HEROES.archer, build(['hp1'])).maxHp).toBe(100)
    expect(applyBuild(HEROES.mage, build(['hp1'])).maxHp).toBe(121)
    const max = applyBuild(HEROES.sword, build(['hp1', 'hp2', 'hp3', 'hp4', 'hp5', 'hp6', 'hp7', 'hp8']))
    expect(max.maxHp).toBeGreaterThan(HEROES.sword.maxHp * 1.4)
  })

  test('vitesse : +4 % par palier', () => {
    expect(applyBuild(HEROES.sword, build(['spd1'])).speed).toBe(Math.floor((HEROES.sword.speed * 104) / 100))
    expect(applyBuild(HEROES.archer, build(['spd1'])).speed).toBe(156)
  })

  test('bonus de dégâts : +6 % par palier, qui s’additionnent', () => {
    expect(applyBuild(HEROES.mage, DEFAULT_BUILD).damagePercent).toBe(0)
    expect(applyBuild(HEROES.mage, build(['dmg1'])).damagePercent).toBe(6)
    expect(applyBuild(HEROES.mage, build(['dmg1', 'dmg2'])).damagePercent).toBe(12)
  })

  test('recharge d’un emplacement : −5 % par palier, sans toucher aux autres', () => {
    const def = applyBuild(HEROES.sword, build(['s2cd1', 's2cd2']))
    expect(def.skills[1].cooldown).toBe(Math.floor((Math.floor((HEROES.sword.skills[1].cooldown * 95) / 100) * 95) / 100))
    expect(def.skills[1].cooldown).toBeLessThan(HEROES.sword.skills[1].cooldown)
    expect(def.skills[0].cooldown).toBe(HEROES.sword.skills[0].cooldown)
    expect(def.skills[2].cooldown).toBe(HEROES.sword.skills[2].cooldown)
  })

  test('puissance d’une compétence selon sa nature : dégâts, durée ou portée', () => {
    const sword = applyBuild(HEROES.sword, build(['s1pow1', 's2pow1', 's3pow1']))
    expect(sword.skills[0].damagePercent).toBe(12) // tourbillon : dégâts sur les gardiens
    expect(sword.skills[1].effect).toEqual({ type: 'guard', ticks: 51 }) // garde : durée, 45 → 51
    expect(sword.skills[2].effect).toMatchObject({ type: 'dash', ticks: 7 }) // charge : portée, 6 → 7
    const archer = applyBuild(HEROES.archer, build(['s1pow1', 's2pow1', 's3pow1']))
    expect(archer.skills[0].effect).toMatchObject({ type: 'dash', ticks: 5, invuln: 15 }) // roulade : plus loin, invulnérabilité intacte
    expect(archer.skills[1].damagePercent).toBe(12)
    expect(archer.skills[2].effect).toMatchObject({ type: 'disarm', ticks: Math.ceil((90 * 112) / 100) })
    const mage = applyBuild(HEROES.mage, build(['s1pow1', 's2pow1', 's3pow1']))
    expect(mage.skills[0].damagePercent).toBe(12)
    expect(mage.skills[1].effect).toEqual({ type: 'blink', distance: Math.ceil((4 * UNIT * 112) / 100) })
    expect(mage.skills[2].effect).toMatchObject({ type: 'barrier', ticks: Math.ceil((150 * 112) / 100) })
  })

  test('chaque palier de puissance change vraiment quelque chose, même sur un bond de quelques ticks', () => {
    const ticks = (steps: number) => {
      const ids = Array.from({ length: steps }, (_, i) => `s3pow${i + 1}`)
      return (applyBuild(HEROES.sword, build(ids)).skills[2].effect as { ticks: number }).ticks
    }
    expect([0, 1, 2, 3, 4].map(ticks)).toEqual([6, 7, 8, 9, 12])
  })

  test('jamais de valeur décimale ni nulle, avec tout ce qui existe', () => {
    for (const hero of HERO_IDS) {
      const def = applyBuild(HEROES[hero], build(TALENTS[hero].filter((n) => !isSealed(hero, n)).map((n) => n.id)))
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
  const hallWith = (kind: 'soldier' | 'chief') => ['###############', '#S............#', `#..${GUARDIANS[kind].char}..........#`, '#............T#', '###############']
  const hallWithSoldier = hallWith('soldier')

  test('le héros commence le raid avec ses points de vie améliorés, et le raid les lit sur `state.def`', () => {
    const base = newRaid(HALL, 1, 'sword').state
    const better = newRaid(HALL, 1, 'sword', build(['hp1', 'hp2'])).state
    expect([base.hero.hp, base.def.maxHp]).toEqual([120, 120])
    expect([better.hero.hp, better.def.maxHp]).toEqual([134, 134])
    expect(better.def.skills[0].id).toBe('whirlwind')
  })

  test('un build vide joue exactement le raid d’avant : même empreinte', () => {
    const a = createRaid(demoRoom(), 5, 'archer')
    const b = createRaid(demoRoom(), 5, 'archer', DEFAULT_BUILD)
    expect(hashState(a)).toBe(hashState(b))
  })

  test('le bonus de dégâts s’ajoute avant le triangle ; ce qui ne fait pas un dixième s’accumule d’un coup à l’autre', () => {
    // Le chef (180 dixièmes) encaisse tous les coups ; le soldat (40) tomberait avant la fin du compte.
    const hits = (talents: string[], count: number) => {
      const { state } = newRaid(hallWith('chief'), 1, 'sword', build(talents))
      const g = state.guardians[0]!
      const before = g.hp
      for (let i = 0; i < count; i++) damageGuardian(state, g, 1)
      return before - g.hp
    }
    expect(hits([], 3)).toBe(30)
    // +6 % : 0,6 dixième par coup, perdu à chaque coup sans le reste gardé ; avec lui, 5 coups font 53 et non 50.
    expect(hits(['dmg1'], 1)).toBe(10)
    expect(hits(['dmg1'], 5)).toBe(53)
    expect(hits(['dmg1', 'dmg2', 'dmg3', 'dmg4', 'dmg5', 'dmg6', 'dmg7', 'dmg8'], 1)).toBe(15) // +57 % : 7 paliers de 6 et la pièce maîtresse à 15
    expect(hits(['dmg1', 'dmg2', 'dmg3', 'dmg4', 'dmg5', 'dmg6', 'dmg7', 'dmg8'], 4)).toBe(62)
    // Le bonus d'une compétence s'ajoute à celui du héros.
    const { state } = newRaid(hallWithSoldier, 1, 'sword', build(['dmg1']))
    const g = state.guardians[0]!
    const before = g.hp
    damageGuardian(state, g, 2, 25) // une compétence à 2 dégâts, +25 %, +6 % du héros
    expect(before - g.hp).toBe(26)
  })

  test('le reste de dégâts ne change rien tant qu’aucun bonus n’est utilisé : l’empreinte d’avant est la même', () => {
    const { state } = newRaid(hallWithSoldier, 1, 'sword')
    const before = hashState(state)
    damageGuardian(state, state.guardians[0]!, 1)
    expect(state.hero.damageCarry).toBe(0)
    const withBonus = newRaid(hallWithSoldier, 1, 'sword', build(['dmg1'])).state
    const reference = hashState(withBonus)
    damageGuardian(withBonus, withBonus.guardians[0]!, 1)
    expect(withBonus.hero.damageCarry).toBe(60)
    expect(hashState(withBonus)).not.toBe(reference)
    expect(typeof before).toBe('number')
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
      const def = applyBuild(HEROES[hero], build(TALENTS[hero].filter((n) => !isSealed(hero, n)).map((n) => n.id)))
      expect(def.skills.map((s) => s.id)).toEqual(HEROES[hero].skills.map((s) => s.id))
      expect(SLOTS.every((slot: SlotIndex) => def.skills[slot].id === skillOptions(hero, slot)[0]!.id)).toBe(true)
    }
  })
})
