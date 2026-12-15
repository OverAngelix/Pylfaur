// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { MUSIC, SOUNDS, UI_SOUND_IDS } from '../../client/src/audio/sound-manifest.ts'
import { RAID_EVENT_KINDS } from '../../client/src/game/raid-events.ts'
import { LOOP_SECONDS, MUSIC_SAMPLE_RATE, renderMenuMusic } from '../../engine/tools/sounds/music.ts'
import { BUILDERS, OUTPUT_DIR, generateSounds } from '../../engine/tools/sounds/generate.ts'
import { RECIPES } from '../../engine/tools/sounds/recipes.ts'
import { SAMPLE_RATE, encodeWav, normalize, render } from '../../engine/tools/sounds/synth.ts'

describe('fichiers son', () => {
  test('chaque événement du raid et chaque son de menu a son fichier, et la musique aussi', () => {
    expect(Object.keys(SOUNDS).sort()).toEqual([...RAID_EVENT_KINDS, ...UI_SOUND_IDS].sort())
    for (const { file, volume } of [...Object.values(SOUNDS), MUSIC]) {
      // Seule la présence est vérifiée : un fichier remplacé peut avoir n'importe quel format.
      expect(statSync(join(OUTPUT_DIR, file)).size, file).toBeGreaterThan(500)
      expect(volume).toBeGreaterThan(0)
      expect(volume).toBeLessThanOrEqual(1)
    }
  })
})

describe('synthétiseur', () => {
  test.each(Object.entries(RECIPES))('« %s » : audible, court, sans saturation ni clic final', (_id, layers) => {
    const samples = normalize(render(layers))
    const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0)
    expect(peak).toBeCloseTo(0.9, 2)
    expect(samples.every(Number.isFinite)).toBe(true)
    expect(samples.length / SAMPLE_RATE).toBeLessThan(1.6)
    expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.05)
  })

  test('deux fabrications donnent le même son', () => {
    expect(render(RECIPES.explosion)).toEqual(render(RECIPES.explosion))
  })

  test('WAV : en-tête, mono 16 bits, bonne taille', () => {
    const bytes = encodeWav(new Float32Array([0, 1, -1, 2]))
    const view = new DataView(bytes.buffer)
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('RIFF')
    expect(new TextDecoder().decode(bytes.slice(8, 12))).toBe('WAVE')
    expect([view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true), view.getUint32(40, true)]).toEqual([1, SAMPLE_RATE, 16, 8])
    expect([view.getInt16(46, true), view.getInt16(48, true), view.getInt16(50, true)]).toEqual([32767, -32767, 32767])
  })
})

describe('sons d’interface', () => {
  test.each(UI_SOUND_IDS)('« %s » a sa recette et reste bref', (id) => {
    const seconds = render(RECIPES[id]).length / SAMPLE_RATE
    expect(seconds).toBeGreaterThan(0.04)
    // Les grands moments (raid, gong) peuvent résonner ; les gestes répétés doivent s'éteindre vite.
    expect(seconds).toBeLessThan(['raid', 'upgrade', 'publish', 'descend'].includes(id) ? 1.6 : 0.45)
  })
})

describe('musique des menus', () => {
  const samples = renderMenuMusic()

  test('une boucle de la longueur voulue, audible et sans saturation', () => {
    expect(samples.length).toBe(Math.round(LOOP_SECONDS * MUSIC_SAMPLE_RATE))
    expect(LOOP_SECONDS).toBeGreaterThan(30)
    expect(samples.every(Number.isFinite)).toBe(true)
    expect(samples.some((s) => Math.abs(s) > 0.2)).toBe(true)
  })

  test('reste audible sur un petit haut-parleur : du son au-dessus de 250 Hz, pas seulement des graves', () => {
    const rc = 1 / (2 * Math.PI * 250)
    const k = rc / (rc + 1 / MUSIC_SAMPLE_RATE)
    let previous = 0
    let high = 0
    let energy = 0
    let total = 0
    const full = normalize(samples)
    for (const sample of full) {
      high = k * (high + sample - previous)
      previous = sample
      energy += high * high
      total += sample * sample
    }
    expect(Math.sqrt(energy / total)).toBeGreaterThan(0.3)
  })

  test('la fin rejoint le début sans coupure', () => {
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThan(0.15)
  })
})

describe('commande sounds', () => {
  let directory = ''
  afterEach(() => rmSync(directory, { recursive: true, force: true }))
  const temp = () => (directory = mkdtempSync(join(tmpdir(), 'pylfaur-sons-')))
  const read = (id: string) => readFileSync(join(directory, `${id}.wav`), 'utf8')

  test('crée les manquants sans jamais écraser un fichier remplacé', () => {
    temp()
    writeFileSync(join(directory, 'hurt.wav'), 'mon son')
    const written = generateSounds([], directory)
    expect(written).toHaveLength(Object.keys(BUILDERS).length - 1)
    expect(read('hurt')).toBe('mon son')
    expect(generateSounds([], directory)).toEqual([])
  })

  test('nommer un son ne régénère que lui ; --all écrase tout', () => {
    temp()
    writeFileSync(join(directory, 'hurt.wav'), 'mon son')
    writeFileSync(join(directory, 'swing.wav'), 'autre son')
    expect(generateSounds(['hurt'], directory)).toEqual(['hurt'])
    expect(read('hurt').startsWith('RIFF')).toBe(true)
    expect(read('swing')).toBe('autre son')
    expect(generateSounds(['--all'], directory)).toHaveLength(Object.keys(BUILDERS).length)
    expect(read('swing').startsWith('RIFF')).toBe(true)
  })

  test('un nom inconnu est refusé', () => {
    temp()
    expect(() => generateSounds(['pouet'], directory)).toThrow('Son inconnu : pouet')
  })
})
