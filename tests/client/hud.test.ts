import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { HERO_IDS, HEROES, RAID_MAX_SECONDS, RAID_MAX_TICKS, TICK_RATE, createRaid, demoRoom } from '@pylfaur/sim'
import { Hud, LOW_HP_RATIO, URGENT_SECONDS, formatTime, secondsLeft, settlementText, verificationText } from '../../client/src/ui/hud.ts'

describe('formatTime', () => {
  test('affiche le temps restant en m:ss', () => {
    expect(formatTime(0)).toBe('2:30')
    expect(formatTime(30)).toBe('2:29')
    expect(formatTime(60 * 30)).toBe('1:30')
    expect(formatTime(RAID_MAX_TICKS - 1)).toBe('0:01')
    expect(formatTime(RAID_MAX_TICKS)).toBe('0:00')
    expect(formatTime(RAID_MAX_TICKS + 500)).toBe('0:00')
  })
})

describe('secondsLeft', () => {
  test('secondes restantes, arrondies au-dessus, jamais négatives', () => {
    expect(secondsLeft(0)).toBe(150)
    expect(RAID_MAX_SECONDS).toBe(150)
    expect(secondsLeft(RAID_MAX_TICKS - 1)).toBe(1)
    expect(secondsLeft(RAID_MAX_TICKS + 100)).toBe(0)
  })
})

describe('verificationText', () => {
  test('un message par cas', () => {
    expect(verificationText({ kind: 'pending' })).toContain('Vérification')
    expect(verificationText({ kind: 'match' })).toContain('identique')
    expect(verificationText({ kind: 'mismatch' })).toContain('différent')
    expect(verificationText({ kind: 'error', message: 'Serveur injoignable' })).toContain('Serveur injoignable')
  })

  test('pas de pictogramme dans le texte : l’icône est un SVG à part', () => {
    for (const v of [{ kind: 'pending' }, { kind: 'match' }, { kind: 'mismatch' }, { kind: 'error', message: 'x' }] as const) {
      expect(verificationText(v)).not.toMatch(/[✔✖⚠]/u)
    }
  })
})

describe('settlementText', () => {
  const base = { loot: 0, attackerDelta: 0, attackerTrophies: 0, gold: 0, wood: 0, stone: 0, shielded: false }

  test('victoire : butin et trophées gagnés', () => {
    expect(settlementText({ ...base, loot: 200, attackerDelta: 25, attackerTrophies: 125, gold: 200, shielded: true })).toBe('Butin : +200 or · Trophées : +25 (125 au total)')
  })

  test('le bois et la pierre gagnés s’ajoutent au butin', () => {
    expect(settlementText({ ...base, loot: 600, wood: 4, stone: 4, attackerDelta: 25, attackerTrophies: 125 })).toBe(
      'Butin : +600 or · +4 bois · +4 pierre · Trophées : +25 (125 au total)',
    )
  })

  test('échec : aucun butin, trophées perdus avec un vrai signe moins', () => {
    expect(settlementText({ ...base, attackerDelta: -10, attackerTrophies: 15 })).toBe('Aucun butin · Trophées : −10 (15 au total)')
  })

  test('trophées déjà à 0 : inchangés', () => {
    expect(settlementText(base)).toBe('Aucun butin · Trophées inchangés (0)')
  })

  test('l’expérience gagnée s’affiche, même après un échec ; rien si elle est nulle', () => {
    const xp = { hero: 'archer' as const, gained: 34, total: 90, levelBefore: 2, level: 2 }
    expect(settlementText({ ...base, loot: 200, attackerDelta: 25, attackerTrophies: 125, xp })).toBe('Butin : +200 or · +34 XP · Trophées : +25 (125 au total)')
    expect(settlementText({ ...base, attackerDelta: -10, attackerTrophies: 15, xp: { ...xp, gained: 10 } })).toBe('Aucun butin · +10 XP · Trophées : −10 (15 au total)')
    expect(settlementText({ ...base, xp: { ...xp, gained: 0 } })).toBe('Aucun butin · Trophées inchangés (0)')
  })

  test('une montée de niveau est annoncée avec le nom du héros', () => {
    const xp = { hero: 'sword' as const, gained: 40, total: 60, levelBefore: 1, level: 2 }
    expect(settlementText({ ...base, xp })).toBe('Aucun butin · +40 XP · Épéiste niveau 2 ! · Trophées inchangés (0)')
  })

  test('un serveur qui n’annonce pas d’expérience : le verdict ne plante pas', () => {
    expect(() => settlementText({ ...base })).not.toThrow()
  })
})

describe('Hud (jsdom)', () => {
  let root: HTMLElement
  let hud: Hud
  const q = (selector: string) => root.querySelector(selector) as HTMLElement

  beforeEach(() => {
    root = document.createElement('div')
    document.body.append(root)
    hud = new Hud(root)
  })
  afterEach(() => root.remove())

  test('la barre de vie et le temps suivent l’état', () => {
    const state = createRaid(demoRoom(), 1)
    hud.update(state)
    const max = HEROES[state.heroId].maxHp
    expect(q('.hp-text').textContent).toBe(`${max} / ${max}`)
    expect(q('.hp-fill').style.width).toBe('100%')
    state.hero.hp = 40
    state.tick = 300
    hud.update(state)
    expect(parseFloat(q('.hp-fill').style.width)).toBeCloseTo((40 / max) * 100, 2)
    expect(q('.time').textContent).toBe('2:20')
  })

  test('barre de vie et chrono ont une icône SVG et passent en alerte', () => {
    expect(q('.hp svg[data-icon="heart"]')).not.toBeNull()
    expect(q('.time svg[data-icon="hourglass"]')).not.toBeNull()
    const state = createRaid(demoRoom(), 1)
    const max = HEROES[state.heroId].maxHp
    hud.update(state)
    expect(q('.hp').dataset.low).toBe('false')
    expect(q('.time').dataset.urgent).toBe('false')
    state.hero.hp = Math.floor(max * LOW_HP_RATIO) - 1
    state.tick = RAID_MAX_TICKS - URGENT_SECONDS * TICK_RATE
    hud.update(state)
    expect(q('.hp').dataset.low).toBe('true')
    expect(q('.time').dataset.urgent).toBe('true')
    expect(q('.time').textContent).toBe('0:10')
  })

  test('le verdict a un emblème, un titre et des pastilles par issue', () => {
    const state = createRaid(demoRoom(), 1)
    const icons = { won: 'trophy', dead: 'cross', timeout: 'hourglass' } as const
    for (const status of ['won', 'dead', 'timeout'] as const) {
      hud.showVerdict(status, state)
      expect(q('.verdict-emblem svg').getAttribute('data-icon')).toBe(icons[status])
      expect(q('.verdict-emblem').dataset.status).toBe(status)
      expect(q('.verdict-card').dataset.status).toBe(status)
      expect(root.querySelectorAll('.verdict-stats .chip svg')).toHaveLength(2)
    }
  })

  test('la vérification prend l’icône de son état et reste cachée tant qu’elle est vide', () => {
    const state = createRaid(demoRoom(), 1)
    hud.showVerdict('won', state)
    expect(q('.verdict-verification').dataset.kind).toBeUndefined()
    const expected = { pending: 'hourglass', match: 'check', mismatch: 'cross', error: 'alert' } as const
    for (const kind of ['pending', 'match', 'mismatch'] as const) {
      hud.setVerification({ kind })
      expect(q('.verdict-verification svg').getAttribute('data-icon')).toBe(expected[kind])
    }
    hud.setVerification({ kind: 'error', message: 'oups' })
    expect(q('.verdict-verification svg').getAttribute('data-icon')).toBe('alert')
    expect(q('.verdict-verification-text').textContent).toContain('oups')
  })

  test('le butin n’apparaît que s’il est renseigné', () => {
    const state = createRaid(demoRoom(), 1)
    hud.showVerdict('won', state)
    expect(q('.verdict-settlement').hidden).toBe(true)
    hud.setSettlement('Butin : +200 or')
    expect(q('.verdict-settlement').hidden).toBe(false)
    expect(q('.verdict-settlement').textContent).toBe('Butin : +200 or')
    hud.setSettlement(null)
    expect(q('.verdict-settlement').hidden).toBe(true)
  })

  test('le verdict est caché au départ, puis affiché avec le résultat', () => {
    expect(q('.verdict').hidden).toBe(true)
    const state = createRaid(demoRoom(), 1)
    state.tick = 114
    hud.showVerdict('won', state)
    expect(q('.verdict').hidden).toBe(false)
    expect(q('.verdict-title').textContent).toBe('Victoire !')
    expect(q('.verdict-stats').textContent).toContain('3,8 s')
    hud.hideVerdict()
    expect(q('.verdict').hidden).toBe(true)
  })

  test('chaque issue a son titre', () => {
    const state = createRaid(demoRoom(), 1)
    hud.showVerdict('dead', state)
    expect(q('.verdict-title').textContent).toBe('Défaite')
    hud.showVerdict('timeout', state)
    expect(q('.verdict-title').textContent).toBe('Temps écoulé')
  })

  test('la vérification du serveur s’affiche avec son état', () => {
    hud.setVerification({ kind: 'match' })
    expect(q('.verdict-verification').dataset.kind).toBe('match')
    expect(q('.verdict-verification').textContent).toContain('identique')
  })

  test('le bouton Rejouer appelle le rappel', () => {
    let clicks = 0
    hud.onReplay(() => clicks++)
    q('.replay-button').click()
    expect(clicks).toBe(1)
  })

  test('le bouton de sortie porte le texte demandé et appelle son rappel', () => {
    expect(q('.exit-button').textContent).toBe('Retour au menu')
    root.remove()
    root = document.createElement('div')
    document.body.append(root)
    const custom = new Hud(root, 'Retour à l’éditeur')
    let exits = 0
    custom.onExit(() => exits++)
    expect(q('.exit-button').textContent).toBe('Retour à l’éditeur')
    q('.exit-button').click()
    expect(exits).toBe(1)
  })

  test('afficher un verdict efface la vérification du raid précédent', () => {
    const state = createRaid(demoRoom(), 1)
    hud.setVerification({ kind: 'match' })
    hud.showVerdict('won', state)
    expect(q('.verdict-verification').textContent).toBe('')
    expect(q('.verdict-verification').dataset.kind).toBeUndefined()
  })

  test('dispose retire tous les éléments ajoutés à la page', () => {
    expect(root.children.length).toBeGreaterThan(0)
    hud.dispose()
    expect(root.children.length).toBe(0)
  })

  test('le bouton d’action est caché par défaut, apparaît avec un libellé et appelle son rappel', () => {
    expect(q('.action-button').hidden).toBe(true)
    let clicks = 0
    hud.onAction(() => clicks++)
    hud.setAction('Publier mon château')
    expect(q('.action-button').hidden).toBe(false)
    expect(q('.action-button').textContent).toBe('Publier mon château')
    q('.action-button').click()
    expect(clicks).toBe(1)
    hud.setAction(null)
    expect(q('.action-button').hidden).toBe(true)
  })

  test('le bouton d’action se grise et affiche son résultat', () => {
    hud.setAction('Publier')
    hud.setActionDisabled(true)
    expect((q('.action-button') as HTMLButtonElement).disabled).toBe(true)
    hud.setActionResult({ kind: 'ok', text: 'Château publié' })
    expect(q('.verdict-action-result').textContent).toBe('Château publié')
    expect(q('.verdict-action-result').dataset.kind).toBe('ok')
    hud.setActionResult({ kind: 'error', text: 'Refusé' })
    expect(q('.verdict-action-result').dataset.kind).toBe('error')
    hud.setActionResult(null)
    expect(q('.verdict-action-result').textContent).toBe('')
    expect(q('.verdict-action-result').dataset.kind).toBeUndefined()
  })

  test('un nouveau verdict efface l’action et son résultat précédents', () => {
    const state = createRaid(demoRoom(), 1)
    hud.setAction('Publier')
    hud.setActionResult({ kind: 'ok', text: 'Château publié' })
    hud.showVerdict('dead', state)
    expect(q('.action-button').hidden).toBe(true)
    expect(q('.verdict-action-result').textContent).toBe('')
  })

  test('l’indice se montre et se cache', () => {
    hud.setHint('Déplace-toi')
    expect(q('.hint').hidden).toBe(false)
    expect(q('.hint').textContent).toBe('Déplace-toi')
    hud.setHint(null)
    expect(q('.hint').hidden).toBe(true)
  })

  test('le règlement du serveur s’affiche au verdict et disparaît au raid suivant', () => {
    const state = createRaid(demoRoom(), 1)
    hud.showVerdict('won', state)
    expect(q('.verdict-settlement').textContent).toBe('')
    hud.setSettlement('Butin : +200 or · Trophées : +25 (25 au total)')
    expect(q('.verdict-settlement').textContent).toContain('+200 or')
    hud.showVerdict('dead', state)
    expect(q('.verdict-settlement').textContent).toBe('')
  })

  test('le bouton Rejouer peut être caché (raid dont la graine vient du serveur)', () => {
    expect(q('.replay-button').hidden).toBe(false)
    hud.setReplayVisible(false)
    expect(q('.replay-button').hidden).toBe(true)
    hud.setReplayVisible(true)
    expect(q('.replay-button').hidden).toBe(false)
  })

  test.each(HERO_IDS)('la barre de vie suit les points de vie maximum de la classe (%s)', (hero) => {
    const state = createRaid(demoRoom(), 1, hero)
    const max = HEROES[hero].maxHp
    hud.update(state)
    expect(q('.hp-text').textContent).toBe(`${max} / ${max}`)
    state.hero.hp = max / 2
    hud.update(state)
    expect(q('.hp-fill').style.width).toBe('50%')
    hud.showVerdict('dead', state)
    expect(q('.verdict-stats').textContent).toContain(`${max / 2} / ${max}`)
  })
})
