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

const inspect = (wrapper: ReturnType<typeof show>, id: HeroId) =>
  wrapper.get(`.hero-thumbnail[data-hero="${id}"]`).trigger('click')

describe('HeroScreen', () => {
  test('affiche les trois miniatures et une seule fiche détaillée', async () => {
    const wrapper = show({ hero: 'sword' })
    expect(wrapper.findAll('.hero-thumbnail')).toHaveLength(3)
    for (const id of HERO_IDS) {
      await inspect(wrapper, id)
      const fiche = wrapper.get('.hero-dossier')
      expect(fiche.text()).toContain(HERO_INFO[id].role)
      expect(fiche.text()).toContain(`${HEROES[id].maxHp} PV`)
      expect(fiche.text()).toContain(HERO_INFO[id].attack)
      expect(fiche.text()).toContain(`Fort contre ${HERO_INFO[HERO_INFO[id].strongAgainst].name}`)
      expect(fiche.findAll('.hero-slot')).toHaveLength(3)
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
    await inspect(wrapper, 'mage')
    expect(range('mage')).toBe('Portée 3 cases')
    expect(impact()).toBe('Rayon d’impact 1 case')
    await inspect(wrapper, 'archer')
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

  test('les compétences montrent leur icône, leur effet et leur recharge', async () => {
    const wrapper = show({ hero: 'sword' })
    for (const id of HERO_IDS) {
      await inspect(wrapper, id)
      const lines = wrapper.findAll('.hero-slot')
      lines.forEach((line, i) => {
        const skill = HERO_INFO[id].skills[i]!
        expect(line.find('.hero-skill-icon svg').attributes('data-icon')).toBe(skill.icon)
        expect(line.text()).toContain(skill.name)
        expect(line.text()).toContain(skill.description)
      })
    }
    await inspect(wrapper, 'archer')
    expect(wrapper.get('[data-slot="1"] .hero-slot-cooldown').text()).toContain('6 s')
    expect(wrapper.get('[data-slot="3"] .hero-slot-cooldown').text()).toContain('14 s')
  })

  test('consulter une autre fiche conserve le favori jusqu’au clic explicite', async () => {
    const wrapper = show({ hero: 'sword' })
    await inspect(wrapper, 'mage')
    expect(wrapper.get('.hero-thumbnail[data-hero="mage"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('.hero-thumbnail[data-hero="sword"]').text()).toContain('Par défaut')
    expect(wrapper.emitted('default')).toBeUndefined()
    await wrapper.get('[data-action="default"]').trigger('click')
    expect(wrapper.emitted('default')).toEqual([['mage']])
  })

  test('pendant un enregistrement, la consultation reste disponible', async () => {
    const wrapper = show({ hero: 'sword', busy: true })
    await inspect(wrapper, 'mage')
    expect(wrapper.get('.hero-dossier').attributes('data-hero')).toBe('mage')
    expect(wrapper.get('[data-action="default"]').attributes('disabled')).toBeDefined()
  })

  test('affiche l’erreur et le retour au menu', async () => {
    const wrapper = show({ hero: 'sword', error: 'Serveur injoignable' })
    expect(wrapper.get('.list-error').text()).toBe('Serveur injoignable')
    await wrapper.get('[data-action="back"]').trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })

  test('les miniatures réutilisent les jetons des héros', () => {
    const wrapper = show({ hero: 'sword' })
    for (const id of HERO_IDS) {
      const img = wrapper.get(`.hero-thumbnail[data-hero="${id}"] img`)
      expect(img.attributes('src')).toBe(`/tokens/hero-${id}.webp`)
      expect(img.attributes('alt')).toBe('')
    }
  })
})

describe('HeroScreen : expérience', () => {
  const progress: Record<HeroId, HeroState> = {
    sword: { ...HERO_PROGRESS.sword, xp: 80, level: 2, cap: 5, xpInLevel: 28, xpForNext: 64, blocked: false },
    archer: { ...HERO_PROGRESS.archer, xp: 500, level: 5, cap: 5, xpInLevel: 100, xpForNext: 100, blocked: true },
    mage: { ...HERO_PROGRESS.mage, xp: 20000, level: 50, cap: 50, xpInLevel: 0, xpForNext: 0, blocked: false },
  }
  const card = (id: 'sword' | 'archer' | 'mage') => show({ hero: id, progress }).get('.hero-dossier')

  test('chaque héros a sa barre : niveau, avancée dans le niveau, expérience restante', () => {
    expect(card('sword').get('[data-test="level"]').text()).toBe('Niveau 2')
    expect(card('sword').get('[data-test="xp-text"]').text()).toBe('28 / 64 XP')
    const bar = card('sword').get('[role="progressbar"]')
    expect([bar.attributes('aria-valuenow'), bar.attributes('aria-valuemax')]).toEqual(['28', '64'])
    expect(card('sword').get('.hero-xp-bar i').attributes('style')).toContain('width: 44%')
  })

  test('un compte neuf : niveau 1, barre vide', () => {
    for (const id of HERO_IDS) {
      const c = show({ hero: id }).get('.hero-dossier')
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
    expect(wrapper.find('.hero-dossier[data-hero="sword"] [data-test="held"]').exists()).toBe(true)
  })
})

describe('HeroScreen : arbre de talents', () => {
  test('chaque carte a son bouton, qui ouvre l’arbre de ce héros', async () => {
    const wrapper = show({ hero: 'sword' })
    await inspect(wrapper, 'mage')
    expect(wrapper.findAll('[data-action="talents"]')).toHaveLength(1)
    await wrapper.get('[data-action="talents"][data-hero="mage"]').trigger('click')
    expect(wrapper.emitted('talents')).toEqual([['mage']])
    expect(wrapper.emitted('default')).toBeUndefined()
  })

  test('la pastille du bouton affiche les points disponibles', async () => {
    const progress: Record<HeroId, HeroState> = {
      sword: { ...HERO_PROGRESS.sword, points: { total: 4, spent: 0 } },
      archer: { ...HERO_PROGRESS.archer, points: { total: 5, spent: 4 } },
      mage: { ...HERO_PROGRESS.mage, points: { total: 6, spent: 6 } },
    }
    const wrapper = show({ hero: 'sword', progress })
    const badge = () => wrapper.find('[data-action="talents"] [data-test="free-points"]')
    expect(badge().text()).toBe('4 points à dépenser')
    await inspect(wrapper, 'archer')
    expect(badge().text()).toBe('1 point à dépenser')
    await inspect(wrapper, 'mage')
    expect(badge().exists()).toBe(false)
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
    await inspect(w, hero)
    await slot(w, hero, n).trigger('click')
    return w
  }

  test('chaque fiche a ses trois emplacements, avec la compétence équipée', async () => {
    const w = show({ hero: 'archer' })
    for (const id of HERO_IDS) {
      await inspect(w, id)
      expect(w.findAll(`[data-hero="${id}"].hero-slot`)).toHaveLength(3)
      expect(slot(w, id, 1).text()).toContain(HERO_INFO[id].skills[0].name)
    }
    expect(w.find('[data-test="picker"]').exists()).toBe(false)
  })

  test('la carte et l’emplacement montrent la compétence équipée, pas celle de base', () => {
    const w = show({ hero: 'archer', progress: withArcher({ slots: [1, 0, 0], talents: OWNED }) })
    expect(slot(w, 'archer', 1).text()).toContain('Repli')
    expect(w.get('.hero-dossier[data-hero="archer"]').text()).toContain('Repli')
    expect(w.get('.hero-dossier[data-hero="archer"]').text()).not.toContain('Roulade')
  })

  test('toucher un emplacement ouvre le choix des trois compétences, avec l’état de chacune', async () => {
    const w = await open(show({ hero: 'archer', progress: withArcher({ slots: [0, 0, 0], talents: OWNED }) }), 'archer', 1)
    const picker = w.get('[data-test="picker"]')
    expect(picker.text()).toContain('Compétence 1')
    expect(w.find('.hero-stats').exists()).toBe(true)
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

  test('le retour réaffiche les compétences de la fiche consultée', async () => {
    const w = await open(show({ hero: 'archer' }), 'archer', 3)
    await w.get('[data-action="close"]').trigger('click')
    expect(w.find('[data-test="picker"]').exists()).toBe(false)
    expect(slot(w, 'archer', 3).text()).toContain('Désamorçage')
  })

  test('pendant une demande, les emplacements sont bloqués', () => {
    const w = show({ hero: 'archer', busy: true })
    expect(slot(w, 'archer', 1).attributes('disabled')).toBeDefined()
  })

  test('choisir une compétence ne choisit pas le héros', async () => {
    const w = await open(show({ hero: 'sword', progress: withArcher({ slots: [0, 0, 0], talents: OWNED }) }), 'archer', 1)
    await w.get('[data-option="1"] [data-action="equip"]').trigger('click')
    expect(w.emitted('default')).toBeUndefined()
  })
})
