// La Sentinelle de l'Éveil des sentinelles, avec le vrai fichier (sans navigateur ni WebGL).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Scene } from 'three'
import { beforeAll, describe, expect, test } from 'vitest'
import { TICK_RATE, UNIT } from '@pylfaur/sim'
import type { Ally } from '@pylfaur/sim'
import { AllyFigure, allyClip, allyDepth } from '../../client/src/scene/ally-view.ts'
import { loadModelSet } from '../../client/src/scene/game-models.ts'
import type { ModelSet } from '../../client/src/scene/game-models.ts'
import { SwordEffects } from '../../client/src/scene/sword-effects.ts'

const fromDisk = async (url: string): Promise<ArrayBuffer> => {
  const bytes = readFileSync(join(__dirname, '../../client/public', url))
  const data = new ArrayBuffer(bytes.length)
  new Uint8Array(data).set(bytes)
  return data
}

let models: ModelSet
beforeAll(async () => {
  models = await loadModelSet(fromDisk)
})

const ally = (extra: Partial<Ally> = {}): Ally => ({ x: 2500, y: 1500, ticks: 200, cooldown: 0, power: 1, percent: 0, blast: 0, speed: 0, heal: 0, ...extra })

describe('Sentinelle', () => {
  test('son modèle a ses trois gestes et un halo', () => {
    const model = models['ally-sentinel']
    expect(model.clips.map((c) => c.name).sort()).toEqual(['attack', 'idle', 'move'])
    expect(model.root.getObjectByName('halo')).toBeDefined()
  })

  test('geste choisi : coup, marche, attente', () => {
    expect(allyClip(true, true)).toBe('attack')
    expect(allyClip(false, true)).toBe('move')
    expect(allyClip(false, false)).toBe('idle')
  })

  test('elle surgit du sol et s’y enfonce à la fin', () => {
    expect(allyDepth(0, 200)).toBeLessThan(-0.2)
    expect(allyDepth(1, 200)).toBeCloseTo(0)
    expect(allyDepth(1, TICK_RATE * 0.25)).toBeLessThan(allyDepth(1, TICK_RATE))
    expect(allyDepth(1, 1)).toBeLessThan(-0.3)
  })

  test('elle attend, marche vers son but, puis frappe en se tournant vers le gardien', () => {
    const figure = new AllyFigure(models['ally-sentinel'])
    figure.show(ally(), null, 0.016)
    expect(figure.clip).toBe('idle')
    expect(figure.anchor.position.x).toBeCloseTo(2.5)

    figure.show(ally({ x: 2800 }), null, 0.016)
    expect(figure.clip).toBe('move')
    expect(figure.facing).toBeGreaterThan(0)
    for (let i = 0; i < 40; i++) figure.show(ally({ x: 2800 }), null, 0.016)
    expect(figure.anchor.position.x).toBeCloseTo(2.8, 1)
    expect(figure.clip).toBe('idle')

    // Un coup : sa recharge repart de son maximum ; il faut un gardien au sud-ouest pour qu’elle s’y tourne.
    figure.show(ally({ x: 2800, cooldown: 24 }), { x: 2800 - UNIT, y: 1500 }, 0.016)
    expect(figure.clip).toBe('attack')
    for (let i = 0; i < 20; i++) figure.show(ally({ x: 2800, cooldown: 24 - i }), { x: 2800 - UNIT, y: 1500 }, 0.016)
    expect(Math.abs(figure.facing)).toBeGreaterThan(1.2)
    figure.dispose()
  })

  test('un second coup relance le geste', () => {
    const figure = new AllyFigure(models['ally-sentinel'])
    figure.show(ally(), null, 0.016)
    figure.show(ally({ cooldown: 24 }), null, 0.016)
    for (let i = 0; i < 40; i++) figure.show(ally({ cooldown: 0 }), null, 0.016)
    expect(figure.clip).toBe('idle')
    figure.show(ally({ cooldown: 24 }), null, 0.016)
    expect(figure.clip).toBe('attack')
  })

  test('dans la scène : une figure par allié, cachée sans allié', () => {
    const scene = new Scene()
    const effects = new SwordEffects(scene, models)
    const shown = () => scene.children.filter((o) => o.name === 'fx-ally' && o.visible).length
    effects.update(16)
    effects.syncAllies([ally(), ally({ x: 3200 })])
    expect(shown()).toBe(2)
    effects.syncAllies([])
    expect(shown()).toBe(0)
    effects.dispose()
    expect(scene.children).toHaveLength(0)
  })
})
