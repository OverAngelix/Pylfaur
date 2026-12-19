import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Profile } from '../../client/src/profile-api.ts'
import { MAX_LEVEL, nextUpgrade } from '@pylfaur/sim'
import MenuScreen from '../../client/src/screens/MenuScreen.vue'
import { HERO_PROGRESS, WORKSHOP } from './profile-fixture.ts'

const buttons = (props: { canEdit: boolean; canRaidOthers: boolean; username?: string; profile?: Profile | null; now?: Date }) => mount(MenuScreen, { props })
const labels = (wrapper: ReturnType<typeof buttons>) => wrapper.findAll('.menu-button').map((b) => b.get('.menu-button-label').text())

describe('MenuScreen', () => {
  test('propose les six entrées, sans démo', () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true })
    expect(labels(wrapper)).toEqual(['Piller un château', 'Éditer mon château', 'Atelier', 'Mes héros', 'Journal des raids', 'Succès'])
  })

  test('piller est la case principale, chaque case a une icône SVG', () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true })
    expect(wrapper.findAll('.menu-button-main')).toHaveLength(1)
    expect(wrapper.get('.menu-button-main').attributes('data-action')).toBe('raid')
    for (const button of wrapper.findAll('.menu-button')) expect(button.find('svg.icon').exists()).toBe(true)
  })

  test('chaque bouton envoie son événement', async () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true })
    await wrapper.get('[data-action="edit"]').trigger('click')
    await wrapper.get('[data-action="raid"]').trigger('click')
    expect(wrapper.emitted('edit')).toHaveLength(1)
    expect(wrapper.emitted('raidOthers')).toHaveLength(1)
  })

  test('le journal est toujours accessible et envoie son événement', async () => {
    const wrapper = buttons({ canEdit: false, canRaidOthers: false })
    const journal = wrapper.get('[data-action="journal"]')
    expect(journal.attributes('disabled')).toBeUndefined()
    await journal.trigger('click')
    expect(wrapper.emitted('journal')).toHaveLength(1)
  })

  test('une entrée indisponible est grisée et n’envoie rien', async () => {
    const wrapper = buttons({ canEdit: false, canRaidOthers: false })
    const [journal, edit, raid] = ['journal', 'edit', 'raid'].map((action) => wrapper.get(`[data-action="${action}"]`))
    expect(journal?.attributes('disabled')).toBeUndefined()
    expect(edit?.attributes('disabled')).toBeDefined()
    expect(raid?.attributes('disabled')).toBeDefined()
    await edit?.trigger('click')
    expect(wrapper.emitted('edit')).toBeUndefined()
    await raid?.trigger('click')
    expect(wrapper.emitted('raidOthers')).toBeUndefined()
  })

  test('l’engrenage ouvre les réglages, même sans compte ni profil', async () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true, username: 'Alice' })
    const gear = wrapper.get('[data-action="settings"]')
    expect(gear.attributes('aria-label')).toBe('Réglages')
    expect(gear.find('svg[data-icon="gear"]').exists()).toBe(true)
    expect(gear.attributes('disabled')).toBeUndefined()
    await gear.trigger('click')
    expect(wrapper.emitted('settings')).toHaveLength(1)
  })

  test('l’engrenage n’est pas une case du menu principal', () => {
    expect(buttons({ canEdit: true, canRaidOthers: true, username: 'Alice' }).findAll('.menu-button [data-action="settings"]')).toHaveLength(0)
  })

  test('affiche le compte connecté et envoie la déconnexion', async () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true, username: 'Alice' })
    expect(wrapper.find('.menu-username').text()).toBe('Alice')
    await wrapper.find('.menu-logout').trigger('click')
    expect(wrapper.emitted('logout')).toHaveLength(1)
  })

  test('sans compte connecté, pas de ligne de compte', () => {
    expect(buttons({ canEdit: true, canRaidOthers: true }).find('.menu-account').exists()).toBe(false)
  })

  describe('profil', () => {
    const now = new Date('2026-12-08T12:00:00.000Z')
    const base = { username: 'Alice', hero: 'sword' as const, gold: 340, wood: 17, stone: 42, workshop: WORKSHOP, heroes: HERO_PROGRESS, level: 5, trophies: 125, newRaids: 0, tutorialSeen: true }
    const show = (profile: Profile | null) => buttons({ canEdit: true, canRaidOthers: true, username: 'Alice', profile, now })

    test('trophées et or affichés', () => {
      const wrapper = show({ ...base, castle: null })
      expect(wrapper.find('.menu-trophies').text()).toBe('125')
      expect(wrapper.find('.menu-trophies svg[data-icon="trophy"]').exists()).toBe(true)
      expect(wrapper.find('.menu-gold').text()).toBe('340 or')
      expect(wrapper.find('.menu-gold svg[data-icon="coin"]').exists()).toBe(true)
    })

    test('niveau du château et matériaux affichés', () => {
      const wrapper = show({ ...base, castle: null })
      expect(wrapper.find('.menu-level').text()).toBe('Niv. 5')
      expect(wrapper.find('.menu-wood').text()).toBe('17')
      expect(wrapper.find('.menu-wood svg[data-icon="wood"]').exists()).toBe(true)
      expect(wrapper.find('.menu-stone').text()).toBe('42')
      expect(wrapper.find('.menu-stone svg[data-icon="stone"]').exists()).toBe(true)
    })

    test('l’Atelier annonce le niveau, est grisé sans profil, et envoie son événement', async () => {
      const wrapper = show({ ...base, castle: null })
      const button = wrapper.get('[data-action="workshop"]')
      expect(button.text()).toContain('Niveau 5')
      await button.trigger('click')
      expect(wrapper.emitted('workshop')).toHaveLength(1)
      expect(show(null).get('[data-action="workshop"]').attributes('disabled')).toBeDefined()
    })

    test('pas encore de château publié', () => {
      const wrapper = show({ ...base, castle: null })
      expect(wrapper.find('.menu-castle').attributes('data-kind')).toBe('none')
      expect(wrapper.find('.menu-castle').text()).toContain('pas encore publié')
    })

    test('château protégé : bouclier et temps restant', () => {
      const wrapper = show({ ...base, castle: { id: 'a', treasure: 800, treasureCap: 6000, shieldUntil: '2026-12-08T12:06:00.000Z' } })
      expect(wrapper.find('.menu-castle').attributes('data-kind')).toBe('shielded')
      expect(wrapper.find('.menu-castle svg[data-icon="shield"]').exists()).toBe(true)
      expect(wrapper.find('.menu-castle').text()).toContain('Ton château est protégé encore 6 min')
      expect(wrapper.find('.menu-castle').text()).toContain('trésor du château : 800 / 6000 or')
    })

    test('bouclier terminé ou jamais posé : château exposé', () => {
      for (const shieldUntil of [null, '2026-12-08T11:59:00.000Z', '2026-12-08T12:00:00.000Z']) {
        const wrapper = show({ ...base, castle: { id: 'a', treasure: 1000, treasureCap: 6000, shieldUntil } })
        expect(wrapper.find('.menu-castle').attributes('data-kind'), String(shieldUntil)).toBe('exposed')
        expect(wrapper.find('.menu-castle').text()).toContain('exposé')
        expect(wrapper.find('.menu-castle svg[data-icon="swords"]').exists()).toBe(true)
      }
    })

    test('profil pas encore chargé : rien d’affiché, le menu reste utilisable', () => {
      const wrapper = show(null)
      expect(wrapper.find('.menu-profile').exists()).toBe(false)
      expect(wrapper.findAll('.menu-button')).toHaveLength(6)
    })

    test('l’avatar prend la couleur du héros choisi', () => {
      expect(show({ ...base, hero: 'archer', castle: null }).get('.menu-avatar').attributes('data-hero')).toBe('archer')
    })
  })

  describe('Mes héros', () => {
    const profile = (hero: 'sword' | 'archer' | 'mage'): Profile => ({ username: 'Alice', hero, gold: 0, wood: 0, stone: 0, workshop: WORKSHOP, heroes: HERO_PROGRESS, level: 1, trophies: 100, newRaids: 0, tutorialSeen: true, castle: null })

    test('la case affiche le héros par défaut et ouvre la bibliothèque', async () => {
      const wrapper = buttons({ canEdit: true, canRaidOthers: true, profile: profile('mage') })
      const button = wrapper.get('[data-action="hero"]')
      expect(button.get('.menu-button-label').text()).toBe('Mes héros')
      expect(button.get('.menu-button-desc').text()).toContain('Mage')
      await button.trigger('click')
      expect(wrapper.emitted('hero')).toHaveLength(1)
    })

    test.each([['sword', 'Épéiste'], ['archer', 'Archer']] as const)('héros %s : « %s »', (hero, name) => {
      expect(buttons({ canEdit: true, canRaidOthers: true, profile: profile(hero) }).get('[data-action="hero"] .menu-button-desc').text()).toContain(name)
    })

    // Les points d'un niveau 1 (4) tous dépensés : deux petits bonus par héros.
    const SPENT = { sword: ['g0L0', 'whirlwind.cd'], archer: ['g0L0', 'roll.cd'], mage: ['g0L0', 'fireball.cd'] }
    const spent = (except?: 'sword' | 'archer' | 'mage') =>
      Object.fromEntries(Object.entries(HERO_PROGRESS).map(([id, state]) => [
        id, id === except ? state : { ...state, build: { slots: [0, 0, 0], talents: SPENT[id as keyof typeof SPENT] } },
      ])) as Profile['heroes']
    const show = (heroes: Profile['heroes']) => buttons({ canEdit: true, canRaidOthers: true, profile: { ...profile('sword'), heroes } }).get('[data-action="hero"]')

    test('une pastille signale des points à dépenser, quel que soit le héros qui les a', () => {
      for (const heroes of [HERO_PROGRESS, spent('mage')]) {
        const button = show(heroes)
        expect(button.find('[data-test="talent-badge"]').exists()).toBe(true)
        expect(button.get('.menu-button-desc').text()).toBe('Épéiste · des points à dépenser')
      }
    })

    test('pas de pastille quand plus aucun héros ne peut rien acheter', () => {
      const button = show(spent())
      expect(button.find('[data-test="talent-badge"]').exists()).toBe(false)
      expect(button.get('.menu-button-desc').text()).toBe('Épéiste')
    })

    test('tant que le profil n’est pas chargé, le bouton est grisé et n’envoie rien', async () => {
      const wrapper = buttons({ canEdit: true, canRaidOthers: true, profile: null })
      const button = wrapper.get('[data-action="hero"]')
      expect(button.get('.menu-button-label').text()).toBe('Mes héros')
      expect(button.attributes('disabled')).toBeDefined()
      await button.trigger('click')
      expect(wrapper.emitted('hero')).toBeUndefined()
    })
  })
})

describe('MenuScreen : nouveaux raids', () => {
  const profile = (newRaids: number): Profile => ({ username: 'Alice', hero: 'sword', gold: 0, wood: 0, stone: 0, workshop: WORKSHOP, heroes: HERO_PROGRESS, level: 1, trophies: 100, newRaids, tutorialSeen: true, castle: null })
  const journal = (newRaids: number) => mount(MenuScreen, { props: { canEdit: true, canRaidOthers: true, profile: profile(newRaids) } }).get('[data-action="journal"]')

  test('pas de pastille sans nouveau raid', () => {
    expect(journal(0).find('.menu-badge').exists()).toBe(false)
    expect(journal(0).text()).toContain('Raids subis et lancés.')
  })

  test.each([
    [1, '1', 'Un nouveau raid contre ton château !'],
    [3, '3', '3 nouveaux raids contre ton château !'],
    [12, '9+', '12 nouveaux raids contre ton château !'],
  ])('%i raid(s) : pastille « %s » et texte', (count, badge, label) => {
    expect(journal(count).get('.menu-badge').text()).toBe(badge)
    expect(journal(count).text()).toContain(label)
  })
})

describe('MenuScreen : amélioration possible', () => {
  const profile = (level: number, gold: number, wood: number, stone: number): Profile => ({ username: 'Alice', hero: 'sword', gold, wood, stone, workshop: WORKSHOP, heroes: HERO_PROGRESS, level, trophies: 100, newRaids: 0, tutorialSeen: true, castle: null })
  const workshop = (p: Profile) => mount(MenuScreen, { props: { canEdit: true, canRaidOthers: true, profile: p } }).get('[data-action="workshop"]')

  test('pastille et texte quand l’or, le bois et la pierre suffisent', () => {
    const next = nextUpgrade(5)!
    const button = workshop(profile(5, next.gold, next.wood, next.stone))
    expect(button.find('.menu-badge svg[data-icon="arrowUp"]').exists()).toBe(true)
    expect(button.text()).toContain('Ton château peut passer au niveau 6 !')
  })

  test.each([
    ['or', 1, 0, 0],
    ['bois', 0, 1, 0],
    ['pierre', 0, 0, 1],
  ])('pas de pastille s’il manque un peu de %s', (_, gold, wood, stone) => {
    const next = nextUpgrade(5)!
    const button = workshop(profile(5, next.gold - gold, next.wood - wood, next.stone - stone))
    expect(button.find('.menu-badge').exists()).toBe(false)
    expect(button.text()).toContain('Niveau 5 : améliore ton château.')
  })

  test('pas de pastille au niveau maximum', () => {
    expect(workshop(profile(MAX_LEVEL, 1_000_000, 5000, 5000)).find('.menu-badge').exists()).toBe(false)
  })
})

describe('MenuScreen : citadelle', () => {
  const profile = (shieldUntil: string | null, treasure = 250, treasureCap = 1000): Profile => ({
    username: 'Alice', hero: 'sword', gold: 0, wood: 0, stone: 0, workshop: WORKSHOP, heroes: HERO_PROGRESS, level: 1, trophies: 100, newRaids: 0, tutorialSeen: true,
    castle: { id: 'a', treasure, treasureCap, shieldUntil },
  })
  const show = (p: Profile) => mount(MenuScreen, { props: { canEdit: true, canRaidOthers: true, profile: p, now: new Date('2026-12-08T12:00:00.000Z') } })

  test('les entrées n’ont pas de numéro', () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true })
    expect(wrapper.find('.menu-button-num').exists()).toBe(false)
    for (const b of wrapper.findAll('.menu-button')) expect(b.text()).not.toMatch(/^\s*0\d/)
  })

  test('le titre et la devise sont affichés', () => {
    const wrapper = buttons({ canEdit: true, canRaidOthers: true })
    expect(wrapper.get('.menu-title').text()).toBe('Pylfaur')
    expect(wrapper.get('.menu-subtitle').text()).toBe('Bâtis · Piège · Pille')
  })

  test('la jauge du trésor suit l’or du château', () => {
    const meter = (p: Profile) => show(p).get('.menu-castle-meter i').attributes('style')
    expect(meter(profile(null, 250, 1000))).toContain('width: 25%')
    expect(meter(profile(null, 1000, 1000))).toContain('width: 100%')
    expect(meter(profile(null, 5000, 1000))).toContain('width: 100%')
    expect(meter(profile(null, 0, 0))).toContain('width: 0%')
  })

  test.each([
    [null, 'Exposé', 'exposed'],
    ['2026-12-08T13:00:00.000Z', 'Protégé', 'shielded'],
  ])('bouclier %s : étiquette « %s »', (shieldUntil, tag, kind) => {
    const status = show(profile(shieldUntil)).get('.menu-castle')
    expect(status.get('.menu-castle-tag').text()).toBe(tag)
    expect(status.attributes('data-kind')).toBe(kind)
  })

  test('sans château publié : étiquette « Aucun » et pas de jauge', () => {
    const wrapper = show({ ...profile(null), castle: null })
    expect(wrapper.get('.menu-castle-tag').text()).toBe('Aucun')
    expect(wrapper.get('.menu-castle-meter i').attributes('style')).toContain('width: 0%')
  })
})

describe('MenuScreen : aide', () => {
  test('le « ? » rouvre le tutoriel', async () => {
    const wrapper = mount(MenuScreen, { props: { canEdit: true, canRaidOthers: true, username: 'Alice' } })
    const button = wrapper.get('[data-action="help"]')
    expect(button.attributes('aria-label')).toBe('Comment jouer')
    await button.trigger('click')
    expect(wrapper.emitted('help')).toHaveLength(1)
  })
})

describe('MenuScreen : retours des joueurs', () => {
  const profile = (extra: Partial<Profile> = {}): Profile => ({ username: 'Alice', hero: 'sword', gold: 0, wood: 0, stone: 0, workshop: WORKSHOP, heroes: HERO_PROGRESS, level: 1, trophies: 100, newRaids: 0, tutorialSeen: true, castle: null, ...extra })
  const menu = (p: Profile | null, username = 'Alice') => mount(MenuScreen, { props: { canEdit: true, canRaidOthers: true, username, profile: p } })

  test('chaque joueur connecté a le bouton « Donner mon avis », qui ouvre le formulaire', async () => {
    const wrapper = menu(profile())
    await wrapper.get('[data-action="feedback"]').trigger('click')
    expect(wrapper.emitted('feedback')).toHaveLength(1)
    expect(menu(profile(), '').find('[data-action="feedback"]').exists()).toBe(false)
  })

  test('un joueur simple ne voit pas le bouton de la page admin', () => {
    expect(menu(profile()).find('[data-action="admin"]').exists()).toBe(false)
    expect(menu(profile({ isAdmin: false })).find('[data-action="admin"]').exists()).toBe(false)
    expect(menu(null).find('[data-action="admin"]').exists()).toBe(false)
  })

  test('l’admin voit le bouton avec le nombre de retours à traiter', async () => {
    const wrapper = menu(profile({ isAdmin: true, pendingFeedback: 3 }))
    const button = wrapper.get('[data-action="admin"]')
    expect(button.text()).toContain('Retours des joueurs')
    expect(button.text()).toContain('3 retours à traiter.')
    expect(button.get('[data-test="admin-badge"]').text()).toBe('3')
    await button.trigger('click')
    expect(wrapper.emitted('admin')).toHaveLength(1)
  })

  test('un seul retour, rien à traiter, beaucoup à traiter', () => {
    expect(menu(profile({ isAdmin: true, pendingFeedback: 1 })).get('[data-action="admin"]').text()).toContain('Un retour à traiter.')
    const none = menu(profile({ isAdmin: true, pendingFeedback: 0 })).get('[data-action="admin"]')
    expect(none.text()).toContain('Rien à traiter.')
    expect(none.find('[data-test="admin-badge"]').exists()).toBe(false)
    expect(menu(profile({ isAdmin: true, pendingFeedback: 42 })).get('[data-test="admin-badge"]').text()).toBe('9+')
  })
})

describe('MenuScreen · raccourcis', () => {
  test('le portrait et le blason ouvrent les mêmes écrans que les entrées du menu', async () => {
    const profile: Profile = { username: 'Alice', hero: 'mage', gold: 0, wood: 0, stone: 0, workshop: WORKSHOP, heroes: HERO_PROGRESS, level: 1, trophies: 100, newRaids: 0, tutorialSeen: true, castle: null }
    const wrapper = buttons({ profile, canEdit: true, canRaidOthers: true })
    expect(wrapper.find('[data-action="raid"] [data-icon="chevron"]').exists()).toBe(false)
    expect(wrapper.get('.menu-avatar img').attributes('src')).toBe('/tokens/hero-mage.webp')
    await wrapper.get('.menu-player').trigger('click')
    await wrapper.get('.menu-castle').trigger('click')
    expect(wrapper.emitted('hero')).toHaveLength(1)
    expect(wrapper.emitted('edit')).toHaveLength(1)
    await wrapper.setProps({ canEdit: false })
    expect(wrapper.get('.menu-castle').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })
})
