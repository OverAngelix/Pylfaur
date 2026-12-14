// @vitest-environment node
// Contrôle les fichiers enregistrés : Blender n'est pas nécessaire pour lancer les tests.
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { ANCHORS_FILE, BACKDROP_DIR, generateBackdrop } from '../../engine/tools/models/backdrop.ts'
import { BACKDROP_ART } from '../../client/src/scene/menu-backdrop.ts'

describe('fichiers du décor', () => {
  test.each(['wide', 'tall'] as const)('%s : image WebP aux dimensions annoncées par les repères, assez légère', (variant) => {
    const file = join(BACKDROP_DIR, `citadel-${variant}.webp`)
    const bytes = readFileSync(file)
    expect(bytes.toString('ascii', 0, 4)).toBe('RIFF')
    expect(bytes.toString('ascii', 8, 12)).toBe('WEBP')
    expect(statSync(file).size).toBeLessThan(400_000)
    const anchors = JSON.parse(readFileSync(ANCHORS_FILE, 'utf8')) as Record<string, { width: number; height: number }>
    expect(anchors[variant]).toMatchObject({ width: BACKDROP_ART[variant].width, height: BACKDROP_ART[variant].height })
  })

  test('les polices du thème et leurs licences sont dans le jeu', () => {
    const fonts = join(BACKDROP_DIR, '..', 'fonts')
    for (const f of ['cinzel.woff2', 'chakra-petch-500.woff2', 'chakra-petch-700.woff2', 'OFL-cinzel.txt', 'OFL-chakra-petch.txt']) {
      expect(existsSync(join(fonts, f)), f).toBe(true)
    }
    expect(readFileSync(join(fonts, 'cinzel.woff2')).toString('ascii', 0, 4)).toBe('wOF2')
  })
})

describe('thème', () => {
  const css = readFileSync(join(BACKDROP_DIR, '..', '..', 'src', 'theme.css'), 'utf8')

  test('chaque police déclarée existe dans le jeu', () => {
    const urls = [...css.matchAll(/url\('(\/fonts\/[^']+)'\)/g)].map((m) => m[1]!)
    expect(urls.length).toBeGreaterThanOrEqual(3)
    for (const url of urls) expect(existsSync(join(BACKDROP_DIR, '..', url)), url).toBe(true)
  })

  test('chaque police est préchargée par la page d’accueil', () => {
    const html = readFileSync(join(BACKDROP_DIR, '..', '..', 'index.html'), 'utf8')
    for (const f of ['cinzel.woff2', 'chakra-petch-500.woff2', 'chakra-petch-700.woff2']) expect(html).toContain(`/fonts/${f}`)
  })
})

describe('generateBackdrop', () => {
  const dirs: string[] = []
  afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })))
  const temp = () => { const d = mkdtempSync(join(tmpdir(), 'backdrop-')); dirs.push(d); return d }

  test('fabrique le décor quand il manque, avec la qualité normale', () => {
    const run = vi.fn()
    const directory = temp()
    expect(generateBackdrop([], directory, join(directory, 'anchors.json'), run)).toBe(true)
    expect(run).toHaveBeenCalledWith(directory, join(directory, 'anchors.json'), 64)
  })

  test('ne touche à rien quand tout est là, sauf avec --force', () => {
    const run = vi.fn()
    expect(generateBackdrop([], BACKDROP_DIR, ANCHORS_FILE, run)).toBe(false)
    expect(run).not.toHaveBeenCalled()
    expect(generateBackdrop(['--force'], BACKDROP_DIR, ANCHORS_FILE, run)).toBe(true)
    expect(run).toHaveBeenCalledTimes(1)
  })

  test('--draft refait vite, en qualité réduite', () => {
    const run = vi.fn()
    generateBackdrop(['--draft'], BACKDROP_DIR, ANCHORS_FILE, run)
    expect(run.mock.calls[0]![2]).toBeLessThan(64)
  })
})
