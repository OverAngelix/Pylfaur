import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { demoRoom, runRaid } from '@castle-raid/sim'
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

  test('raid figé par la barricade : toute modification du comportement de la simulation fait échouer ce test', () => {
    expect(runRaid(demoRoom(), scriptedWin(1))).toEqual({ status: 'won', ticks: 114, hp: 100, hash: 1145914495 })
  })

  test('raid figé par le piège : la graine décide si le piège touche', () => {
    expect(runRaid(demoRoom(), scriptedTrapRoute(0))).toEqual({ status: 'won', ticks: 127, hp: 100, hash: 2978975118 })
    expect(runRaid(demoRoom(), scriptedTrapRoute(1))).toEqual({ status: 'won', ticks: 127, hp: 90, hash: 1242025950 })
  })
})
