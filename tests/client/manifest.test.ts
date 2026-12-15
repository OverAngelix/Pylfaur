import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

const clientDir = resolve(import.meta.dirname, '../../client')
const manifest = JSON.parse(readFileSync(resolve(clientDir, 'public/manifest.webmanifest'), 'utf8'))
const indexHtml = readFileSync(resolve(clientDir, 'index.html'), 'utf8')

describe('manifest de l\'application', () => {
  test('champs requis pour être installable', () => {
    expect(manifest.name).toBe('Pylfaur')
    expect(manifest.short_name).toBeTruthy()
    expect(manifest.start_url).toBe('/')
    expect(['standalone', 'fullscreen', 'minimal-ui']).toContain(manifest.display)
    expect(manifest.lang).toBe('fr')
  })

  test('couleurs au format hexadécimal, alignées sur la balise theme-color', () => {
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(indexHtml).toContain(`<meta name="theme-color" content="${manifest.theme_color}"`)
  })

  test('icônes 192 et 512 px, dont une « maskable », toutes présentes sur disque', () => {
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes)
    expect(sizes).toContain('192x192')
    expect(sizes).toContain('512x512')
    expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
    for (const icon of manifest.icons) {
      expect(existsSync(resolve(clientDir, 'public', icon.src.slice(1))), icon.src).toBe(true)
    }
  })

  test('index.html référence le manifest et les icônes', () => {
    expect(indexHtml).toContain('<link rel="manifest" href="/manifest.webmanifest"')
    expect(indexHtml).toContain('rel="apple-touch-icon"')
    expect(indexHtml).toContain('rel="icon"')
  })

  test('chaque PNG a la taille annoncée', () => {
    for (const icon of manifest.icons as { src: string; sizes: string; type: string }[]) {
      if (icon.type !== 'image/png') continue
      const bytes = readFileSync(resolve(clientDir, 'public', icon.src.slice(1)))
      expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`, icon.src).toBe(icon.sizes)
    }
  })

  test('l’icône est à la nuit de la citadelle, plus au ciel bleu', () => {
    const svg = readFileSync(resolve(clientDir, 'public/icon.svg'), 'utf8')
    expect(svg).toContain('#05070f')
    expect(svg).not.toContain('#4aa6f0')
  })
})

