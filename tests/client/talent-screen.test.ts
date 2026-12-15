import { afterEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { DEFAULT_BUILD, TALENTS, TALENT_ROOTS } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import TalentScreen from '../../client/src/screens/TalentScreen.vue'
import { talentLayout } from '../../client/src/talent-layout.ts'
import type { HeroState } from '../../client/src/profile-api.ts'
import { HERO_PROGRESS } from './profile-fixture.ts'

// Huit bonus à 2 points, tous reliés au moyeu ou à une compétence : 16 points dépensés.
const SPENT_16 = ['hp1', 'hp2', 's1cd1', 's1pow1', 's1pow2', 'dmg1', 's2cd1', 'spd1']
const SPENT_8 = ['hp1', 'hp2', 's1cd1', 's1pow1']

function heroState(level: number, talents: string[], over: Partial<HeroState> = {}): HeroState {
  return {
    ...HERO_PROGRESS.archer,
    level,
    build: { slots: [0, 0, 0], talents },
    points: { total: level * 2, spent: talents.length * 2 },
    respecCost: talents.length ? 100 : 0,
    ...over,
  }
}

type Props = { hero?: HeroId; state?: HeroState; gold?: number; busy?: boolean; error?: string; done?: string }
const show = (props: Props = {}) =>
  mount(TalentScreen, { props: { hero: 'archer', state: heroState(8, SPENT_8), gold: 500, ...props }, attachTo: document.body })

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
    expect(w.findAll('.talent-node')).toHaveLength(talentLayout('archer').size)
    expect(w.findAll('[data-test="link"]').length).toBeGreaterThan(TALENTS.archer.length)
  })

  test('chaque nœud porte son état : racines, acquis, achetable, verrouillé, à venir', () => {
    const w = show()
    for (const root of TALENT_ROOTS) expect(node(w, root).attributes('data-status')).toBe('root')
    expect(node(w, 'hp1').attributes('data-status')).toBe('owned')
    expect(node(w, 's1cd2').attributes('data-status')).toBe('available')
    expect(node(w, 's2cd2').attributes('data-status')).toBe('locked')
    expect(node(w, 's1u1').attributes('data-status')).toBe('sealed')
  })

  test('sans point restant, un nœud relié est « pas assez de points »', () => {
    const w = show({ state: heroState(8, SPENT_16) })
    expect(node(w, 's1cd2').attributes('data-status')).toBe('poor')
  })

  test('les chemins entre nœuds acquis sont allumés, ceux qui mènent à un achat sont en pointillé', () => {
    const w = show()
    const classes = w.findAll('[data-test="link"]').map((l) => l.classes())
    expect(classes.some((c) => c.includes('lit'))).toBe(true)
    expect(classes.some((c) => c.includes('reach'))).toBe(true)
  })

  test('chaque nœud est un bouton accessible : nom et état', () => {
    const w = show()
    const hp = node(w, 'hp1')
    expect(hp.attributes('role')).toBe('button')
    expect(hp.attributes('tabindex')).toBe('0')
    expect(hp.attributes('aria-label')).toBe('Vie : Acquis')
    expect(node(w, 's1').attributes('aria-label')).toContain('Acquis')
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

  test('l’en-tête : niveau, points à dépenser sur points gagnés', () => {
    const w = show()
    expect(w.get('[data-test="level"]').text()).toBe('Niveau 8')
    expect(w.get('[data-test="points"]').text()).toBe('Points 8 / 16')
    expect(w.get('.talent-title').text()).toContain('Archer')
  })

  test('les bannières d’erreur et de réussite', () => {
    expect(show({ error: 'Refusé' }).get('[data-test="error"]').text()).toContain('Refusé')
    const ok = show({ done: 'Acheté' })
    expect(ok.get('[data-test="done"]').text()).toContain('Acheté')
    expect(ok.find('[data-test="error"]').exists()).toBe(false)
  })
})

describe('TalentScreen : le panneau de détail', () => {
  test('rien de choisi : une aide pour se servir de l’arbre', () => {
    const w = show()
    expect(w.get('[data-test="hint"]').text()).toContain('Touche un nœud')
    expect(w.find('[data-action="buy"]').exists()).toBe(false)
  })

  test('un nœud achetable : effet, coût et bouton « Acheter »', async () => {
    const w = await pick(show(), 's1cd2')
    expect(w.get('[data-test="status"]').text()).toBe('Achetable')
    expect(w.get('[data-test="effect"]').text()).toContain('recharge −5 %')
    expect(w.get('[data-test="cost"]').text()).toBe('Coût 2 points')
    const buy = w.get('[data-action="buy"]')
    expect(buy.text()).toBe('Acheter · 2 points')
    expect(buy.attributes('disabled')).toBeUndefined()
    expect(node(w, 's1cd2').classes()).toContain('selected')
  })

  test('acheter demande le nœud choisi au parent', async () => {
    const w = await pick(show(), 's1cd2')
    await w.get('[data-action="buy"]').trigger('click')
    expect(w.emitted('buy')).toEqual([['s1cd2']])
  })

  test('une pièce maîtresse coûte 3 points', async () => {
    const w = await pick(show(), 'hp8')
    expect(w.get('[data-test="cost"]').text()).toBe('Coût 3 points')
  })

  test('pas assez de points : combien il en manque, bouton bloqué', async () => {
    const w = await pick(show({ state: heroState(8, SPENT_16) }), 's1cd2')
    expect(w.get('[data-test="status"]').text()).toBe('Pas assez de points')
    expect(w.get('[data-test="reason"]').text()).toContain('Il te manque 2 points')
    expect(w.get('[data-action="buy"]').attributes('disabled')).toBeDefined()
    await w.get('[data-action="buy"]').trigger('click')
    expect(w.emitted('buy')).toBeUndefined()
  })

  test('un point qui manque s’écrit au singulier', async () => {
    const state = heroState(8, SPENT_16, { points: { total: 17, spent: 16 } })
    const w = await pick(show({ state }), 's1cd2')
    expect(w.get('[data-test="reason"]').text()).toContain('Il te manque 1 point :')
  })

  test('un nœud non relié : il faut d’abord le relier', async () => {
    const w = await pick(show(), 's2cd2')
    expect(w.get('[data-test="reason"]').text()).toContain('Relie-le d’abord')
    expect(w.get('[data-action="buy"]').attributes('disabled')).toBeDefined()
  })

  test('une compétence pas encore ajoutée : « Arrive bientôt »', async () => {
    const w = await pick(show(), 's1u1')
    expect(w.get('[data-test="status"]').text()).toBe('Bientôt')
    expect(w.get('[data-action="buy"]').text()).toBe('Arrive bientôt')
    expect(w.get('[data-action="buy"]').attributes('disabled')).toBeDefined()
  })

  test('un nœud acquis : « Acquis », sans bouton d’achat', async () => {
    const w = await pick(show(), 'hp1')
    expect(w.find('[data-action="buy"]').exists()).toBe(false)
    expect(w.get('[data-test="owned"]').text()).toContain('Acquis')
  })

  test('pendant une demande, on ne peut plus acheter', async () => {
    const w = await pick(show({ busy: true }), 's1cd2')
    expect(w.get('[data-action="buy"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-action="buy"]').text()).toBe('Achat…')
  })

  test('un autre héros remet la sélection à zéro', async () => {
    const w = await pick(show(), 's1cd2')
    await w.setProps({ hero: 'mage' })
    expect(w.find('[data-test="hint"]').exists()).toBe(true)
  })

  test('au clavier : Entrée et espace choisissent un nœud', async () => {
    const w = show()
    await node(w, 's1cd2').trigger('keydown', { key: 'Enter' })
    expect(w.get('[data-test="effect"]').text()).toContain('recharge')
    await node(w, 'hp1').trigger('keydown', { key: ' ' })
    expect(w.find('[data-test="owned"]').exists()).toBe(true)
  })
})

describe('TalentScreen : équiper une compétence', () => {
  test('la compétence de base déjà équipée est signalée, sans bouton', async () => {
    const w = await pick(show(), 's1')
    expect(w.get('[data-test="equipped"]').text()).toContain('emplacement 1')
    expect(w.find('[data-action="equip"]').exists()).toBe(false)
  })

  test('si un autre choix occupe l’emplacement, on propose de remettre la base', async () => {
    const state = heroState(8, SPENT_8, { build: { slots: [1, 0, 0], talents: SPENT_8 } })
    const w = await pick(show({ state }), 's1')
    const equip = w.get('[data-action="equip"]')
    expect(equip.text()).toBe('Équiper à l’emplacement 1')
    await equip.trigger('click')
    expect(w.emitted('equip')).toEqual([[[0, 0, 0]]])
  })

  test('un bonus ne s’équipe pas', async () => {
    const w = await pick(show(), 'hp1')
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

  test('les boutons de zoom changent l’échelle, « tout voir » la rétablit', async () => {
    const w = await shown()
    const before = transformOf(w)
    await w.get('[data-action="zoom-in"]').trigger('click')
    expect(transformOf(w)).not.toBe(before)
    await w.get('[data-action="zoom-out"]').trigger('click')
    await w.get('[data-action="fit"]').trigger('click')
    expect(transformOf(w)).toBe(before)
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
    await node(w, 'hp1').trigger('click')
    expect(w.find('[data-test="hint"]').exists()).toBe(true)
    await stage.trigger('pointerup', { pointerId: 1, clientX: 160, clientY: 130 })
    await new Promise((resolve) => setTimeout(resolve, 5))
    await node(w, 'hp1').trigger('click')
    expect(w.find('[data-test="hint"]').exists()).toBe(false)
  })

  test('un appui qui bouge à peine reste un appui', async () => {
    const w = show()
    const stage = w.get('[data-test="stage"]')
    await stage.trigger('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 })
    await stage.trigger('pointermove', { pointerId: 1, clientX: 102, clientY: 101 })
    await node(w, 'hp1').trigger('click')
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
