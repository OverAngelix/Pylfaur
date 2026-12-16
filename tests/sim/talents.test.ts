import { afterEach, describe, expect, test } from 'vitest'
import {
  BONUS_COST, DEFAULT_BUILD, GUARDIANS, HEROES, HERO_IDS, HERO_SKILLS, KEY_COST, MAX_HERO_LEVEL, POINTS_PER_LEVEL, RESPEC_GOLD_PER_SKILL, SKILL_COST, SLOTS, STRONG_COST,
  SLOT_COUNT, TALENTS, TALENT_EDGES, TALENT_HUB, TALENT_ROOTS, applyBuild, buildsEqual, buyTalent, canonicalBuild, checkBuildShape, createRaid, damageGuardian,
  demoRoom, hashState, hurtHero, isDefaultBuild, isSealed, pointsOfLevel, respecCost, skillModApplies, skillOptions, spentPoints, talentNeighbors, talentNode, talentStatus,
  unlockedSkills, validateBuild, REFUND_GOLD_PER_POINT, refundCostOf, refundTalent,
} from '@pylfaur/sim'
import type { HeroBuild, HeroId, SlotIndex } from '@pylfaur/sim'
import { newRaid } from './helpers.ts'

const build = (talents: string[], slots: [number, number, number] = [0, 0, 0]): HeroBuild => ({ slots, talents })
const HEROES_LIST = HERO_IDS as readonly HeroId[]

describe('catalogue des compétences', () => {
  test('trois emplacements par héros ; la compétence de base de chacun est celle d’aujourd’hui, à la même place', () => {
    expect(SLOT_COUNT).toBe(3)
    for (const hero of HEROES_LIST) {
      for (const slot of SLOTS) {
        const options = skillOptions(hero, slot)
        expect(options[0]).toBe(HEROES[hero].skills[slot])
        expect(options.length).toBeGreaterThanOrEqual(1)
      }
    }
  })

  test('chaque compétence de base garde son identifiant : les anciens replays désignent les mêmes', () => {
    expect(HEROES.sword.skills.map((s) => s.id)).toEqual(['whirlwind', 'guard', 'charge'])
    expect(HEROES.archer.skills.map((s) => s.id)).toEqual(['roll', 'volley', 'disarm'])
    expect(HEROES.mage.skills.map((s) => s.id)).toEqual(['fireball', 'blink', 'barrier'])
  })
})

describe('points', () => {
  test('4 points par niveau, jusqu’au niveau 50', () => {
    expect(POINTS_PER_LEVEL).toBe(4)
    expect([pointsOfLevel(0), pointsOfLevel(1), pointsOfLevel(10)]).toEqual([0, 4, 40])
    expect(pointsOfLevel(MAX_HERO_LEVEL)).toBe(200)
    expect(pointsOfLevel(MAX_HERO_LEVEL + 20)).toBe(200)
    expect(pointsOfLevel(-3)).toBe(0)
  })

  test('un petit bonus coûte 2, un notable 3, une clé de voûte 4, une compétence 4', () => {
    expect([BONUS_COST, STRONG_COST, KEY_COST, SKILL_COST]).toEqual([2, 3, 4, 4])
    for (const hero of HEROES_LIST) {
      for (const node of TALENTS[hero]) {
        expect(node.cost, node.id).toBe(node.kind === 'small' ? 2 : node.kind === 'notable' ? 3 : 4)
      }
    }
  })
})

describe('arbre de talents : le graphe', () => {
  test.each(HEROES_LIST)('%s : 117 nœuds (57 petits, 33 notables, 21 clés de voûte, 6 compétences) pour 321 points', (hero) => {
    const nodes = TALENTS[hero]
    const count = (kind: string) => nodes.filter((n) => n.kind === kind).length
    expect([nodes.length, count('small'), count('notable'), count('key'), count('skill')]).toEqual([117, 57, 33, 21, 6])
    expect(nodes.reduce((sum, n) => sum + n.cost, 0)).toBe(321)
  })

  test.each(HEROES_LIST)('%s : l’arbre coûte plus que les 200 points du niveau 50 : on choisit toujours', (hero) => {
    expect(TALENTS[hero].reduce((sum, n) => sum + n.cost, 0)).toBeGreaterThan(pointsOfLevel(MAX_HERO_LEVEL))
  })

  test.each(HEROES_LIST)('%s : identifiants uniques, parents et liens connus, aucun lien sur soi-même ni en double', (hero) => {
    const ids = new Set([...TALENT_ROOTS, ...TALENTS[hero].map((n) => n.id)])
    expect(ids.size).toBe(TALENT_ROOTS.length + TALENTS[hero].length)
    for (const node of TALENTS[hero]) expect(ids.has(node.parent), `${node.id} → ${node.parent}`).toBe(true)
    const seen = new Set<string>()
    for (const [a, b] of TALENT_EDGES[hero]) {
      expect(ids.has(a) && ids.has(b), `${a}-${b}`).toBe(true)
      expect(a).not.toBe(b)
      const key = [a, b].sort().join('|')
      expect(seen.has(key), key).toBe(false)
      seen.add(key)
    }
  })

  test.each(HEROES_LIST)('%s : les parents précèdent leurs enfants (ordre de la disposition) et chaque nœud rejoint le moyeu', (hero) => {
    const before = new Set<string>(TALENT_ROOTS)
    for (const node of TALENTS[hero]) {
      expect(before.has(node.parent), `${node.id} avant son parent ${node.parent}`).toBe(true)
      before.add(node.id)
    }
    const reached = new Set<string>([TALENT_HUB])
    const queue = [TALENT_HUB]
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      for (const next of talentNeighbors(hero, id)) if (!reached.has(next)) { reached.add(next); queue.push(next) }
    }
    expect(reached.size).toBe(before.size)
  })

  test('les liens vont dans les deux sens, et le moyeu touche les trois compétences de base', () => {
    for (const hero of HEROES_LIST) {
      for (const [a, b] of TALENT_EDGES[hero]) {
        expect(talentNeighbors(hero, a)).toContain(b)
        expect(talentNeighbors(hero, b)).toContain(a)
      }
      expect([...talentNeighbors(hero, TALENT_HUB)].sort()).toEqual(['s1', 's2', 's3'])
    }
  })

  test.each(HEROES_LIST)('%s : chaque compétence a deux clés de voûte, et les bonus généraux trois ; les clés coûtent 4 points', (hero) => {
    const keys = TALENTS[hero].filter((n) => n.kind === 'key')
    const per = new Map<string, number>()
    for (const key of keys) per.set(key.skill, (per.get(key.skill) ?? 0) + 1)
    expect(per.get('gen')).toBe(3)
    expect([...per].filter(([skill]) => skill !== 'gen').every(([, n]) => n === 2)).toBe(true)
    expect(per.size).toBe(10)
    expect(keys.every((k) => k.cost === KEY_COST)).toBe(true)
  })

  test.each(HEROES_LIST)('%s : deux compétences à débloquer par emplacement, accrochées à des profondeurs différentes', (hero) => {
    const unlocks = TALENTS[hero].filter((n) => n.unlock)
    expect(unlocks.map((n) => [n.unlock!.slot, n.unlock!.option])).toEqual(expect.arrayContaining([[0, 1], [0, 2], [1, 1], [1, 2], [2, 1], [2, 2]]))
    expect(unlocks).toHaveLength(6)
    const depth = (id: string): number => (TALENT_ROOTS.includes(id) ? 0 : 1 + depth(talentNode(hero, id)!.parent))
    for (const slot of SLOTS) {
      const [first, second] = unlocks.filter((n) => n.unlock!.slot === slot).sort((a, b) => a.unlock!.option - b.unlock!.option)
      expect(depth(first!.id)).not.toBe(depth(second!.id))
    }
  })

  test('chaque nœud a un nom, un texte, et ses modificateurs sont bien formés', () => {
    for (const hero of HEROES_LIST) {
      for (const node of TALENTS[hero]) {
        expect(node.name, node.id).not.toBe('')
        expect(node.text, node.id).not.toBe('')
        for (const mod of node.mods) {
          if (mod.type === 'hero') expect(Number.isInteger(mod.percent), node.id).toBe(true)
          else expect((mod.percent === undefined) !== (mod.add === undefined), node.id).toBe(true)
        }
      }
    }
  })
})

describe('nœuds scellés', () => {
  test('un nœud sans effet géré est scellé ; un nœud dont l’effet existe ne l’est pas', () => {
    expect(isSealed('sword', talentNode('sword', 'whirlwind.s1')!)).toBe(true)
    expect(isSealed('sword', talentNode('sword', 'whirlwind.p1')!)).toBe(false)
    expect(isSealed('sword', talentNode('sword', 'g0L0')!)).toBe(false)
  })

  test('une compétence qui n’existe pas encore est scellée, et les nœuds de sa grappe aussi', () => {
    expect(isSealed('sword', talentNode('sword', 'quake')!)).toBe(true)
    expect(isSealed('sword', talentNode('sword', 'quake.cd')!)).toBe(true)
    expect(isSealed('mage', talentNode('mage', 'frostnova.p1')!)).toBe(true)
  })

  test('un effet qui n’a pas de sens pour la compétence scelle aussi son nœud', () => {
    expect(skillModApplies(HEROES.archer.skills[0].effect, { param: 'root' })).toBe(false)
    expect(skillModApplies(HEROES.archer.skills[1].effect, { param: 'root' })).toBe(true)
    expect(skillModApplies(HEROES.sword.skills[1].effect, { param: 'invuln' })).toBe(false)
  })

  test('les soins et les statuts, qui n’existent pas encore, scellent leurs bonus généraux', () => {
    expect(isSealed('sword', talentNode('sword', 'g2L0')!)).toBe(true)
    expect(isSealed('mage', talentNode('mage', 'g2R0')!)).toBe(true)
  })

  test.each(['sword', 'mage'] as const)('%s : une part de l’arbre est déjà jouable, tout le reste attend sa compétence', (hero) => {
    const open = TALENTS[hero].filter((n) => !isSealed(hero, n))
    expect(open.length).toBeGreaterThan(20)
    expect(open.length).toBeLessThan(TALENTS[hero].length)
  })

  test('l’arbre de l’archer est entièrement ouvert, et chaque nœud s’atteint depuis le centre', () => {
    expect(TALENTS.archer.filter((n) => isSealed('archer', n)).map((n) => n.id)).toEqual([])
    const owned = new Set<string>(TALENT_ROOTS)
    for (let progress = true; progress; ) {
      progress = false
      for (const node of TALENTS.archer) {
        if (owned.has(node.id) || !talentNeighbors('archer', node.id).some((next) => owned.has(next))) continue
        owned.add(node.id)
        progress = true
      }
    }
    expect(owned.size).toBe(TALENT_ROOTS.length + TALENTS.archer.length)
  })
})

describe('validateBuild', () => {
  test('le build de base est permis sans aucun point', () => {
    for (const hero of HEROES_LIST) expect(validateBuild(hero, DEFAULT_BUILD, 1)).toEqual({ ok: true, spent: 0 })
  })

  test('les points dépensés ne dépassent pas ceux du niveau : 4 par niveau', () => {
    const talents = ['whirlwind.cd', 'whirlwind.p1', 'whirlwind.nA']
    expect(validateBuild('sword', build(talents), 2)).toMatchObject({ ok: true, spent: 7 })
    const poor = validateBuild('sword', build(talents), 1)
    expect(poor).toMatchObject({ ok: false })
    expect((poor as { error: string }).error).toContain('7 points dépensés pour 4')
  })

  test('un nœud doit être relié à une compétence de base par des nœuds acquis', () => {
    expect(validateBuild('sword', build(['whirlwind.cd']), 50).ok).toBe(true)
    expect(validateBuild('sword', build(['whirlwind.cd', 'whirlwind.p1']), 50).ok).toBe(true)
    const loose = validateBuild('sword', build(['whirlwind.p1']), 50)
    expect(loose).toMatchObject({ ok: false })
    expect((loose as { error: string }).error).toContain('pas relié')
    expect(validateBuild('sword', build(['whirlwind.cd', 'whirlwind.nA']), 50).ok).toBe(false)
  })

  test('on passe d’un bras à l’autre par les échelles de bonus généraux : les chemins comptent, pas l’ordre d’achat', () => {
    // g0R2 (bras 1) touche g1L2 (bras 2) : on peut y arriver depuis l'un ou l'autre côté.
    expect(talentNeighbors('sword', 'g0R2')).toContain('g1L2')
    expect(validateBuild('sword', build(['g0R0', 'g0R1', 'g0R2', 'g1L2']), 50).ok).toBe(true)
    expect(validateBuild('sword', build(['g1L2']), 50).ok).toBe(false)
    expect(validateBuild('sword', build(['g1L0', 'g1L1', 'g1L2']), 50).ok).toBe(true)
    expect(validateBuild('sword', build(['g1L2', 'g1L1', 'g1L0']), 50).ok).toBe(true)
  })

  test('un nœud scellé ne s’achète pas', () => {
    const refused = validateBuild('sword', build(['whirlwind.cd', 'whirlwind.p1', 'whirlwind.nA', 'quake']), 50)
    expect(refused).toMatchObject({ ok: false })
    expect((refused as { error: string }).error).toContain('pas encore disponible')
  })

  test.each([
    ['pas un objet', 3],
    ['talents inconnus', build(['nimporte'])],
    ['talent en double', build(['g0L0', 'g0L0'])],
    ['emplacement inconnu', build([], [4, 0, 0])],
    ['trois emplacements exactement', { slots: [0, 0], talents: [] }],
    ['compétence pas débloquée', build([], [1, 0, 0])],
  ])('refusé : %s', (_name, value) => {
    expect(validateBuild('sword', value, 50).ok).toBe(false)
  })

  test('l’arbre entier d’un héros ne passe pas : trop cher et des nœuds scellés', () => {
    for (const hero of HEROES_LIST) expect(validateBuild(hero, build(TALENTS[hero].map((n) => n.id)), 50).ok).toBe(false)
  })
})

describe('compétences débloquées dans l’arbre', () => {
  // Les compétences nouvelles arrivent héros par héros : ici on en ajoute une à la volée pour vérifier la mécanique, puis on la retire.
  const options = () => HERO_SKILLS.sword[0] as unknown as unknown[]
  afterEach(() => {
    options().length = 1
  })
  const path = ['whirlwind.cd', 'whirlwind.p1', 'whirlwind.nA', 'quake']

  test('une fois la compétence créée, son nœud s’achète ; la choisir demande de l’avoir débloquée', () => {
    expect(isSealed('sword', talentNode('sword', 'quake')!)).toBe(true)
    options().push({ ...HEROES.sword.skills[0], id: 'quake' })
    expect(isSealed('sword', talentNode('sword', 'quake')!)).toBe(false)
    expect(isSealed('sword', talentNode('sword', 'deathblow')!)).toBe(true)

    expect(validateBuild('sword', build(path), 50)).toEqual({ ok: true, spent: 11 })
    expect(validateBuild('sword', build(path, [1, 0, 0]), 50)).toEqual({ ok: true, spent: 11 })
    const notBought = validateBuild('sword', build(['whirlwind.cd'], [1, 0, 0]), 50)
    expect(notBought).toMatchObject({ ok: false })
    expect((notBought as { error: string }).error).toContain('pas débloquée')
    expect(applyBuild(HEROES.sword, build(path, [1, 0, 0])).skills[0].id).toBe('quake')
    // Débloquée mais pas choisie : la compétence de base reste équipée.
    expect(applyBuild(HEROES.sword, build(path)).skills[0].id).toBe('whirlwind')
  })

  test('les bonus d’une compétence ne comptent que si elle est équipée : les autres dorment', () => {
    options().push({ ...HEROES.sword.skills[0], id: 'quake' })
    const talents = [...path, 'whirlwind.cd']
    const uniq = [...new Set(talents)]
    const base = applyBuild(HEROES.sword, build(uniq)).skills[0]
    expect(base.id).toBe('whirlwind')
    expect(base.cooldown).toBeLessThan(HEROES.sword.skills[0].cooldown)
    expect(base.damagePercent).toBe(42)
    const swapped = applyBuild(HEROES.sword, build(uniq, [1, 0, 0])).skills[0]
    expect(swapped.id).toBe('quake')
    expect(swapped.cooldown).toBe(HEROES.sword.skills[0].cooldown)
    expect(swapped.damagePercent).toBeUndefined()
  })

  test('remettre l’arbre à zéro coûte 100 or par compétence débloquée, 100 au minimum, rien s’il n’y a rien à rendre', () => {
    options().push({ ...HEROES.sword.skills[0], id: 'quake' }, { ...HEROES.sword.skills[0], id: 'deathblow' })
    expect(RESPEC_GOLD_PER_SKILL).toBe(100)
    expect(respecCost('sword', DEFAULT_BUILD)).toBe(0)
    expect(respecCost('sword', build(['g0L0']))).toBe(100)
    expect(respecCost('sword', build(path))).toBe(100)
    expect(unlockedSkills('sword', build(path))).toBe(1)
    expect(unlockedSkills('sword', build(['g0L0']))).toBe(0)
    expect(respecCost('sword', build([], [0, 0, 0]))).toBe(0)
  })
})

describe('rembourser un nœud', () => {
  const chain = ['whirlwind.cd', 'whirlwind.p1', 'whirlwind.nA']

  test('une feuille se rembourse : le build rendu est canonique, le prix est de 10 or par point', () => {
    const result = refundTalent('sword', build(chain), 'whirlwind.nA')
    expect(result).toEqual({ ok: true, build: build(['whirlwind.cd', 'whirlwind.p1']), cost: 30 })
    expect(REFUND_GOLD_PER_POINT).toBe(10)
    expect(refundCostOf('sword', 'whirlwind.cd')).toBe(20)
    expect(refundCostOf('sword', 'gk0R')).toBe(40)
    expect(refundCostOf('sword', 'nimporte')).toBe(0)
  })

  test('un nœud dont d’autres dépendent ne se rembourse pas, tant qu’ils sont là', () => {
    expect(refundTalent('sword', build(chain), 'whirlwind.cd')).toEqual({ ok: false, reason: 'needed' })
    expect(refundTalent('sword', build(chain), 'whirlwind.p1')).toEqual({ ok: false, reason: 'needed' })
    // Une fois la feuille partie, le suivant se rembourse, et ainsi de suite jusqu'au bout.
    let current = build(chain)
    for (const id of [...chain].reverse()) {
      const result = refundTalent('sword', current, id)
      expect(result.ok, id).toBe(true)
      current = (result as { build: HeroBuild }).build
    }
    expect(current).toEqual(DEFAULT_BUILD)
  })

  test('avec une échelle entre deux bras, le début d’une branche peut partir : le reste tient par l’autre bras', () => {
    // g0R2 touche g1L2 : les deux branches se tiennent l'une l'autre.
    const both = build(['g0R0', 'g0R1', 'g0R2', 'g1L0', 'g1L1', 'g1L2'])
    const result = refundTalent('sword', both, 'g0R0')
    expect(result.ok).toBe(true)
    // Mais dès que l'une des deux attaches reste seule, le maillon qui la porte ne part plus.
    const after = (result as { build: HeroBuild }).build
    expect(refundTalent('sword', after, 'g1L1')).toEqual({ ok: false, reason: 'needed' })
    expect(refundTalent('sword', after, 'g1L0')).toEqual({ ok: false, reason: 'needed' })
  })

  test('un nœud qu’on n’a pas, ou qui n’existe pas : refusé avec sa raison', () => {
    expect(refundTalent('sword', build(chain), 'g0R0')).toEqual({ ok: false, reason: 'not-owned' })
    expect(refundTalent('sword', build(chain), 'nimporte')).toEqual({ ok: false, reason: 'unknown' })
  })

  test('rembourser la compétence équipée rééquipe celle de base ; une autre reste en place', () => {
    const owned = ['roll.cd', 'roll.p1', 'retreat', 'disarm.cd', 'disarm.p1', 'huntertrap']
    const both: HeroBuild = { slots: [1, 0, 1], talents: owned }
    const result = refundTalent('archer', both, 'retreat') as { ok: true; build: HeroBuild }
    expect(result.build.slots).toEqual([0, 0, 1])
    expect(result.build.talents).not.toContain('retreat')
    expect(validateBuild('archer', result.build, 50).ok).toBe(true)
  })

  test('rembourser rend les points : le build reste permis', () => {
    const full = build(chain)
    const after = (refundTalent('sword', full, 'whirlwind.nA') as { build: HeroBuild }).build
    expect(spentPoints('sword', after)).toBe(spentPoints('sword', full) - 3)
    expect(buyTalent('sword', after, 3, 'whirlwind.nA')).toMatchObject({ ok: true })
  })
})

describe('statut et achat d’un nœud', () => {
  test('au départ : ce qui touche une racine est achetable, le reste verrouillé, les nœuds sans effet scellés', () => {
    expect(talentStatus('sword', DEFAULT_BUILD, 1, 'whirlwind.cd')).toBe('available')
    expect(talentStatus('sword', DEFAULT_BUILD, 1, 'g0L0')).toBe('available')
    expect(talentStatus('sword', DEFAULT_BUILD, 1, 'whirlwind.p1')).toBe('locked')
    expect(talentStatus('sword', DEFAULT_BUILD, 1, 'whirlwind.s1')).toBe('sealed')
    expect(talentStatus('sword', DEFAULT_BUILD, 1, 'quake')).toBe('sealed')
    expect(talentStatus('sword', DEFAULT_BUILD, 1, 'nimporte')).toBeUndefined()
  })

  test('trop cher pour l’instant, puis acquis', () => {
    const owned = build(['whirlwind.cd', 'whirlwind.p1'])
    expect(talentStatus('sword', owned, 1, 'whirlwind.p2')).toBe('poor')
    expect(talentStatus('sword', owned, 2, 'whirlwind.p2')).toBe('available')
    expect(talentStatus('sword', owned, 1, 'whirlwind.p1')).toBe('owned')
  })

  test('acheter : le build rendu est canonique ; chaque refus a sa raison', () => {
    const first = buyTalent('sword', DEFAULT_BUILD, 5, 'whirlwind.cd')
    expect(first).toEqual({ ok: true, build: build(['whirlwind.cd']) })
    const second = buyTalent('sword', (first as { build: HeroBuild }).build, 5, 'g0L0')
    expect(second).toEqual({ ok: true, build: build(['g0L0', 'whirlwind.cd']) })
    expect(buyTalent('sword', DEFAULT_BUILD, 5, 'nimporte')).toEqual({ ok: false, reason: 'unknown' })
    expect(buyTalent('sword', build(['g0L0']), 5, 'g0L0')).toEqual({ ok: false, reason: 'owned' })
    expect(buyTalent('sword', DEFAULT_BUILD, 5, 'quake')).toEqual({ ok: false, reason: 'sealed' })
    expect(buyTalent('sword', DEFAULT_BUILD, 5, 'whirlwind.p1')).toEqual({ ok: false, reason: 'not-linked' })
    expect(buyTalent('sword', build(['whirlwind.cd', 'whirlwind.p1']), 1, 'whirlwind.p2')).toEqual({ ok: false, reason: 'not-enough-points' })
  })

  test.each(HEROES_LIST)('%s : de proche en proche, on achète tout ce qui est jouable sans jamais être refusé quand le statut dit « achetable »', (hero) => {
    let current: HeroBuild = DEFAULT_BUILD
    let bought = 0
    for (let progress = true; progress; ) {
      progress = false
      for (const node of TALENTS[hero]) {
        if (talentStatus(hero, current, MAX_HERO_LEVEL, node.id) !== 'available') continue
        const result = buyTalent(hero, current, MAX_HERO_LEVEL, node.id)
        expect(result.ok, node.id).toBe(true)
        current = (result as { build: HeroBuild }).build
        bought++
        progress = true
      }
    }
    expect(bought).toBeGreaterThan(15)
    expect(validateBuild(hero, current, MAX_HERO_LEVEL).ok).toBe(true)
    expect(spentPoints(hero, current)).toBeLessThanOrEqual(pointsOfLevel(MAX_HERO_LEVEL))
  })

  test('points dépensés', () => {
    expect(spentPoints('sword', DEFAULT_BUILD)).toBe(0)
    expect(spentPoints('sword', build(['whirlwind.cd', 'whirlwind.p1', 'whirlwind.nA']))).toBe(7)
  })
})

describe('applyBuild : le héros effectif', () => {
  test('sans talent, exactement le héros de base, et la table de base n’est jamais modifiée', () => {
    for (const hero of HEROES_LIST) {
      const def = applyBuild(HEROES[hero], DEFAULT_BUILD)
      expect(def).toEqual(HEROES[hero])
      expect(def.skills.map((s) => s.id)).toEqual(HEROES[hero].skills.map((s) => s.id))
    }
    const before = JSON.stringify(HEROES)
    applyBuild(HEROES.sword, build(['g0R0', 'g0R1', 'whirlwind.cd']))
    expect(JSON.stringify(HEROES)).toBe(before)
  })

  test('points de vie : +6 % par palier, en entiers, qui se cumulent', () => {
    expect(applyBuild(HEROES.sword, build(['g0R0'])).maxHp).toBe(127)
    expect(applyBuild(HEROES.sword, build(['g0R0', 'g0R1'])).maxHp).toBe(134)
    expect(applyBuild(HEROES.sword, build(['g0R0', 'g0R1', 'g0R2'])).maxHp).toBe(154)
  })

  test('vitesse : +4 % par palier', () => {
    expect(applyBuild(HEROES.sword, build(['g0L0'])).speed).toBe(119)
    expect(applyBuild(HEROES.sword, build(['g0L0', 'g0L1'])).speed).toBe(123)
  })

  test('bonus de dégâts : +5 % par palier, qui s’additionnent', () => {
    expect(applyBuild(HEROES.sword, build(['g1L0'])).damagePercent).toBe(5)
    expect(applyBuild(HEROES.sword, build(['g1L0', 'g1L1', 'g1L2'])).damagePercent).toBe(22)
  })

  test('recharge de toutes les compétences : −3 % par palier, arrondie vers le bas', () => {
    const def = applyBuild(HEROES.sword, build(['g1R0']))
    expect(def.skills.map((s) => s.cooldown)).toEqual(HEROES.sword.skills.map((s) => Math.floor((s.cooldown * 97) / 100)))
  })

  test('dégâts reçus : −3 % par palier', () => {
    expect(applyBuild(HEROES.sword, build(['g2R0'])).damageTakenPercent).toBe(-3)
    expect(applyBuild(HEROES.sword, build(['g2R0', 'g2R1'])).damageTakenPercent).toBe(-6)
    expect(HEROES.sword.damageTakenPercent).toBeUndefined()
  })

  test('portée de l’archer : celle de son attaque et de ses compétences à distance', () => {
    const def = applyBuild(HEROES.archer, build(['g2L0']))
    expect(def.attack.range).toBe(Math.ceil((HEROES.archer.attack.range * 106) / 100))
    const volley = def.skills[1].effect
    const base = HEROES.archer.skills[1].effect
    expect(volley.type === 'volley' && base.type === 'volley' && volley.range > base.range).toBe(true)
  })

  test('une clé de voûte donne un grand avantage et un inconvénient', () => {
    const colossus = applyBuild(HEROES.sword, build(['g0R0', 'g0R1', 'g0R2', 'gk0R']))
    expect(colossus.maxHp).toBe(215)
    expect(colossus.speed).toBe(97)
    const archer = applyBuild(HEROES.archer, build(['g0R0', 'g0R1', 'g0R2', 'gk0R']))
    expect(archer.damagePercent).toBe(52)
    expect(archer.maxHp).toBe(Math.floor((HEROES.archer.maxHp * 75) / 100))
  })

  test('puissance d’une compétence selon sa nature : dégâts, rayon, durée, distance, absorption', () => {
    const sword = applyBuild(HEROES.sword, build(['whirlwind.cd', 'whirlwind.p1', 'whirlwind.p2', 'g1R0', 'guard.cd', 'guard.p1']))
    expect(sword.skills[0].damagePercent).toBe(12)
    const sweep = sword.skills[0].effect
    expect(sweep.type === 'sweep' && sweep.radius).toBe(1680)
    const guard = sword.skills[1].effect
    expect(guard.type === 'guard' && guard.ticks).toBe(51)

    const charge = applyBuild(HEROES.sword, build(['charge.cd', 'charge.p1'])).skills[2].effect
    expect(charge.type === 'dash' && charge.ticks).toBe(8)

    const archer = applyBuild(HEROES.archer, build(['roll.cd', 'roll.p2', 'volley.cd', 'volley.p1', 'volley.p2', 'disarm.cd', 'disarm.p1']))
    const roll = archer.skills[0].effect
    expect(roll.type === 'dash' && roll.invuln).toBe(18)
    const volley = archer.skills[1].effect
    expect(volley.type === 'volley' && [volley.range, volley.root]).toEqual([6000, 12])
    const disarm = archer.skills[2].effect
    expect(disarm.type === 'disarm' && disarm.radius).toBe(3500)

    const mage = applyBuild(HEROES.mage, build(['blink.cd', 'blink.p1', 'barrier.cd', 'barrier.p1', 'barrier.p2']))
    const blink = mage.skills[1].effect
    expect(blink.type === 'blink' && blink.distance).toBe(4500)
    const barrier = mage.skills[2].effect
    expect(barrier.type === 'barrier' && [barrier.absorb, barrier.ticks]).toEqual([33, 165])
  })

  test('la recharge propre à une compétence baisse sans toucher aux autres', () => {
    const def = applyBuild(HEROES.archer, build(['volley.cd']))
    expect(def.skills[1].cooldown).toBeLessThan(HEROES.archer.skills[1].cooldown)
    expect(def.skills[0].cooldown).toBe(HEROES.archer.skills[0].cooldown)
    expect(def.skills[2].cooldown).toBe(HEROES.archer.skills[2].cooldown)
  })

  test('jamais de valeur décimale ni nulle, avec tout ce qui est jouable', () => {
    for (const hero of HEROES_LIST) {
      const owned = TALENTS[hero].filter((n) => !isSealed(hero, n)).map((n) => n.id)
      const def = applyBuild(HEROES[hero], build(owned))
      expect(Number.isInteger(def.maxHp) && def.maxHp > 0).toBe(true)
      expect(Number.isInteger(def.speed) && def.speed > 0).toBe(true)
      expect(Number.isInteger(def.damagePercent)).toBe(true)
      for (const skill of def.skills) {
        expect(Number.isInteger(skill.cooldown) && skill.cooldown >= 1).toBe(true)
        for (const value of Object.values(skill.effect)) if (typeof value === 'number') expect(Number.isInteger(value) && value >= 0).toBe(true)
      }
    }
  })

  test('un build inconnu lève une erreur au lieu de jouer autre chose', () => {
    expect(() => applyBuild(HEROES.sword, build(['nimporte']))).toThrow(RangeError)
    expect(() => applyBuild(HEROES.sword, build([], [3, 0, 0]))).toThrow(RangeError)
  })

  test('un build accepté par la forme mais pas par les points se joue tout de même (le serveur, lui, le refuse)', () => {
    expect(checkBuildShape('sword', build(['g0L0'])).ok).toBe(true)
    expect(() => applyBuild(HEROES.sword, build(['g0L0']))).not.toThrow()
  })
})

describe('le build dans le raid', () => {
  const HALL = ['###############', '#S............#', '#............T#', '###############']
  const hallWith = (kind: 'soldier' | 'chief') => ['###############', '#S............#', `#..${GUARDIANS[kind].char}..........#`, '#............T#', '###############']
  const hallWithSoldier = hallWith('soldier')

  test('le héros commence le raid avec ses points de vie améliorés, et le raid les lit sur `state.def`', () => {
    const base = newRaid(HALL, 1, 'sword').state
    const better = newRaid(HALL, 1, 'sword', build(['g0R0', 'g0R1'])).state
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
    // +5 % : 0,5 dixième par coup, perdu à chaque coup sans le reste gardé ; avec lui, 5 coups font 52 et non 50.
    expect(hits(['g1L0'], 1)).toBe(10)
    expect(hits(['g1L0'], 5)).toBe(52)
    expect(hits(['g1L0', 'g1L1', 'g1L2'], 1)).toBe(12) // +22 %
    expect(hits(['g1L0', 'g1L1', 'g1L2'], 4)).toBe(48)
    // Le bonus d'une compétence s'ajoute à celui du héros.
    const { state } = newRaid(hallWithSoldier, 1, 'sword', build(['g1L0']))
    const g = state.guardians[0]!
    const before = g.hp
    damageGuardian(state, g, 2, 25) // une compétence à 2 dégâts, +25 %, +5 % du héros
    expect(before - g.hp).toBe(26)
  })

  test('un bonus de dégâts négatif (clé de voûte) réduit les coups, sans jamais les annuler', () => {
    const { state } = newRaid(hallWith('chief'), 1, 'sword')
    state.def = { ...state.def, damagePercent: -10 }
    const g = state.guardians[0]!
    const before = g.hp
    damageGuardian(state, g, 1)
    expect(before - g.hp).toBe(9)
    state.def = { ...state.def, damagePercent: -99 }
    const after = g.hp
    damageGuardian(state, g, 1)
    expect(after - g.hp).toBeGreaterThanOrEqual(1)
  })

  test('le reste de dégâts ne change rien tant qu’aucun bonus n’est utilisé : l’empreinte d’avant est la même', () => {
    const { state } = newRaid(hallWithSoldier, 1, 'sword')
    damageGuardian(state, state.guardians[0]!, 1)
    expect(state.hero.damageCarry).toBe(0)
    const withBonus = newRaid(hallWithSoldier, 1, 'sword', build(['g1L0'])).state
    const reference = hashState(withBonus)
    damageGuardian(withBonus, withBonus.guardians[0]!, 1)
    expect(withBonus.hero.damageCarry).toBe(50)
    expect(hashState(withBonus)).not.toBe(reference)
  })

  test('canonique et égalité : l’ordre des talents ne compte pas', () => {
    expect(canonicalBuild(build(['g0R1', 'g0R0']))).toEqual(build(['g0R0', 'g0R1']))
    expect(buildsEqual(build(['g0R1', 'g0R0']), build(['g0R0', 'g0R1']))).toBe(true)
    expect(buildsEqual(build(['g0R0']), build(['g0R1']))).toBe(false)
    expect(buildsEqual(build([]), DEFAULT_BUILD)).toBe(true)
    expect(isDefaultBuild(DEFAULT_BUILD)).toBe(true)
    expect(isDefaultBuild(build(['g0R0']))).toBe(false)
  })

  test('chaque héros garde sa compétence d’origine à chaque emplacement avec n’importe quel talent', () => {
    for (const hero of HEROES_LIST) {
      const def = applyBuild(HEROES[hero], build(TALENTS[hero].filter((n) => !isSealed(hero, n)).map((n) => n.id)))
      expect(def.skills.map((s) => s.id)).toEqual(HEROES[hero].skills.map((s) => s.id))
      expect(SLOTS.every((slot: SlotIndex) => def.skills[slot].id === skillOptions(hero, slot)[0]!.id)).toBe(true)
    }
  })

  test('le héros encaisse moins avec des dégâts reçus en baisse, jamais moins de 1', () => {
    const plain = newRaid(HALL, 1, 'sword').state
    hurtHero(plain, 10)
    expect(plain.hero.hp).toBe(110)
    const tough = newRaid(HALL, 1, 'sword', build(['g2R0'])).state
    expect(tough.def.damageTakenPercent).toBe(-3)
    hurtHero(tough, 10)
    expect(tough.hero.hp).toBe(tough.def.maxHp - 9)
    hurtHero(tough, 1)
    expect(tough.hero.hp).toBe(tough.def.maxHp - 10)
  })
})
