import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { HERO_IDS, demoRoom, runRaid } from '@castle-raid/sim'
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

  // Le mage a les valeurs de base du prototype (vitesse 130, 100 points de vie) : ces résultats sont ceux d'avant l'arrivée
  // des héros et des compétences. Qu'ils n'aient pas bougé prouve que la mécanique commune n'a pas changé.
  test('raid figé par le piège (mage) : la graine décide si le piège touche, résultats identiques à ceux d’avant les héros', () => {
    expect(runRaid(demoRoom(), scriptedTrapRoute(0, 'mage'))).toEqual({ status: 'won', ticks: 127, hp: 100, hash: 2978975118 })
    expect(runRaid(demoRoom(), scriptedTrapRoute(1, 'mage'))).toEqual({ status: 'won', ticks: 127, hp: 90, hash: 1242025950 })
  })

  test.each(HERO_IDS)('chaque héros (%s) rejoue exactement le même raid, plusieurs fois', (hero) => {
    const first = runRaid(demoRoom(), scriptedTrapRoute(3, hero))
    for (let i = 0; i < 3; i++) expect(runRaid(demoRoom(), scriptedTrapRoute(3, hero))).toEqual(first)
  })
})
