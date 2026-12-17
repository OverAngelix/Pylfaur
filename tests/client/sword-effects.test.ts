import { afterEach, describe, expect, test } from 'vitest'
import { PerspectiveCamera } from 'three'
import { createRaid, parseRoom } from '@pylfaur/sim'
import type { Ally } from '@pylfaur/sim'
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
  const state = createRaid(room, 1, 'sword')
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
const allies = (s: Setup) => s.refs.scene.children.filter((o) => o.name === 'fx-ally')
const shown = (s: Setup) => allies(s).filter((o) => o.visible).length
const ally = (x: number, ticks = 200): Ally => ({ x, y: 1500, ticks, cooldown: 0, power: 1, percent: 0, blast: 0, speed: 0, heal: 0 })

describe('compétences de l’épéiste : rendu', () => {
  const SKILLS = ['quake', 'deathblow', 'secondwind', 'bloodlust', 'fury', 'divine'] as const

  test.each(SKILLS)('%s : un effet, un son, une icône et un texte', (kind) => {
    const s = setup()
    s.effects.handle([event(kind)], s.state)
    run(s, 100)
    expect(s.effects.activeParticles, kind).toBeGreaterThan(0)
    expect(Object.keys(SOUNDS), kind).toContain(kind)
    const info = skillInfo('sword', kind)!
    expect(info.description.length, kind).toBeGreaterThan(10)
    expect(Object.keys(ICONS)).toContain(info.icon)
  })

  test('avec « Animations réduites », rien de fort : pas de particules', () => {
    const s = setup(true)
    s.effects.handle([event('quake')], s.state)
    run(s, 100)
    expect(s.effects.activeParticles).toBe(0)
  })
})

describe('Éveil des sentinelles : les alliés', () => {
  test('un allié de la simulation est dessiné à sa place, puis disparaît avec lui', () => {
    const s = setup()
    expect(allies(s)).toHaveLength(6)
    expect(shown(s)).toBe(0)
    s.effects.handle([], s.state)
    s.state.allies.push(ally(3500), ally(4500))
    run(s, 40)
    expect(shown(s)).toBe(2)
    const first = allies(s).find((o) => o.visible)!
    expect(first.position.x).toBeCloseTo(3.5, 1)
    s.state.allies.length = 0
    run(s, 40)
    expect(shown(s)).toBe(0)
  })

  test('le rendu se libère proprement', () => {
    const s = setup()
    s.effects.dispose()
    effects = undefined
    expect(allies(s)).toHaveLength(0)
  })
})
