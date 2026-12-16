import { afterEach, describe, expect, test } from 'vitest'
import { PerspectiveCamera } from 'three'
import { createRaid, parseRoom } from '@pylfaur/sim'
import type { RaidEvent, RaidEventKind } from '../../client/src/game/raid-events.ts'
import { RaidEffects } from '../../client/src/scene/effects.ts'
import { buildRoomScene, updateRoomScene } from '../../client/src/scene/room-scene.ts'
import { SOUNDS } from '../../client/src/audio/sound-manifest.ts'
import { skillInfo } from '../../client/src/hero-info.ts'
import { ICONS } from '../../client/src/ui/icons.ts'

const room = parseRoom(['###########', '#S.1..1..T#', '###########'])
let container: HTMLElement
let effects: RaidEffects | undefined

function setup(reduced = false) {
  const state = createRaid(room, 1, 'mage')
  state.tick = 10
  const refs = buildRoomScene(room, state.heroId)
  updateRoomScene(refs, state, state.hero, 1)
  container = document.createElement('div')
  document.body.append(container)
  effects = new RaidEffects(container, refs, { reducedMotion: () => reduced, random: () => 0.75 })
  const camera = new PerspectiveCamera(40, 1, 0.1, 100)
  camera.position.set(4, 8, 6)
  camera.lookAt(4, 0, 1.5)
  camera.updateMatrixWorld(true)
  return { effects, refs, state, camera }
}
type Setup = ReturnType<typeof setup>

afterEach(() => {
  effects?.dispose()
  container?.remove()
})

const event = (kind: RaidEventKind): RaidEvent => ({ kind })
const run = (s: Setup, ms: number) => {
  for (let t = 0; t < ms; t += 16) s.effects.update(16, s.camera)
}

describe('compétences du mage : rendu', () => {
  const SKILLS = ['frostnova', 'chainlightning', 'rift', 'dominate', 'sanctuary', 'timebreak'] as const

  test.each(SKILLS)('%s : un effet, un son, une icône et un texte', (kind) => {
    const s = setup()
    // Un gardien déjà sous l'emprise, et une chaîne déjà enregistrée, pour que ces deux effets aient de quoi s'afficher.
    s.state.guardians[0]!.dominateTicks = 100
    s.state.hero.fxPath = [s.state.hero.x, s.state.hero.y, s.state.guardians[0]!.x, s.state.guardians[0]!.y]
    s.effects.handle([event(kind)], s.state)
    run(s, 100)
    expect(s.effects.activeParticles, kind).toBeGreaterThan(0)
    expect(Object.keys(SOUNDS), kind).toContain(kind)
    const info = skillInfo('mage', kind)!
    expect(info.description.length, kind).toBeGreaterThan(10)
    expect(Object.keys(ICONS)).toContain(info.icon)
  })

  test('un gardien sous l’emprise montre un halo violet qui dure', () => {
    const s = setup()
    s.state.guardians[0]!.dominateTicks = 100
    s.effects.handle([], s.state)
    run(s, 400)
    expect(s.effects.activeParticles).toBeGreaterThan(0)
  })

  test('le Flash porte son nouveau nom', () => {
    expect(skillInfo('mage', 'blink')!.name).toBe('Flash')
  })
})
