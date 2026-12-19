import { afterEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { DEFAULT_BUILD, TALENT_EDGES, TALENT_ROOTS, pointsOfLevel, spentPoints } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import TalentScreen from '../../client/src/screens/TalentScreen.vue'
import { talentLayout } from '../../client/src/talent-layout.ts'
import type { HeroState } from '../../client/src/profile-api.ts'
import { HERO_PROGRESS } from './profile-fixture.ts'

// Quatre nœuds de l'archer, tous reliés à une compétence de base : 8 points dépensés.
const OWNED = ['roll.cd', 'roll.p1', 'g0L0', 'g0L1']

function heroState(level: number, talents: string[], over: Partial<HeroState> = {}): HeroState {
  const build = { slots: [0, 0, 0] as [number, number, number], talents }
  return {
    ...HERO_PROGRESS.archer,
    level,
    build,
    points: { total: pointsOfLevel(level), spent: spentPoints('archer', build) },
    respecCost: talents.length ? 100 : 0,
    ...over,
  }
}

type Props = { hero?: HeroId; state?: HeroState; gold?: number; busy?: boolean; error?: string; done?: string }
const show = (props: Props = {}) =>
  mount(TalentScreen, { props: { hero: 'archer', state: heroState(8, OWNED), gold: 500, ...props }, attachTo: document.body })

const node = (w: ReturnType<typeof show>, id: string) => w.get(`[data-id="${id}"]`)
const pick = async (w: ReturnType<typeof show>, id: string) => {
  await node(w, id).trigger('click')
  return w
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('TalentScreen : le dessin', () => {
  test('un nœud par position de l’arbre, un lien par chemin', () => {
    const w = show()
    expect(w.findAll('.talent-node')).toHaveLength(talentLayout('archer').points.size)
    expect(w.findAll('[data-test="link"]')).toHaveLength(TALENT_EDGES.archer.length)
  })

  test('chaque nœud porte son état : racines, acquis, achetable, verrouillé, à venir', () => {
    const w = show()
    for (const root of TALENT_ROOTS) expect(node(w, root).attributes('data-status')).toBe('root')
    expect(node(w, 'roll.cd').attributes('data-status')).toBe('owned')
    expect(node(w, 'roll.p2').attributes('data-status')).toBe('available')
    expect(node(w, 'volley.p1').attributes('data-status')).toBe('locked')
    // Tout l'arbre de l'archer est ouvert : Double roulade est achetable, relié à un nœud acquis.
    expect(node(w, 'roll.nA').attributes('data-status')).toBe('available')
    expect(node(show({ hero: 'sword' }), 'whirlwind.k1').attributes('data-status')).toBe('sealed')
    // Les compétences de l'archer existent : accrochée à un nœud acquis, la première est achetable, la seconde pas encore reliée.
    expect(node(w, 'retreat').attributes('data-status')).toBe('available')
    expect(node(w, 'camouflage').attributes('data-status')).toBe('locked')
    const sword = show({ hero: 'sword' })
    expect(node(sword, 'fury.k2').attributes('data-status')).toBe('sealed')
  })

  test('sans point restant, un nœud relié est « pas assez de points »', () => {
    const w = show({ state: heroState(2, OWNED) })
    expect(node(w, 'roll.p2').attributes('data-status')).toBe('poor')
  })

  test('la forme suit la nature du nœud : petit bonus, notable, clé de voûte, compétence', () => {
    const w = show()
    expect(node(w, 'roll.cd').classes()).toContain('kind-small')
    expect(node(w, 'roll.nB').classes()).toContain('kind-notable')
    expect(node(w, 'gk0R').classes()).toContain('kind-key')
    expect(node(w, 'retreat').classes()).toContain('kind-skill')
    expect(node(w, 's1').classes()).toContain('kind-base')
    expect(node(w, 'hub').classes()).toContain('kind-hub')
    // Les compétences sont plus grosses que les bonus : la zone tactile le montre.
    const bbox = (id: string) => Math.max(...(node(w, id).get('.talent-body').attributes('d')!.match(/-?\d+(\.\d+)?/g) ?? ['0']).map((v) => Math.abs(Number(v))))
    expect(bbox('retreat')).toBeGreaterThan(bbox('roll.nB'))
    expect(bbox('roll.nB')).toBeGreaterThan(bbox('roll.cd'))
    expect(bbox('s1')).toBeGreaterThan(bbox('retreat'))
  })

  test('à l’ouverture : les noms des compétences et des clés de voûte, pas ceux des notables ni des petits bonus', () => {
    const w = show()
    expect(node(w, 'retreat').find('.talent-label').text()).toBe('Repli')
    expect(node(w, 's1').find('.talent-label').text()).toBe('Roulade')
    expect(node(w, 'roll.nB').find('.talent-label').exists()).toBe(false)
    expect(node(w, 'roll.cd').find('.talent-label').exists()).toBe(false)
  })

  test('en zoomant, les notables puis les petits bonus prennent leur nom', async () => {
    const w = show()
    for (let i = 0; i < 4; i++) await w.get('[data-action="zoom-in"]').trigger('click')
    expect(node(w, 'roll.nB').find('.talent-label').text()).toBe('Esquive parfaite')
    for (let i = 0; i < 3; i++) await w.get('[data-action="zoom-in"]').trigger('click')
    expect(node(w, 'roll.cd').find('.talent-label').exists()).toBe(true)
  })

  test('un petit bonus choisi montre son nom même sans zoom, taille constante à l’écran', async () => {
    const w = show()
    await node(w, 'roll.cd').trigger('click')
    const label = node(w, 'roll.cd').get('.talent-label')
    expect(label.text().length).toBeGreaterThan(0)
    expect(label.attributes('transform')).toMatch(/^scale\(/)
  })

  test('les chemins entre nœuds acquis sont allumés, ceux qui mènent à un achat sont en pointillé', () => {
    const w = show()
    const classes = w.findAll('[data-test="link"]').map((l) => l.classes())
    expect(classes.some((c) => c.includes('lit'))).toBe(true)
    expect(classes.some((c) => c.includes('reach'))).toBe(true)
  })

  test('chaque nœud est un bouton accessible : nom et état', () => {
    const w = show()
    const cd = node(w, 'roll.cd')
    expect(cd.attributes('role')).toBe('button')
    expect(cd.attributes('tabindex')).toBe('0')
    expect(cd.attributes('aria-label')).toBe('Recharge : Acquis')
    expect(node(w, 's1').attributes('aria-label')).toContain('Acquis')
  })

  test('l’en-tête : niveau, points à dépenser sur points gagnés', () => {
    const w = show()
    expect(w.get('[data-test="level"]').text()).toBe('Niveau 8')
    expect(w.get('[data-test="points"]').text()).toBe('Points 24 / 32')
    expect(w.get('.talent-title').text()).toContain('Archer')
  })

  test('au centre : l’arme de la classe (épée, arc, bâton)', async () => {
    const w = show()
    expect(w.findAll('[data-test="emblem"]')).toHaveLength(1)
    expect(w.get('[data-test="emblem"]').attributes('data-icon')).toBe('bow')
    await w.setProps({ hero: 'mage' })
    expect(w.get('[data-test="emblem"]').attributes('data-icon')).toBe('staff')
    await w.setProps({ hero: 'sword' })
    expect(w.get('[data-test="emblem"]').attributes('data-icon')).toBe('sword')
  })

  test('seul un refus s’affiche en bandeau', () => {
    expect(show({ error: 'Refusé' }).get('[data-test="error"]').text()).toContain('Refusé')
    expect(show().find('.banner').exists()).toBe(false)
  })
})

describe('TalentScreen : le panneau de détail', () => {
  test('rien de choisi : une aide pour se servir de l’arbre', () => {
    const w = show()
    expect(w.get('[data-test="hint"]').text()).toContain('Clique sur un nœud')
    expect(w.find('[data-action="buy"]').exists()).toBe(false)
  })

  test('un nœud achetable : effet, coût et bouton « Acheter »', async () => {
    const w = await pick(show(), 'roll.p2')
    expect(w.get('[data-test="status"]').text()).toBe('Achetable')
    expect(w.get('[data-test="effect"]').text()).toContain('+0,1 s d’invulnérabilité')
    expect(w.get('[data-test="cost"]').text()).toBe('Coût 2 points')
    const buy = w.get('[data-action="buy"]')
    expect(buy.text()).toBe('Acheter · 2 points')
    expect(buy.attributes('disabled')).toBeUndefined()
    expect(node(w, 'roll.p2').classes()).toContain('selected')
  })

  test('acheter demande le nœud choisi au parent', async () => {
    const w = await pick(show(), 'roll.p2')
    await w.get('[data-action="buy"]').trigger('click')
    expect(w.emitted('buy')).toEqual([['roll.p2']])
  })

  test('un notable coûte 3 points, une clé de voûte 4', async () => {
    const w = show({ state: heroState(8, [...OWNED, 'roll.p2']) })
    await pick(w, 'roll.nB')
    expect(w.get('[data-test="cost"]').text()).toBe('Coût 3 points')
    expect(w.get('[data-test="status"]').text()).toBe('Achetable')
    await pick(w, 'gk0R')
    expect(w.get('[data-test="cost"]').text()).toBe('Coût 4 points')
  })

  test('pas assez de points : combien il en manque, bouton bloqué', async () => {
    const w = await pick(show({ state: heroState(2, OWNED) }), 'roll.p2')
    expect(w.get('[data-test="status"]').text()).toBe('Pas assez de points')
    expect(w.get('[data-test="reason"]').text()).toContain('Il te manque 2 points')
    expect(w.get('[data-action="buy"]').attributes('disabled')).toBeDefined()
    await w.get('[data-action="buy"]').trigger('click')
    expect(w.emitted('buy')).toBeUndefined()
  })

  test('un point qui manque s’écrit au singulier', async () => {
    const state = heroState(2, OWNED, { points: { total: 9, spent: 8 } })
    const w = await pick(show({ state }), 'roll.p2')
    expect(w.get('[data-test="reason"]').text()).toContain('Il te manque 1 point :')
  })

  test('un nœud non relié : il faut d’abord le relier', async () => {
    const w = await pick(show(), 'volley.p1')
    expect(w.get('[data-test="reason"]').text()).toContain('Relie-le d’abord')
    expect(w.get('[data-action="buy"]').attributes('disabled')).toBeDefined()
  })

  test('un nœud dont l’effet n’est pas encore géré : « Arrive bientôt »', async () => {
    const w = await pick(show({ hero: 'sword' }), 'whirlwind.k1')
    expect(w.get('[data-test="status"]').text()).toBe('Bientôt')
    expect(w.get('[data-action="buy"]').text()).toBe('Arrive bientôt')
    expect(w.get('[data-action="buy"]').attributes('disabled')).toBeDefined()
    const other = await pick(show({ hero: 'sword' }), 'fury.k2')
    expect(other.get('[data-action="buy"]').text()).toBe('Arrive bientôt')
    expect(other.get('[data-action="buy"]').attributes('disabled')).toBeDefined()
  })

  test('un nœud acquis : « Acquis », sans bouton d’achat', async () => {
    const w = await pick(show(), 'roll.cd')
    expect(w.find('[data-action="buy"]').exists()).toBe(false)
    expect(w.get('[data-test="owned"]').text()).toContain('Acquis')
  })

  test('un bonus de compétence dort quand une autre compétence occupe l’emplacement, pas un bonus général', async () => {
    const state = heroState(8, OWNED, { build: { slots: [1, 0, 0], talents: OWNED } })
    const w = show({ state })
    await pick(w, 'roll.p1')
    expect(w.get('[data-test="dormant"]').text()).toContain('dort')
    await pick(w, 'g0L0')
    expect(w.find('[data-test="dormant"]').exists()).toBe(false)
    const awake = await pick(show(), 'roll.p1')
    expect(awake.find('[data-test="dormant"]').exists()).toBe(false)
  })

  test('pendant une demande, on ne peut plus acheter', async () => {
    const w = await pick(show({ busy: true }), 'roll.p2')
    expect(w.get('[data-action="buy"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-action="buy"]').text()).toBe('Achat…')
  })

  test('un autre héros remet la sélection à zéro', async () => {
    const w = await pick(show(), 'roll.p2')
    await w.setProps({ hero: 'mage' })
    expect(w.find('[data-test="hint"]').exists()).toBe(true)
  })

  test('au clavier : Entrée et espace choisissent un nœud', async () => {
    const w = show()
    await node(w, 'roll.p2').trigger('keydown', { key: 'Enter' })
    expect(w.get('[data-test="effect"]').text()).toContain('invulnérabilité')
    await node(w, 'roll.cd').trigger('keydown', { key: ' ' })
    expect(w.find('[data-test="owned"]').exists()).toBe(true)
  })
})

describe('TalentScreen : allumer une compétence', () => {
  const chip = (w: ReturnType<typeof show>, skill: string) => w.get(`[data-skill="${skill}"].talent-filter`)

  test('un bouton par compétence de l’héros (base et deux à débloquer, par emplacement), plus les bonus généraux', () => {
    const w = show()
    expect(w.findAll('.talent-filter').map((c) => c.attributes('data-skill'))).toEqual([
      'roll', 'retreat', 'camouflage', 'volley', 'bind', 'thunder', 'disarm', 'huntertrap', 'poison', 'gen',
    ])
    expect(chip(w, 'retreat').text()).toBe('Repli')
    expect(chip(w, 'roll').text()).toBe('Roulade')
    expect(chip(w, 'gen').text()).toBe('Bonus généraux')
  })

  test('un bouton éteint tout ce qui n’est pas à cette compétence ; le centre reste allumé ; un second appui rallume tout', async () => {
    const w = show()
    expect(w.findAll('.talent-node.dim')).toHaveLength(0)
    await chip(w, 'retreat').trigger('click')
    expect(chip(w, 'retreat').attributes('aria-pressed')).toBe('true')
    expect(node(w, 'retreat.cd').classes()).not.toContain('dim')
    expect(node(w, 'retreat').classes()).not.toContain('dim')
    expect(node(w, 'poison.cd').classes()).toContain('dim')
    expect(node(w, 'g0L0').classes()).toContain('dim')
    expect(node(w, 'hub').classes()).not.toContain('dim')
    // La compétence de base d'un bras est allumée avec sa propre grappe.
    await chip(w, 'volley').trigger('click')
    expect(node(w, 's2').classes()).not.toContain('dim')
    expect(node(w, 's1').classes()).toContain('dim')
    await chip(w, 'volley').trigger('click')
    expect(w.findAll('.talent-node.dim')).toHaveLength(0)
  })

  test('les bonus généraux ont leur filtre, et un autre héros le remet à zéro', async () => {
    const w = show()
    await chip(w, 'gen').trigger('click')
    expect(node(w, 'g0L0').classes()).not.toContain('dim')
    expect(node(w, 'roll.cd').classes()).toContain('dim')
    await w.setProps({ hero: 'mage' })
    expect(w.findAll('.talent-node.dim')).toHaveLength(0)
    expect(chip(w, 'fireball').text()).toBe('Boule de feu')
  })

  test('les chemins entre deux nœuds éteints le sont aussi', async () => {
    const w = show()
    await chip(w, 'poison').trigger('click')
    expect(w.findAll('[data-test="link"].dim').length).toBeGreaterThan(50)
  })
})

describe('TalentScreen : rembourser un nœud', () => {
  test('un nœud acquis dont rien ne dépend : « Rembourser » avec son prix en or', async () => {
    const w = await pick(show(), 'g0L1')
    const button = w.get('[data-action="refund"]')
    expect(button.text()).toBe('Rembourser · 20 or')
    expect(button.attributes('disabled')).toBeUndefined()
    expect(w.find('[data-test="refund-reason"]').exists()).toBe(false)
    await button.trigger('click')
    expect(w.emitted('refund')).toEqual([['g0L1']])
  })

  test('un nœud dont d’autres dépendent : bloqué, avec la raison', async () => {
    const w = await pick(show(), 'roll.cd')
    expect(w.get('[data-test="refund-reason"]').text()).toContain('Rembourse d’abord')
    expect(w.get('[data-action="refund"]').attributes('disabled')).toBeDefined()
    await w.get('[data-action="refund"]').trigger('click')
    expect(w.emitted('refund')).toBeUndefined()
  })

  test('pas assez d’or : bloqué, avec ce qui manque', async () => {
    const w = await pick(show({ gold: 5 }), 'g0L1')
    expect(w.get('[data-test="refund-reason"]').text()).toContain('Il te manque 15 or')
    expect(w.get('[data-action="refund"]').attributes('disabled')).toBeDefined()
  })

  test('pendant une demande, le bouton est bloqué ; un nœud pas acquis, une racine ou un nœud scellé n’en ont pas', async () => {
    expect((await pick(show({ busy: true }), 'g0L1')).get('[data-action="refund"]').attributes('disabled')).toBeDefined()
    expect((await pick(show(), 'roll.p2')).find('[data-action="refund"]').exists()).toBe(false)
    expect((await pick(show(), 's1')).find('[data-action="refund"]').exists()).toBe(false)
    expect((await pick(show({ hero: 'sword' }), 'whirlwind.s1')).find('[data-action="refund"]').exists()).toBe(false)
  })
})

describe('TalentScreen : équiper une compétence', () => {
  test('la compétence de base déjà équipée est signalée, sans bouton', async () => {
    const w = await pick(show(), 's1')
    expect(w.get('[data-test="equipped"]').text()).toContain('emplacement 1')
    expect(w.find('[data-action="equip"]').exists()).toBe(false)
  })

  test('si un autre choix occupe l’emplacement, on propose de remettre la base', async () => {
    const state = heroState(8, OWNED, { build: { slots: [1, 0, 0], talents: OWNED } })
    const w = await pick(show({ state }), 's1')
    const equip = w.get('[data-action="equip"]')
    expect(equip.text()).toBe('Équiper à l’emplacement 1')
    await equip.trigger('click')
    expect(w.emitted('equip')).toEqual([[[0, 0, 0]]])
  })

  test('un bonus ne s’équipe pas', async () => {
    const w = await pick(show(), 'roll.cd')
    expect(w.find('[data-action="equip"]').exists()).toBe(false)
    expect(w.find('[data-test="equipped"]').exists()).toBe(false)
  })
})

describe('TalentScreen : remise à zéro', () => {
  test('rien à rendre : le bouton est bloqué', () => {
    const w = show({ state: heroState(8, [], { build: DEFAULT_BUILD }) })
    expect(w.get('[data-action="reset"]').attributes('disabled')).toBeDefined()
  })

  test('la confirmation dit les points rendus et le prix, avant de rien demander', async () => {
    const w = show()
    await w.get('[data-action="reset"]').trigger('click')
    const dialog = w.get('[data-test="confirm"]')
    expect(dialog.attributes('role')).toBe('dialog')
    expect(dialog.text()).toContain('8 points')
    expect(dialog.text()).toContain('100 or')
    expect(dialog.text()).toContain('tu en as 500')
    expect(w.emitted('reset')).toBeUndefined()
  })

  test('confirmer demande la remise à zéro et ferme la fenêtre', async () => {
    const w = show()
    await w.get('[data-action="reset"]').trigger('click')
    await w.get('[data-action="confirm"]').trigger('click')
    expect(w.emitted('reset')).toHaveLength(1)
    expect(w.find('[data-test="confirm"]').exists()).toBe(false)
  })

  test('annuler ferme la fenêtre sans rien demander', async () => {
    const w = show()
    await w.get('[data-action="reset"]').trigger('click')
    await w.get('[data-action="cancel"]').trigger('click')
    expect(w.find('[data-test="confirm"]').exists()).toBe(false)
    expect(w.emitted('reset')).toBeUndefined()
  })

  test('pas assez d’or : l’écart est dit et la confirmation bloquée', async () => {
    const w = show({ gold: 40 })
    await w.get('[data-action="reset"]').trigger('click')
    expect(w.get('[data-test="confirm-poor"]').text()).toContain('Il te manque 60 or')
    expect(w.get('[data-action="confirm"]').attributes('disabled')).toBeDefined()
  })

  test('pendant une demande, le bouton est bloqué', () => {
    expect(show({ busy: true }).get('[data-action="reset"]').attributes('disabled')).toBeDefined()
  })
})

describe('TalentScreen : retour, zoom, glissement', () => {
  const transformOf = (w: ReturnType<typeof show>) => w.get('.talent-tree > g').attributes('transform')!
  const scaleOf = (w: ReturnType<typeof show>) => Number(/scale\(([\d.]+)\)/.exec(transformOf(w))![1])
  // Le recentrage du montage n'est dessiné qu'au rendu suivant.
  const shown = async () => {
    const w = show()
    await nextTick()
    return w
  }

  test('« Héros » ramène à l’écran précédent', async () => {
    const w = show()
    await w.get('[data-action="back"]').trigger('click')
    expect(w.emitted('back')).toHaveLength(1)
  })

  test('on ouvre sur le centre de l’arbre ; « Tout voir » montre l’arbre entier', async () => {
    const w = await shown()
    const focus = scaleOf(w)
    await w.get('[data-action="fit"]').trigger('click')
    expect(scaleOf(w)).toBeLessThan(focus)
    expect(scaleOf(w)).toBeGreaterThan(0.2)
  })

  test('les boutons de zoom changent l’échelle', async () => {
    const w = await shown()
    const before = scaleOf(w)
    await w.get('[data-action="zoom-in"]').trigger('click')
    expect(scaleOf(w)).toBeGreaterThan(before)
    await w.get('[data-action="zoom-out"]').trigger('click')
    expect(scaleOf(w)).toBeCloseTo(before)
  })

  test('la molette zoome', async () => {
    const w = await shown()
    const before = transformOf(w)
    await w.get('[data-test="stage"]').trigger('wheel', { deltaY: -100 })
    expect(transformOf(w)).not.toBe(before)
  })

  test('un glissement déplace l’arbre mais ne choisit pas le nœud sous le doigt', async () => {
    const w = await shown()
    const stage = w.get('[data-test="stage"]')
    const before = transformOf(w)
    await stage.trigger('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 })
    await stage.trigger('pointermove', { pointerId: 1, clientX: 160, clientY: 130 })
    expect(transformOf(w)).not.toBe(before)
    await node(w, 'roll.cd').trigger('click')
    expect(w.find('[data-test="hint"]').exists()).toBe(true)
    await stage.trigger('pointerup', { pointerId: 1, clientX: 160, clientY: 130 })
    await new Promise((resolve) => setTimeout(resolve, 5))
    await node(w, 'roll.cd').trigger('click')
    expect(w.find('[data-test="hint"]').exists()).toBe(false)
  })

  test('un appui qui bouge à peine reste un appui', async () => {
    const w = show()
    const stage = w.get('[data-test="stage"]')
    await stage.trigger('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 })
    await stage.trigger('pointermove', { pointerId: 1, clientX: 102, clientY: 101 })
    await node(w, 'roll.cd').trigger('click')
    expect(w.find('[data-test="hint"]').exists()).toBe(false)
  })

  test('le pincement à deux doigts zoome', async () => {
    const w = await shown()
    const stage = w.get('[data-test="stage"]')
    const before = transformOf(w)
    await stage.trigger('pointerdown', { pointerId: 1, clientX: 300, clientY: 300 })
    await stage.trigger('pointerdown', { pointerId: 2, clientX: 400, clientY: 300 })
    await stage.trigger('pointermove', { pointerId: 2, clientX: 500, clientY: 300 })
    expect(transformOf(w)).not.toBe(before)
  })

  test('au démontage, l’écouteur de la fenêtre est retiré', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const w = show()
    expect(add.mock.calls.some(([type]) => type === 'resize')).toBe(true)
    w.unmount()
    expect(remove.mock.calls.some(([type]) => type === 'resize')).toBe(true)
  })
})
