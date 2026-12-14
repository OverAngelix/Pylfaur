// @vitest-environment node
// Contrôle les fichiers enregistrés : Blender n'est pas nécessaire pour lancer les tests.
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { HERO_IDS } from '@pylfaur/sim'
import { PORTRAITS_DIR, PORTRAIT_HEROES, generatePortraits } from '../../engine/tools/models/portraits.ts'

describe('portraits des héros', () => {
  test('un portrait par héros du jeu', () => {
    expect([...PORTRAIT_HEROES].sort()).toEqual([...HERO_IDS].sort())
  })

  test.each(PORTRAIT_HEROES)('%s : image WebP avec transparence, assez légère', (hero) => {
    const file = join(PORTRAITS_DIR, `${hero}.webp`)
    const bytes = readFileSync(file)
    expect(bytes.toString('ascii', 0, 4)).toBe('RIFF')
    expect(bytes.toString('ascii', 8, 12)).toBe('WEBP')
    expect(bytes.includes(Buffer.from('ALPH')) || bytes.toString('ascii', 12, 16) === 'VP8X').toBe(true)
    expect(statSync(file).size).toBeLessThan(150_000)
  })
})

describe('generatePortraits', () => {
  const dirs: string[] = []
  afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })))
  const temp = () => { const d = mkdtempSync(join(tmpdir(), 'portraits-')); dirs.push(d); return d }

  test('fabrique ceux qui manquent, avec la qualité normale', () => {
    const run = vi.fn()
    const out = temp()
    expect(generatePortraits([], out, 'models', run)).toEqual(['sword', 'archer', 'mage'])
    expect(run).toHaveBeenCalledWith('models', out, 64, ['sword', 'archer', 'mage'])
  })

  test('ne touche à rien quand tout est là', () => {
    const run = vi.fn()
    expect(generatePortraits([], PORTRAITS_DIR, 'models', run)).toEqual([])
    expect(run).not.toHaveBeenCalled()
  })

  test('un héros nommé est refait, les autres non', () => {
    const run = vi.fn()
    expect(generatePortraits(['mage'], PORTRAITS_DIR, 'models', run)).toEqual(['mage'])
    expect(run.mock.calls[0]![3]).toEqual(['mage'])
  })

  test('--all les refait tous, --draft refait vite', () => {
    const run = vi.fn()
    generatePortraits(['--all'], PORTRAITS_DIR, 'models', run)
    expect(run.mock.calls[0]![3]).toHaveLength(3)
    generatePortraits(['--draft'], PORTRAITS_DIR, 'models', run)
    expect(run.mock.calls[1]![2]).toBeLessThan(64)
    expect(run.mock.calls[1]![3]).toHaveLength(3)
  })

  test('un héros inconnu est refusé avec la liste des héros connus', () => {
    expect(() => generatePortraits(['dragon'], temp(), 'models', vi.fn())).toThrow(/Héros inconnu : dragon.*sword, archer, mage/)
  })
})
