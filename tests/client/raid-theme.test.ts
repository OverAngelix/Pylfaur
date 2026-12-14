// @vitest-environment node
// Contrôle les feuilles de style du raid et du replay : thème citadelle, sans reste de parchemin, et sans le défaut de l'écu rogné.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

const read = (name: string) => readFileSync(join(process.cwd(), 'client/src', name), 'utf8')
const raid = read('raid.css')
const replay = read('replay.css')
const volume = read('volume.css')

// Corps de la règle dont le sélecteur est exactement celui donné.
function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`)
  expect(start, selector).toBeGreaterThanOrEqual(0)
  return css.slice(start, css.indexOf('}', start))
}

describe('raid.css et replay.css', () => {
  test.each([['raid.css', raid], ['replay.css', replay]])('%s ne garde aucune couleur ni variable du parchemin', (_, css) => {
    for (const leftover of ['--parchment', '--edge', '--gold', '--blue', 'rgba(255, 248, 230', '#fff8e6', '#fbeed0']) expect(css, leftover).not.toContain(leftover)
  })

  test('les écrans du raid et du replay neutralisent le défilement et le geste vertical de `.themed`', () => {
    const body = rule(raid, '.raid-screen.themed, .replay-screen.themed')
    expect(body).toContain('overflow: hidden')
    expect(body).toContain('touch-action: none')
  })

  test('la carte du verdict ne porte pas de clip-path : son fond est un pseudo-élément, l’écu de l’emblème dépasse', () => {
    expect(rule(raid, '.verdict-card')).not.toContain('clip-path')
    expect(raid).toMatch(/\.verdict-card::before/)
    expect(rule(raid, '.verdict-emblem')).toMatch(/top: -\d+px/)
  })

  test('les plaques du HUD sont pleines : aucun fond translucide', () => {
    const plates = rule(raid, '.hp, .time, .hint, .skill-button, .verdict-card::before')
    expect(plates).toContain('var(--plate-1)')
    expect(plates).not.toMatch(/rgba\([^)]*0\.[0-9]+\)\s*,\s*rgba/)
  })

  test('chaque issue du verdict a son emblème', () => {
    for (const status of ['won', 'dead']) expect(raid).toContain(`.verdict-emblem[data-status='${status}']`)
    for (const status of ['won', 'dead', 'timeout']) expect(raid).toContain(`.verdict-title[data-status='${status}']`)
  })

  test('chaque état de la vérification du serveur a son bandeau', () => {
    for (const kind of ['pending', 'match', 'mismatch']) expect(raid).toContain(`.verdict-verification[data-kind='${kind}']`)
  })

  test('les boutons de vitesse actifs du replay sont distingués', () => {
    expect(replay).toContain("button[aria-pressed='true']")
    expect(replay).toContain('.replay-play')
  })

  test('le bouton d’attaque garde sa zone de toucher de 96 px', () => {
    const body = rule(raid, '.attack-button')
    expect(body).toContain('width: 96px')
    expect(body).toContain('height: 96px')
  })
})

describe('volume.css', () => {
  test('le panneau de volume est une plaque citadelle partout (éditeur, raid, replay)', () => {
    const body = rule(volume, '.volume-panel')
    expect(body).toContain('var(--plate-1)')
    expect(body).not.toContain('255, 248, 230')
  })
})
