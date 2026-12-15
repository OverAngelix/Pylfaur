import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { CASTLE_LEVELS } from '@pylfaur/sim'
import type { Profile } from '../../client/src/profile-api.ts'
import WorkshopScreen from '../../client/src/screens/WorkshopScreen.vue'
import { installFakeCanvas } from './fake-canvas.ts'
import { WORKSHOP, WORKSHOP_NOW } from './profile-fixture.ts'

let canvas: ReturnType<typeof installFakeCanvas>
beforeEach(() => {
  canvas = installFakeCanvas()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const profile = (extra: Partial<Profile> = {}): Profile => ({
  username: 'Alice', hero: 'sword', gold: 20000, wood: 600, stone: 600, workshop: { ...WORKSHOP, warehouse: { level: 2, cap: 800, nextCap: 1400, price: 800 } }, trophies: 100, level: 5, newRaids: 0, tutorialSeen: true, castle: null, ...extra,
})
const show = (p: Profile, props: { busy?: boolean; error?: string; done?: string } = {}) => mount(WorkshopScreen, { props: { profile: p, ...props } })
const text = (wrapper: ReturnType<typeof show>, selector: string) => wrapper.get(selector).text().replace(/\s+/g, ' ')

describe('WorkshopScreen : niveau actuel', () => {
  test('niveau, salles, défense et plafond du trésor du niveau', () => {
    const wrapper = show(profile())
    expect(text(wrapper, '[data-test="current"] h3')).toContain('niveau 5 / 10')
    expect(text(wrapper, '[data-test="current"] [data-fact="rooms"]')).toBe('10 salles au maximum')
    expect(text(wrapper, '[data-test="current"] [data-fact="budget"]')).toBe('450 points de défense')
    expect(text(wrapper, '[data-test="current"] [data-fact="cap"]')).toBe('6000 or de trésor au plus (600 or par heure)')
  })

  test('or, bois et pierre possédés', () => {
    const wrapper = show(profile({ gold: 123, wood: 45, stone: 67 }))
    expect(text(wrapper, '[data-test="gold"]')).toBe('123 or')
    expect(text(wrapper, '[data-test="wood"]')).toBe('45 bois')
    expect(text(wrapper, '[data-test="stone"]')).toBe('67 pierre')
  })
})

describe('WorkshopScreen : niveau suivant', () => {
  test('prix, apports (avant → après) et contenu débloqué', () => {
    const wrapper = show(profile({ level: 3, gold: 9999, wood: 999, stone: 999 }))
    expect(text(wrapper, '[data-test="next"] h3')).toBe('Niveau 4')
    expect(text(wrapper, '[data-test="price-gold"]')).toBe('3500 or')
    expect(text(wrapper, '[data-test="price-wood"]')).toBe('150 bois')
    expect(text(wrapper, '[data-test="price-stone"]')).toBe('240 pierre')
    expect(text(wrapper, '[data-test="next"] [data-fact="rooms"]')).toBe('8 salles')
    expect(text(wrapper, '[data-test="next"] [data-fact="budget"]')).toBe('340 → 390 points de défense')
    const unlocks = wrapper.findAll('[data-test="next"] [data-fact="unlock"]').map((li) => li.text())
    expect(unlocks).toEqual(['Débloque : Lame horizontale', 'Débloque : Mage noir'])
  })

  test('les salles et le plafond changent par paliers', () => {
    const wrapper = show(profile({ level: 4, gold: 99999, wood: 999, stone: 999 }))
    expect(text(wrapper, '[data-test="next"] [data-fact="rooms"]')).toBe('8 → 10 salles')
    expect(text(wrapper, '[data-test="next"] [data-fact="cap"]')).toBe('3000 → 6000 or de trésor au plus')
  })

  test('assez d’or, de bois et de pierre : le bouton est actif et envoie l’amélioration', async () => {
    const wrapper = show(profile({ gold: 20000 }))
    const button = wrapper.get('[data-action="upgrade"]')
    expect(button.text()).toBe('Passer au niveau 6')
    expect(button.attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-test="blocker"]').exists()).toBe(false)
    await button.trigger('click')
    expect(wrapper.emitted('upgrade')).toHaveLength(1)
  })

  test('pas assez d’or : bouton grisé, manque dit, prix en rouge', async () => {
    const wrapper = show(profile({ level: 3, gold: 3000, wood: 500, stone: 500 }))
    expect(wrapper.get('[data-action="upgrade"]').attributes('disabled')).toBeDefined()
    expect(text(wrapper, '[data-test="blocker"]')).toBe('Il te manque 500 or.')
    expect(wrapper.get('[data-test="price-gold"]').classes()).toContain('chip-short')
    expect(wrapper.get('[data-test="price-wood"]').classes()).not.toContain('chip-short')
    expect(wrapper.get('[data-test="price-stone"]').classes()).not.toContain('chip-short')
    await wrapper.get('[data-action="upgrade"]').trigger('click')
    expect(wrapper.emitted('upgrade')).toBeUndefined()
  })

  test('manque d’or, de bois et de pierre : tout est dit', () => {
    const wrapper = show(profile({ level: 3, gold: 3400, wood: 100, stone: 40 }))
    expect(text(wrapper, '[data-test="blocker"]')).toBe('Il te manque 100 or, 50 bois et 200 pierre.')
    expect(wrapper.get('[data-test="price-wood"]').classes()).toContain('chip-short')
    expect(wrapper.get('[data-test="price-stone"]').classes()).toContain('chip-short')
  })

  test('un entrepôt trop petit pour le prix est signalé, même avec de quoi payer', () => {
    // Niveau 4 → 5 : 370 pierres, mais l'entrepôt ne tient que 300.
    const small = { ...WORKSHOP, warehouse: { level: 1, cap: 300, nextCap: 800, price: 300 } }
    const wrapper = show(profile({ level: 4, gold: 99999, wood: 999, stone: 999, workshop: small }))
    expect(text(wrapper, '[data-test="blocker"]')).toBe('Ton entrepôt est trop petit pour ce prix : agrandis-le d’abord.')
    const big = show(profile({ level: 4, gold: 99999, wood: 999, stone: 999 }))
    expect(big.find('[data-test="blocker"]').exists()).toBe(false)
  })

  test('amélioration en cours : bouton grisé avec son texte', () => {
    const wrapper = show(profile(), { busy: true })
    expect(wrapper.get('[data-action="upgrade"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-action="upgrade"]').text()).toBe('Amélioration…')
  })
})

describe('WorkshopScreen : niveau maximum, messages, retour', () => {
  test('au niveau 10 : plus de bouton, un message', () => {
    const wrapper = show(profile({ level: 10 }))
    expect(wrapper.find('[data-action="upgrade"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="next"]').exists()).toBe(false)
    expect(text(wrapper, '[data-test="max"]')).toContain('Niveau maximum')
  })

  test('une erreur ou une réussite s’affiche', () => {
    expect(show(profile(), { error: 'Pas assez d’or : il en faut 5500.' }).text()).toContain('Pas assez d’or')
    expect(text(show(profile(), { done: 'Ton château passe au niveau 6 !' }), '[data-test="done"]')).toContain('niveau 6')
  })

  test('chaque niveau de 1 à 9 se présente sans erreur, avec le bon prix', () => {
    for (let level = 1; level < 10; level++) {
      const wrapper = show(profile({ level, gold: 99999, wood: 9999, stone: 9999 }))
      const price = CASTLE_LEVELS[level]!.upgrade!
      expect(text(wrapper, '[data-test="price-gold"]'), `niveau ${level}`).toBe(`${price.gold} or`)
      expect(text(wrapper, '[data-test="price-wood"]')).toBe(`${price.wood} bois`)
      expect(text(wrapper, '[data-test="price-stone"]')).toBe(`${price.stone} pierre`)
    }
  })

  test('le bouton Menu envoie le retour', async () => {
    const wrapper = show(profile())
    await wrapper.get('[data-action="back"]').trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })
})

describe('WorkshopScreen : jauge de niveau', () => {
  const cells = (wrapper: ReturnType<typeof show>) => wrapper.findAll('[data-test="current"] .level-cell').map((c) => c.attributes('data-state'))

  test('dix crans : atteints, puis le prochain, puis les autres', () => {
    const wrapper = show(profile({ level: 3 }))
    expect(cells(wrapper)).toEqual(['done', 'done', 'done', 'next', ...Array<string>(6).fill('locked')])
    expect(wrapper.get('[data-test="current"] .level-gauge').attributes('aria-label')).toBe('Niveau 3 sur 10')
  })

  test('le cran du niveau actuel est repéré', () => {
    const current = show(profile({ level: 4 })).findAll('[data-test="current"] .level-cell[data-current="true"]')
    expect(current).toHaveLength(1)
  })

  test('niveau 1 : le prochain est le deuxième cran', () => {
    expect(cells(show(profile({ level: 1 })))[0]).toBe('done')
    expect(cells(show(profile({ level: 1 })))[1]).toBe('next')
  })

  test('niveau maximum : tous les crans allumés, « Citadelle achevée »', () => {
    const wrapper = show(profile({ level: CASTLE_LEVELS.length }))
    expect(wrapper.findAll('[data-test="max"] .level-cell').map((c) => c.attributes('data-state'))).toEqual(Array<string>(10).fill('done'))
    expect(wrapper.get('[data-test="max"]').text()).toContain('Citadelle achevée')
  })

  test('chaque ligne de chiffres a son icône', () => {
    const wrapper = show(profile())
    for (const fact of wrapper.findAll('[data-test="current"] .workshop-facts li')) expect(fact.find('svg.icon').exists()).toBe(true)
  })
})

describe('WorkshopScreen : mine et clairière', () => {
  const production = (wrapper: ReturnType<typeof show>, fact: string) => text(wrapper, `[data-test="production"] [data-fact="${fact}"]`)

  test('travailleurs, production par heure, grille et entrepôt', () => {
    const wrapper = show(profile({ level: 1, workshop: WORKSHOP }))
    expect(production(wrapper, 'miners')).toContain('1 / 3 mineurs · 8 pierre par heure')
    expect(production(wrapper, 'lumberjacks')).toContain('1 / 2 bûcherons · 6 bois par heure')
    expect(production(wrapper, 'mine')).toBe('Profondeur 1 : 10 / 36 cases creusées')
    expect(production(wrapper, 'warehouse')).toContain('Entrepôt niveau 1 : 400 de chaque ressource au plus')
  })

  test('embaucher : le bouton affiche le prix et envoie le type ; sans l’or, il est grisé', async () => {
    const rich = show(profile({ gold: 500, workshop: WORKSHOP }))
    expect(rich.get('[data-action="hire-miner"]').text()).toBe('+1 · 120 or')
    await rich.get('[data-action="hire-miner"]').trigger('click')
    await rich.get('[data-action="hire-lumberjack"]').trigger('click')
    expect(rich.emitted('hire')).toEqual([['miner'], ['lumberjack']])
    const poor = show(profile({ gold: 99, workshop: WORKSHOP }))
    expect(poor.get('[data-action="hire-miner"]').attributes('disabled')).toBeDefined()
    expect(poor.get('[data-action="hire-lumberjack"]').attributes('disabled')).toBeDefined()
  })

  test('plus de bouton quand le niveau du château n’autorise plus de travailleur', () => {
    const full = show(profile({ workshop: { ...WORKSHOP, minerPrice: null, lumberjackPrice: null } }))
    expect(full.find('[data-action="hire-miner"]').exists()).toBe(false)
    expect(full.find('[data-action="hire-lumberjack"]').exists()).toBe(false)
  })

  test('la descente n’apparaît que quand la grille est finie ; elle coûte de l’or', async () => {
    expect(show(profile()).find('[data-action="descend"]').exists()).toBe(false)
    const finished = { ...WORKSHOP, mine: { ...WORKSHOP.mine, dug: 36, status: 'finished' as const } }
    const wrapper = show(profile({ gold: 150, workshop: finished }))
    expect(production(wrapper, 'mine')).toContain('grille finie, les mineurs attendent')
    expect(wrapper.get('[data-action="descend"]').text()).toBe('Descendre · 100 or')
    await wrapper.get('[data-action="descend"]').trigger('click')
    expect(wrapper.emitted('descend')).toHaveLength(1)
    expect(show(profile({ gold: 99, workshop: finished })).get('[data-action="descend"]').attributes('disabled')).toBeDefined()
  })

  test('un entrepôt plein est dit ; agrandir envoie la demande', async () => {
    const full = { ...WORKSHOP, mine: { ...WORKSHOP.mine, status: 'full' as const } }
    const wrapper = show(profile({ gold: 400, workshop: full }))
    expect(production(wrapper, 'mine')).toContain('entrepôt plein')
    expect(wrapper.get('[data-action="warehouse"]').text()).toBe('800 · 300 or')
    await wrapper.get('[data-action="warehouse"]').trigger('click')
    expect(wrapper.emitted('warehouse')).toHaveLength(1)
  })

  test('entrepôt au maximum : plus de bouton ; action en cours : tout est grisé', () => {
    const top = { ...WORKSHOP, warehouse: { level: 10, cap: 13000, nextCap: null, price: null } }
    expect(show(profile({ workshop: top })).find('[data-action="warehouse"]').exists()).toBe(false)
    const busy = show(profile({ gold: 99999, workshop: WORKSHOP }), { busy: true })
    expect(busy.get('[data-action="hire-miner"]').attributes('disabled')).toBeDefined()
    expect(busy.get('[data-action="warehouse"]').attributes('disabled')).toBeDefined()
  })
})

describe('WorkshopScreen : la mine en direct', () => {
  const HOUR = 3_600_000
  // Seuls les minuteurs et la date sont simulés : la boucle d'animation reste celle du faux canevas.
  const fakeTime = (now: number) => vi.useFakeTimers({ now, toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] })
  const at = (wrapper: ReturnType<typeof show>, selector: string) => text(wrapper, selector)

  test('la carte de la mine est dessinée dès l’ouverture', () => {
    const wrapper = show(profile())
    expect(wrapper.find('[data-test="map"] canvas').exists()).toBe(true)
    expect(text(wrapper, '[data-test="mine"] h3')).toBe('La mine · profondeur 1')
    expect(canvas.context.calls.length).toBeGreaterThan(0)
    expect(canvas.pending()).toBe(1)
    wrapper.unmount()
  })

  test('les compteurs de bois et de pierre avancent chaque seconde au rythme du serveur', async () => {
    fakeTime(WORKSHOP_NOW)
    const wrapper = show(profile({ wood: 100, stone: 50 }))
    expect(at(wrapper, '[data-test="wood"]')).toBe('100 bois')
    expect(at(wrapper, '[data-test="stone"]')).toBe('50 pierre')
    vi.advanceTimersByTime(HOUR)
    await nextTick()
    expect(at(wrapper, '[data-test="wood"]')).toBe('106 bois') // 6 par heure
    expect(at(wrapper, '[data-test="stone"]')).toBe('58 pierre') // 4 cases à 2 pierres
    expect(at(wrapper, '[data-fact="mine"]')).toContain('14 / 36 cases creusées')
    wrapper.unmount()
  })

  test('une horloge d’appareil fausse ne change pas ce qui est affiché', () => {
    fakeTime(WORKSHOP_NOW + 40 * HOUR)
    const wrapper = show(profile({ wood: 100, stone: 50 }))
    expect(at(wrapper, '[data-test="wood"]')).toBe('100 bois')
    wrapper.unmount()
  })

  test('un nouveau profil du serveur remplace le calcul local', async () => {
    fakeTime(WORKSHOP_NOW)
    const wrapper = show(profile({ wood: 100 }))
    vi.advanceTimersByTime(HOUR)
    await nextTick()
    expect(at(wrapper, '[data-test="wood"]')).toBe('106 bois')
    const fresh = { ...WORKSHOP, nowMs: WORKSHOP_NOW + HOUR, woodAtMs: WORKSHOP_NOW + HOUR, mine: { ...WORKSHOP.mine, atMs: WORKSHOP_NOW + HOUR } }
    await wrapper.setProps({ profile: profile({ wood: 140, workshop: fresh }) })
    expect(at(wrapper, '[data-test="wood"]')).toBe('140 bois')
    wrapper.unmount()
  })

  test('ce qui est annoncé : grille finie dans…, entrepôt plein de bois dans…', () => {
    fakeTime(WORKSHOP_NOW)
    const wrapper = show(profile({ wood: 0 }))
    expect(at(wrapper, '[data-test="eta-mine"]')).toBe('Grille finie dans 6 h 30.') // 26 cases à 4 par heure
    expect(at(wrapper, '[data-test="eta-wood"]')).toBe('Entrepôt plein de bois dans 133 h 20.')
    expect(wrapper.find('[data-test="eta-stone"]').exists()).toBe(false) // la grille finit avant de remplir l’entrepôt
    wrapper.unmount()
  })

  test('grille finie ou entrepôt plein : le dit', () => {
    const finished = { ...WORKSHOP, mine: { ...WORKSHOP.mine, dug: 36, status: 'finished' as const } }
    const done = show(profile({ workshop: finished }))
    expect(at(done, '[data-test="eta-mine"]')).toBe('Grille finie : les mineurs attendent la descente.')
    const full = { ...WORKSHOP, mine: { ...WORKSHOP.mine, status: 'full' as const }, warehouse: { ...WORKSHOP.warehouse, cap: 10 } }
    const plein = show(profile({ stone: 10, workshop: full }))
    expect(at(plein, '[data-test="eta-mine"]')).toBe('Entrepôt plein : les mineurs attendent.')
    const none = show(profile({ stone: 0, workshop: { ...WORKSHOP, miners: 0, stonePerHour: 0 } }))
    expect(at(none, '[data-test="eta-mine"]')).toBe('Sans mineur, la grille n’avance pas.')
  })

  test('l’amélioration compte ce que l’Atelier a produit depuis l’ouverture', async () => {
    fakeTime(WORKSHOP_NOW)
    // Niveau 5 → 6 : 360 bois et 540 pierre ; il manque 6 bois et 8 pierre, que la prochaine heure produit.
    const wrapper = show(profile({ gold: 20000, wood: 354, stone: 532 }))
    expect(wrapper.get('[data-action="upgrade"]').attributes('disabled')).toBeDefined()
    vi.advanceTimersByTime(HOUR)
    await nextTick()
    expect(wrapper.get('[data-action="upgrade"]').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  test('animations réduites : une image fixe, pas de boucle', () => {
    const wrapper = mount(WorkshopScreen, { props: { profile: profile(), reducedMotion: true } })
    expect(canvas.context.calls.length).toBeGreaterThan(0)
    expect(canvas.pending()).toBe(0)
    wrapper.unmount()
  })

  test('quitter l’écran arrête l’animation et le décompte', () => {
    fakeTime(WORKSHOP_NOW)
    const wrapper = show(profile())
    expect(canvas.pending()).toBe(1)
    wrapper.unmount()
    expect(canvas.pending()).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })
})
