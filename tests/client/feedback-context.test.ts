import { afterEach, describe, expect, test, vi } from 'vitest'
import { CLIENT_VERSION, buildFeedbackContext, currentDevice, describeContext } from '../../client/src/feedback-context.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('buildFeedbackContext', () => {
  test('écran, type d’entrée, taille arrondie, version, niveau et héros', () => {
    expect(buildFeedbackContext({ screen: 'workshop', touch: true, width: 390.4, height: 843.6, level: 3, hero: 'mage' })).toEqual({
      screen: 'workshop', input: 'touch', width: 390, height: 844, version: CLIENT_VERSION, level: 3, hero: 'mage',
    })
  })

  test('souris et clavier ; niveau et héros absents tant qu’on ne les connaît pas', () => {
    const context = buildFeedbackContext({ screen: 'menu', touch: false, width: 1440, height: 900 })
    expect(context).toEqual({ screen: 'menu', input: 'mouse', width: 1440, height: 900, version: CLIENT_VERSION })
    expect('level' in context).toBe(false)
    expect('hero' in context).toBe(false)
  })

  test('la version est celle du client, jamais vide', () => {
    expect(CLIENT_VERSION).toMatch(/^\d+\.\d+\.\d+/)
  })

  test('rien de personnel : seulement ces champs-là', () => {
    const keys = Object.keys(buildFeedbackContext({ screen: 'menu', touch: false, width: 1, height: 1, level: 1, hero: 'sword' })).sort()
    expect(keys).toEqual(['height', 'hero', 'input', 'level', 'screen', 'version', 'width'])
  })
})

describe('currentDevice', () => {
  test('tactile si le pointeur principal est grossier, taille de la fenêtre', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }))
    expect(currentDevice()).toEqual({ touch: true, width: window.innerWidth, height: window.innerHeight })
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    expect(currentDevice().touch).toBe(false)
  })
})

describe('describeContext', () => {
  test('en toutes lettres, avec le nom du héros et de l’écran', () => {
    const lines = describeContext(buildFeedbackContext({ screen: 'workshop', touch: true, width: 390, height: 844, level: 3, hero: 'mage' }))
    expect(lines).toEqual([
      'Écran : atelier',
      'Appareil : tactile, fenêtre de 390 × 844',
      `Version du jeu : ${CLIENT_VERSION}`,
      'Niveau du château : 3',
      'Héros : Mage',
    ])
  })

  test('un contexte partiel (reçu par l’admin) ne décrit que ce qu’il contient', () => {
    expect(describeContext({ screen: 'nouveau-ecran', input: 'mouse' })).toEqual(['Écran : nouveau-ecran', 'Appareil : souris et clavier'])
    expect(describeContext({})).toEqual([])
    expect(describeContext({ hero: 'inconnu' })).toEqual(['Héros : inconnu'])
  })
})
