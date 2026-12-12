import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { HERO_IDS, demoRoom, runRaid } from '@burgle-burg/sim'
import { scriptedTrapRoute, scriptedWin } from './scripts.ts'

const SRC = join(import.meta.dirname, '../../packages/sim/src')

describe('déterminisme du paquet sim', () => {
  test('aucune API non déterministe dans les sources', () => {
    const forbidden = /Math\.(random|sqrt|sin|cos|tan|atan2?|pow|exp|log)\b|Date\.now|new Date|performance\.now/
    for (const file of readdirSync(SRC).filter((f) => f.endsWith('.ts'))) {
      const code = readFileSync(join(SRC, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(code, file).not.toMatch(forbidden)
    }
  })

  test('raid figé par la barricade (épéiste) : toute modification du comportement de la simulation fait échouer ce test', () => {
    expect(runRaid(demoRoom(), scriptedWin(1))).toEqual({ status: 'won', ticks: 120, hp: 120, hash: 1191629283 })
  })

  // Résultats figés du mage (vitesse 130, 115 points de vie depuis 4g-2 ; 100 avant). Seuls les points de vie ont changé : ticks identiques.
  test('raid figé par le piège (mage) : la graine décide si le piège touche, résultats identiques à ceux d’avant les héros', () => {
    expect(runRaid(demoRoom(), scriptedTrapRoute(0, 'mage'))).toEqual({ status: 'won', ticks: 127, hp: 115, hash: 2697288265 })
    expect(runRaid(demoRoom(), scriptedTrapRoute(1, 'mage'))).toEqual({ status: 'won', ticks: 127, hp: 105, hash: 757478237 })
  })

  test.each(HERO_IDS)('chaque héros (%s) rejoue exactement le même raid, plusieurs fois', (hero) => {
    const first = runRaid(demoRoom(), scriptedTrapRoute(3, hero))
    for (let i = 0; i < 3; i++) expect(runRaid(demoRoom(), scriptedTrapRoute(3, hero))).toEqual(first)
  })
})
