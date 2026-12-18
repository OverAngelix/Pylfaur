import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { HEROES, demoRoom } from '@pylfaur/sim'
import type { HeroId } from '@pylfaur/sim'

// Pas de WebGL en jsdom : on remplace seulement le moteur de rendu, tout le reste (scène, HUD, commandes) est réel.
vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>()
  class FakeRenderer {
    domElement = document.createElement('canvas')
    setPixelRatio() {}
    setSize() {}
    autoClear = true
    clear() {}
    render() {}
    dispose() {}
    forceContextLoss() {}
  }
  return { ...actual, WebGLRenderer: FakeRenderer }
})

const { LOOT_COUNT_DELAY_MS, LOOT_COUNT_MS, RaidGame } = await import('../../client/src/game/raid-game.ts')
const { SettingsStore } = await import('../../client/src/settings.ts')

type Game = InstanceType<typeof RaidGame>
// Accès aux détails internes utiles pour vérifier ce que le jeu fait réellement.
const inner = (game: Game) => game as unknown as { session: import('../../client/src/game/session.ts').RaidSession; frame: (now: number) => void; last: number }

let container: HTMLElement
let game: Game | undefined

let played: string[] = []

function start(hero?: HeroId, settings = new SettingsStore(null)): Game {
  played = []
  const sounds = { load: () => {}, play: (id: string) => void played.push(id) }
  game = new RaidGame(container, { room: demoRoom(), hero, settings, sounds, seed: () => 5, exitLabel: 'Retour', onExit: () => {} })
  return game
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  container = document.createElement('div')
  document.body.append(container)
})
afterEach(() => {
  game?.dispose()
  game = undefined
  container.remove()
  vi.unstubAllGlobals()
})

const text = (selector: string) => container.querySelector(selector)?.textContent

describe('RaidGame : héros', () => {
  test('sans héros demandé, l’épéiste', () => {
    expect(inner(start()).session.state.heroId).toBe('sword')
    expect(inner(game!).session.replay().hero).toBe('sword')
  })

  test.each(['sword', 'archer', 'mage'] as const)('le raid se joue avec %s : simulation, barre de vie, replay et compétences', (hero) => {
    const g = start(hero)
    expect(inner(g).session.state.heroId).toBe(hero)
    expect(inner(g).session.state.hero.hp).toBe(HEROES[hero].maxHp)
    expect(inner(g).session.replay().hero).toBe(hero)
    // la barre de vie est réglée sur la classe jouée : on la rafraîchit par une image
    inner(g).frame(inner(g).last + 16)
    expect(text('.hp-text')).toBe(`${HEROES[hero].maxHp} / ${HEROES[hero].maxHp}`)
  })

  test('« Rejouer » garde le héros (le serveur refuserait un replay d’une autre classe)', () => {
    const g = start('mage')
    const before = inner(g).session
    ;(container.querySelector('.replay-button') as HTMLButtonElement).click()
    expect(inner(g).session).not.toBe(before)
    expect(inner(g).session.state.heroId).toBe('mage')
    expect(inner(g).session.replay().hero).toBe('mage')
  })
})

describe('RaidGame : aide au départ', () => {
  test('rappelle les commandes sur PC avec les réglages par défaut', () => {
    start()
    const rows = [...container.querySelectorAll('.hint-row')].map((row) => row.textContent)
    expect(text('.hint-title')).toBe('Déplace-toi pour commencer')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toContain('Se déplacer')
    expect(rows[1]).toContain('AttaquerEspace')
    expect(rows[2]).toContain('Compétences123')
  })

  test('indique la touche personnalisée et masque l’aide au premier geste', () => {
    const settings = new SettingsStore(null)
    settings.set({ bindings: { attack: { code: 'KeyF', label: 'F' } } })
    const g = start(undefined, settings)
    expect(text('.hint')).toContain('AttaquerF')
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }))
    inner(g).frame(inner(g).last + 16)
    expect(container.querySelector('.hint')?.hasAttribute('hidden')).toBe(true)
  })

  test('la tuile Espace déclenche l’attaque à la souris', () => {
    const g = start()
    const tile = container.querySelector<HTMLButtonElement>('.raid-attack-tile')!
    expect(tile.querySelector('kbd')?.textContent).toBe('Espace')
    for (const type of ['pointerdown', 'pointerup']) {
      tile.dispatchEvent(new MouseEvent(type, { cancelable: true }))
    }
    inner(g).frame(inner(g).last + 100)
    inner(g).frame(inner(g).last + 100)
    expect(inner(g).session.state.hero.attackCooldown).toBeGreaterThan(0)
  })

  test('garde une consigne adaptée au tactile', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }))
    start()
    expect(text('.hint')).toBe('Déplace-toi pour commencer')
  })
})

describe('RaidGame : effets', () => {
  type Internals = { freezeMs: number; showSettlement: (s: unknown) => void; countLoot: (ms: number) => void }
  const internals = (g: Game) => g as unknown as Internals
  const settlement = { loot: 200, wood: 3, stone: 3, attackerDelta: 25, attackerTrophies: 125, xp: { hero: 'sword' as const, gained: 0, total: 0, levelBefore: 1, level: 1 } }
  const shown = () => text('.verdict-settlement-text')

  test('pendant un arrêt sur image, la simulation attend, puis reprend', () => {
    const g = start('sword')
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }))
    inner(g).frame(inner(g).last + 100)
    const tick = inner(g).session.state.tick
    internals(g).freezeMs = 80
    inner(g).frame(inner(g).last + 50)
    inner(g).frame(inner(g).last + 40)
    expect(inner(g).session.state.tick).toBe(tick)
    inner(g).frame(inner(g).last + 100)
    expect(inner(g).session.state.tick).toBeGreaterThan(tick)
  })

  test('le butin se compte jusqu’à sa vraie valeur', () => {
    const g = start()
    internals(g).showSettlement(settlement)
    expect(shown()).toContain('+1 or')
    internals(g).countLoot(LOOT_COUNT_DELAY_MS + LOOT_COUNT_MS / 2)
    expect(shown()).toContain('+100 or')
    internals(g).countLoot(1000)
    expect(shown()).toBe('Butin : +200 or · +3 bois · +3 pierre · Trophées : +25 (125 au total)')
  })

  test('sans butin, le résultat s’affiche tout de suite', () => {
    const g = start()
    internals(g).showSettlement({ ...settlement, loot: 0, wood: 0, stone: 0 })
    expect(shown()).toContain('Aucun butin')
  })
})

describe('RaidGame : son', () => {
  test('une compétence jouée s’entend, une seule fois', () => {
    const g = start('sword')
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit2' }))
    inner(g).frame(inner(g).last + 100)
    expect(played.filter((id) => id === 'guard')).toHaveLength(1)
  })
})

describe('RaidGame : compétences', () => {
  const frameAfter = (g: Game, ms: number) => inner(g).frame(inner(g).last + ms)
  const tapKey = (code: string) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code }))
  }

  test('un appui de touche plus court qu’une image est quand même pris en compte, une seule fois', () => {
    const g = start('sword')
    tapKey('Digit2') // garde : jamais maintenue le temps d'une image
    frameAfter(g, 100)
    const guard = HEROES.sword.skills[1]
    expect(inner(g).session.state.hero.skillCooldowns[1]).toBeGreaterThan(0)
    expect(inner(g).session.state.hero.skillCooldowns[1]).toBeLessThanOrEqual(guard.cooldown)
    expect(inner(g).session.state.hero.fxTick).toBeGreaterThanOrEqual(0)
    // pas relancée par la suite : l'appui a été consommé
    const cooldown = inner(g).session.state.hero.skillCooldowns[1]!
    frameAfter(g, 100)
    expect(inner(g).session.state.hero.skillCooldowns[1]).toBeLessThan(cooldown)
  })

  test('un toucher bref sur le bouton d’une compétence est pris en compte', () => {
    const g = start('sword')
    const button = container.querySelector('.skill-button[data-skill="2"]') as HTMLElement
    for (const type of ['pointerdown', 'pointerup']) {
      const event = new Event(type, { bubbles: true, cancelable: true }) as Event & { pointerId: number }
      event.pointerId = 1
      button.dispatchEvent(event)
    }
    frameAfter(g, 100)
    expect(inner(g).session.state.hero.skillCooldowns[1]).toBeGreaterThan(0)
  })

  test('une compétence suffit à démarrer le raid (premier geste), et elle est rejouée dans le replay', () => {
    const g = start('sword')
    expect(inner(g).session.state.tick).toBe(0)
    tapKey('Digit2')
    frameAfter(g, 100)
    expect(inner(g).session.state.tick).toBeGreaterThan(0)
    expect(inner(g).session.replay().inputs.some((c) => c.skill === 2)).toBe(true)
  })

  test('sans geste, rien ne démarre', () => {
    const g = start('sword')
    frameAfter(g, 500)
    expect(inner(g).session.state.tick).toBe(0)
  })

  test('la barre des compétences est montée, suit les recharges et disparaît avec le jeu', () => {
    const g = start('mage')
    expect(container.querySelectorAll('.skill-button[data-skill]')).toHaveLength(3)
    g.dispose()
    expect(container.querySelector('.skills')).toBeNull()
    game = undefined
  })
})

describe('RaidGame : caméra et brouillard', () => {
  test('le brouillard est monté sous l’interface et retiré avec le jeu', () => {
    const g = start()
    expect(container.querySelectorAll('.fog-of-war')).toHaveLength(1)
    const order = [...container.children].map((c) => c.className)
    expect(order.indexOf('fog-of-war')).toBeLessThan(order.indexOf('hud'))
    g.dispose()
    expect(container.querySelector('.fog-of-war')).toBeNull()
  })

  test('la caméra suit le héros : elle bouge avec lui, à décalage constant', () => {
    const g = start()
    const cam = g as unknown as { camera: import('three').PerspectiveCamera; refs: { hero: { position: { x: number } } } }
    inner(g).frame(inner(g).last + 16)
    const before = { x: cam.camera.position.x, heroX: cam.refs.hero.position.x }
    inner(g).session.state.hero.x += 3000
    inner(g).session.prevHero.x += 3000
    inner(g).frame(inner(g).last + 16)
    expect(cam.camera.position.x - before.x).toBeCloseTo(3, 1)
    expect(cam.refs.hero.position.x - before.heroX).toBeCloseTo(3, 1)
  })
})
