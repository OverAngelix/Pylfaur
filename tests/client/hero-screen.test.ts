import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { HERO_IDS, HERO_SKILLS, HEROES, createRaid, demoRoom } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'
import type { HeroState } from '../../client/src/profile-api.ts'
import HeroScreen from '../../client/src/screens/HeroScreen.vue'
import { HERO_PROGRESS } from './profile-fixture.ts'
import { HERO_INFO } from '../../client/src/hero-info.ts'

const show = (props: { hero: 'sword' | 'archer' | 'mage'; busy?: boolean; error?: string; progress?: typeof HERO_PROGRESS }) =>
  mount(HeroScreen, { props: { progress: HERO_PROGRESS, ...props } })

describe('HeroScreen', () => {
  test('une carte par classe avec nom, rôle, points de vie, vitesse et compétences', () => {
    const wrapper = show({ hero: 'sword' })
    const cards = wrapper.findAll('.hero-card')
    expect(cards).toHaveLength(3)
    for (const id of HERO_IDS) {
      const card = wrapper.get(`[data-hero="${id}"].hero-card`)
      expect(card.text()).toContain(HERO_INFO[id].name)
      expect(card.text()).toContain(HERO_INFO[id].role)
      expect(card.text()).toContain(`${HEROES[id].maxHp} PV`)
      for (const skill of HERO_INFO[id].skills) expect(card.text()).toContain(skill.name)
    }
  })

  test('les PV affichés suivent les talents et correspondent à ceux du raid', async () => {
    const wrapper = show({ hero: 'sword' })
    const build = { ...HERO_PROGRESS.sword.build, talents: ['g0R0'] }
    const hp = createRaid(demoRoom(), 1, 'sword', build).hero.hp
    expect(hp).toBeGreaterThan(HEROES.sword.maxHp)
    await wrapper.setProps({ progress: { ...HERO_PROGRESS, sword: { ...HERO_PROGRESS.sword, build } } })
    expect(wrapper.get('[data-hero="sword"] .chip-hp').text()).toBe(`${hp} PV`)
    await wrapper.setProps({ progress: HERO_PROGRESS })
    expect(wrapper.get('[data-hero="sword"] .chip-hp').text()).toBe(`${HEROES.sword.maxHp} PV`)
  })

  test('affiche la portée et la vitesse après talents et distingue le rayon d’impact du mage', async () => {
    const wrapper = show({ hero: 'archer' })
    const impact = () => wrapper.get('[data-hero="mage"] .hero-stats .chip-impact').text()
    const range = (id: HeroId) => wrapper.get(`[data-hero="${id}"] .hero-stats .chip-range`).text()
    const speed = () => wrapper.get('[data-hero="archer"] .hero-stats .chip-speed').text()
    expect(speed()).toBe('4,5 cases/s')
    expect(range('archer')).toBe('Portée 4 cases')
    expect(range('mage')).toBe('Portée 3 cases')
    expect(impact()).toBe('Rayon d’impact 1 case')
    const archer = HERO_PROGRESS.archer
    await wrapper.setProps({
      progress: { ...HERO_PROGRESS, archer: { ...archer, build: { ...archer.build, talents: ['g2L0', 'g2L1', 'g2L2', 'g0L0'] } } },
    })
    expect(range('archer')).toBe('Portée 5,08 cases')
    expect(speed()).toBe('4,7 cases/s')
  })

  test('le rayon d’impact du mage suit les achats et le remboursement', async () => {
    const wrapper = show({ hero: 'mage' })
    const mage = HERO_PROGRESS.mage
    const impact = () => wrapper.get('.chip-impact').text()
    const setTalents = (talents: string[]) => wrapper.setProps({
      progress: { ...HERO_PROGRESS, mage: { ...mage, build: { ...mage.build, talents } } },
    })
    await setTalents(['g0R0', 'g0R1', 'g0R2', 'impactWide'])
    expect(impact()).toBe('Rayon d’impact 1,25 case')
    await setTalents(['g0R0', 'g0R1', 'g0R2', 'impactWide', 'impactWave'])
    expect(impact()).toBe('Rayon d’impact 1,5 case')
    await setTalents(['g0R0', 'g0R1', 'g0R2', 'impactWide'])
    expect(impact()).toBe('Rayon d’impact 1,25 case')
  })

  test('chaque compétence est précédée de son icône, la même que dans le raid, et décrite au survol', () => {
    const wrapper = show({ hero: 'sword' })
    for (const id of HERO_IDS) {
      const lines = wrapper.get(`[data-hero="${id}"].hero-card`).findAll('.hero-slot')
      expect(lines).toHaveLength(3)
      lines.forEach((line, i) => {
        expect(line.find('.hero-skill-icon svg').attributes('data-icon')).toBe(HERO_INFO[id].skills[i]!.icon)
        expect(line.text()).toContain(HERO_INFO[id].skills[i]!.name)
        expect(line.attributes('title')).toBe(HERO_INFO[id].skills[i]!.description)
      })
    }
  })

  test('les temps de recharge sont affichés en secondes', () => {
    const text = show({ hero: 'archer' }).get('[data-hero="archer"].hero-card').text()
    expect(text).toContain('Roulade')
    expect(text).toContain('6 s')
    expect(text).toContain('14 s')
    expect(text).not.toMatch(/\d · \d+ s/)
  })

  test('la carte dit que les compétences se changent', () => {
    const card = show({ hero: 'sword' }).get('[data-hero="mage"].hero-card')
    expect(card.get('.hero-section').text()).toBe('Compétences Clique pour changer')
  })

  test('tout ce qui sert à jouer tient sur la carte : arbre, trois compétences, expérience et attaque', () => {
    const card = show({ hero: 'sword' }).get('[data-hero="mage"].hero-card')
    expect(card.find('[data-action="talents"]').exists()).toBe(true)
    expect(card.findAll('.hero-slot')).toHaveLength(3)
    expect(card.find('[data-test="xp"]').exists()).toBe(true)
    expect(card.get('.hero-attack').text()).toContain(HERO_INFO.mage.attack)
  })

  test('le héros choisi est marqué, pas les autres', () => {
    const wrapper = show({ hero: 'mage' })
    expect(wrapper.get('[data-hero="mage"].hero-card').attributes('data-chosen')).toBe('true')
    expect(wrapper.get('[data-hero="mage"].hero-card').text()).toContain('choisi')
    expect(wrapper.get('[data-hero="sword"].hero-card').attributes('data-chosen')).toBe('false')
    expect(wrapper.findAll('.hero-chosen-mark')).toHaveLength(1)
  })

  test('cliquer sur le portrait d’une carte envoie le héros', async () => {
    const wrapper = show({ hero: 'sword' })
    await wrapper.get('[data-hero="archer"].hero-card .hero-select').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['archer']])
  })

  test('occupé : les cartes sont grisées et n’envoient rien', async () => {
    const wrapper = show({ hero: 'sword', busy: true })
    expect(wrapper.get('.hero-select').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-hero="mage"].hero-card .hero-select').trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  test('affiche l’erreur et le retour au menu', async () => {
    const wrapper = show({ hero: 'sword', error: 'Serveur injoignable' })
    expect(wrapper.get('.list-error').text()).toBe('Serveur injoignable')
    await wrapper.get('[data-action="back"]').trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })

  test('rappelle le triangle des classes', () => {
    const wrapper = show({ hero: 'sword' })
    expect(wrapper.get('[data-hero="archer"].hero-card').text()).toContain('Fort contre : Épéiste')
    expect(wrapper.get('[data-hero="sword"].hero-card').text()).toContain('Fort contre : Mage')
    expect(wrapper.get('[data-hero="mage"].hero-card').text()).toContain('Fort contre : Archer')
  })
})

describe('HeroScreen : portraits', () => {
  test('chaque carte montre le portrait de son héros, décoratif et chargé à la demande', () => {
    const wrapper = show({ hero: 'sword' })
    for (const id of HERO_IDS) {
      const img = wrapper.get(`[data-hero="${id}"].hero-card .hero-portrait`)
      expect(img.attributes('src')).toBe(`/portraits/${id}.webp`)
      expect(img.attributes('alt')).toBe('')
      expect(img.attributes('loading')).toBe('lazy')
      expect(wrapper.get(`[data-hero="${id}"].hero-card .hero-figure`).attributes('aria-hidden')).toBe('true')
    }
  })

  test('le nom reste lisible par un lecteur d’écran malgré l’image décorative', () => {
    const card = show({ hero: 'mage' }).get('[data-hero="mage"].hero-card')
    expect(card.get('.hero-name').text()).toBe('Mage')
    expect(card.get('.hero-role').text()).toBe('Polyvalent, dégâts de zone')
  })
})

describe('HeroScreen : expérience', () => {
  const progress: Record<HeroId, HeroState> = {
    sword: { ...HERO_PROGRESS.sword, xp: 80, level: 2, cap: 5, xpInLevel: 28, xpForNext: 64, blocked: false },
    archer: { ...HERO_PROGRESS.archer, xp: 500, level: 5, cap: 5, xpInLevel: 100, xpForNext: 100, blocked: true },
    mage: { ...HERO_PROGRESS.mage, xp: 20000, level: 50, cap: 50, xpInLevel: 0, xpForNext: 0, blocked: false },
  }
  const card = (id: 'sword' | 'archer' | 'mage') => show({ hero: 'sword', progress }).get(`[data-hero="${id}"].hero-card`)

  test('chaque héros a sa barre : niveau, avancée dans le niveau, expérience restante', () => {
    expect(card('sword').get('[data-test="level"]').text()).toBe('Niveau 2')
    expect(card('sword').get('[data-test="xp-text"]').text()).toBe('28 / 64 XP')
    const bar = card('sword').get('[role="progressbar"]')
    expect([bar.attributes('aria-valuenow'), bar.attributes('aria-valuemax')]).toEqual(['28', '64'])
    expect(card('sword').get('.hero-xp-bar i').attributes('style')).toContain('width: 44%')
  })

  test('un compte neuf : niveau 1, barre vide', () => {
    const wrapper = show({ hero: 'sword' })
    for (const id of HERO_IDS) {
      const c = wrapper.get(`[data-hero="${id}"].hero-card`)
      expect(c.get('[data-test="level"]').text()).toBe('Niveau 1')
      expect(c.get('.hero-xp-bar i').attributes('style')).toContain('width: 0%')
    }
  })

  test('retenu par le château : barre pleine, et le dit avec le niveau du plafond', () => {
    expect(card('archer').get('.hero-xp-bar i').attributes('style')).toContain('width: 100%')
    expect(card('archer').get('[data-test="held"]').text()).toContain('Niveau maximal du château (5)')
    expect(card('archer').get('[data-test="xp"]').attributes('data-blocked')).toBe('true')
    expect(card('sword').find('[data-test="held"]').exists()).toBe(false)
  })

  test('niveau 50 : « Niveau maximum », pas de message de plafond', () => {
    expect(card('mage').get('[data-test="xp-text"]').text()).toBe('Niveau maximum')
    expect(card('mage').find('[data-test="held"]').exists()).toBe(false)
  })

  test('au plafond sans expérience en trop : le message est là aussi', () => {
    const atCap = { ...progress, sword: { ...progress.sword, xp: 290, level: 5, cap: 5, xpInLevel: 10, xpForNext: 100, blocked: false } }
    const wrapper = show({ hero: 'sword', progress: atCap })
    expect(wrapper.find('[data-hero="sword"].hero-card [data-test="held"]').exists()).toBe(true)
  })
})

describe('HeroScreen : arbre de talents', () => {
  test('chaque carte a son bouton, qui ouvre l’arbre de ce héros', async () => {
    const wrapper = show({ hero: 'sword' })
    expect(wrapper.findAll('[data-action="talents"]')).toHaveLength(3)
    await wrapper.get('[data-action="talents"][data-hero="mage"]').trigger('click')
    expect(wrapper.emitted('talents')).toEqual([['mage']])
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  test('une pastille compte les points à dépenser, au pluriel seulement s’il y en a plusieurs', () => {
    const progress: Record<HeroId, HeroState> = {
      sword: { ...HERO_PROGRESS.sword, points: { total: 4, spent: 0 } },
      archer: { ...HERO_PROGRESS.archer, points: { total: 5, spent: 4 } },
      mage: { ...HERO_PROGRESS.mage, points: { total: 6, spent: 6 } },
    }
    const wrapper = show({ hero: 'sword', progress })
    const badge = (id: HeroId) => wrapper.find(`[data-action="talents"][data-hero="${id}"] [data-test="free-points"]`)
    expect(badge('sword').text()).toBe('4 points à dépenser')
    expect(badge('archer').text()).toBe('1 point à dépenser')
    expect(badge('mage').exists()).toBe(false)
  })
})

describe('HeroScreen : le choix des compétences', () => {
  const OWNED = ['roll.cd', 'roll.p1', 'retreat']
  const withArcher = (build: { slots: [number, number, number]; talents: string[] }): Record<HeroId, HeroState> => ({
    ...HERO_PROGRESS,
    archer: { ...HERO_PROGRESS.archer, build },
  })
  const slot = (w: ReturnType<typeof show>, hero: HeroId, n: number) => w.get(`[data-hero="${hero}"][data-slot="${n}"].hero-slot`)
  const open = async (w: ReturnType<typeof show>, hero: HeroId, n: number) => {
    await slot(w, hero, n).trigger('click')
    return w
  }

  test('chaque carte a ses trois emplacements, avec la compétence équipée', () => {
    const w = show({ hero: 'archer' })
    for (const id of HERO_IDS) {
      expect(w.findAll(`[data-hero="${id}"].hero-slot`)).toHaveLength(3)
      expect(slot(w, id, 1).text()).toContain(HERO_INFO[id].skills[0].name)
    }
    expect(w.find('[data-test="picker"]').exists()).toBe(false)
  })

  test('la carte et l’emplacement montrent la compétence équipée, pas celle de base', () => {
    const w = show({ hero: 'archer', progress: withArcher({ slots: [1, 0, 0], talents: OWNED }) })
    expect(slot(w, 'archer', 1).text()).toContain('Repli')
    expect(w.get('[data-hero="archer"].hero-card').text()).toContain('Repli')
    expect(w.get('[data-hero="archer"].hero-card').text()).not.toContain('Roulade')
  })

  test('toucher un emplacement ouvre le choix des trois compétences, avec l’état de chacune', async () => {
    const w = await open(show({ hero: 'archer', progress: withArcher({ slots: [0, 0, 0], talents: OWNED }) }), 'archer', 1)
    const picker = w.get('[data-test="picker"]')
    expect(picker.attributes('role')).toBe('dialog')
    expect(picker.text()).toContain('Archer · compétence 1')
    const choices = picker.findAll('.hero-choice')
    expect(choices.map((c) => c.attributes('data-state'))).toEqual(['equipped', 'ready', 'locked'])
    expect(choices.map((c) => c.get('strong').text())).toEqual(['Roulade', 'Repli', 'Camouflage'])
  })

  test('équiper une compétence débloquée demande au parent de changer l’emplacement, et ferme la fenêtre', async () => {
    const w = await open(show({ hero: 'archer', progress: withArcher({ slots: [0, 1, 2], talents: OWNED }) }), 'archer', 1)
    await w.get('[data-option="1"] [data-action="equip"]').trigger('click')
    expect(w.emitted('equip')).toEqual([['archer', [1, 1, 2]]])
    expect(w.find('[data-test="picker"]').exists()).toBe(false)
  })

  test('une compétence pas débloquée renvoie à l’arbre de ce héros', async () => {
    const w = await open(show({ hero: 'sword' }), 'archer', 2)
    await w.get('[data-option="1"] [data-action="unlock"]').trigger('click')
    expect(w.emitted('talents')).toEqual([['archer']])
    expect(w.emitted('equip')).toBeUndefined()
    expect(w.find('[data-test="picker"]').exists()).toBe(false)
  })

  test('une compétence qui n’existe pas encore est « Bientôt », avec son nom', async () => {
    // Toutes les compétences existent maintenant : on en retire une le temps du test, comme à l'époque où elles arrivaient classe par classe.
    const options = HERO_SKILLS.mage[0] as unknown as unknown[]
    const removed = options.pop()
    try {
      const w = await open(show({ hero: 'mage' }), 'mage', 1)
      const soon = w.findAll('[data-state="soon"]')
      expect(soon).toHaveLength(1)
      expect(soon[0]!.text()).toContain('Chaîne d’éclair')
      expect(soon[0]!.find('[data-test="soon"]').text()).toBe('Bientôt')
    } finally {
      options.push(removed)
    }
  })

  test('la fenêtre se ferme par « Fermer » ou en touchant à côté', async () => {
    const w = await open(show({ hero: 'archer' }), 'archer', 3)
    await w.get('[data-action="close"]').trigger('click')
    expect(w.find('[data-test="picker"]').exists()).toBe(false)
    await open(w, 'archer', 3)
    await w.get('[data-test="picker"]').trigger('click')
    expect(w.find('[data-test="picker"]').exists()).toBe(false)
  })

  test('pendant une demande, les emplacements sont bloqués', () => {
    const w = show({ hero: 'archer', busy: true })
    expect(slot(w, 'archer', 1).attributes('disabled')).toBeDefined()
  })

  test('choisir une compétence ne choisit pas le héros', async () => {
    const w = await open(show({ hero: 'sword', progress: withArcher({ slots: [0, 0, 0], talents: OWNED }) }), 'archer', 1)
    await w.get('[data-option="1"] [data-action="equip"]').trigger('click')
    expect(w.emitted('select')).toBeUndefined()
  })
})
