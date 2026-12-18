import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { DEFAULT_HERO, demoRoom, runRaid } from '@pylfaur/sim'
import { forgetHeroes, loadHero } from '../../client/src/scene/hero-models.ts'
import type { SceneRefs } from '../../client/src/scene/room-scene.ts'
import { readModel } from './glb.ts'
import { fitCamera, fitOverviewCamera, floorBounds } from '../../client/src/scene/camera.ts'
import type { RaidReplay } from '../../client/src/replay-api.ts'
import { scriptedWin } from '../sim/scripts.ts'

// Pas de WebGL en jsdom : on remplace seulement le moteur de rendu, et on garde la caméra qu'on lui donne.
const rendered: { camera?: import('three').PerspectiveCamera } = {}
vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>()
  class FakeRenderer {
    domElement = document.createElement('canvas')
    setPixelRatio() {}
    setSize() {}
    autoClear = true
    clear() {}
    render(_scene: unknown, camera: import('three').PerspectiveCamera) {
      rendered.camera = camera
    }
    dispose() {}
    forceContextLoss() {}
  }
  return { ...actual, WebGLRenderer: FakeRenderer }
})

const { ReplayViewer, replayOutcome, replayTitle } = await import('../../client/src/game/replay-viewer.ts')

const room = demoRoom()
const replay = scriptedWin(3)
const result = runRaid(room, replay)
const raid = (extra: Partial<RaidReplay> = {}): RaidReplay => ({
  raidId: 'r1', role: 'attacker', attacker: 'Bob', target: 'Alice', plan: { version: 1, rows: [] }, replay, result, at: '2026-12-13T12:00:00.000Z', ...extra,
})

let stage: HTMLElement
let bar: HTMLElement
let viewer: InstanceType<typeof ReplayViewer> | undefined
let frames: FrameRequestCallback[]
let now: number

function start(extra: Partial<RaidReplay> = {}) {
  viewer = new ReplayViewer(stage, bar, { room, raid: raid(extra) })
  return viewer
}
// Fait passer `count` images de 100 ms.
function play(count: number) {
  for (let i = 0; i < count; i++) frames.shift()?.((now += 100))
}
const get = <T extends HTMLElement = HTMLButtonElement>(selector: string) => document.querySelector(selector) as T
const tickOf = () => Number(get<HTMLInputElement>('.replay-range').value)

beforeEach(() => {
  frames = []
  now = performance.now()
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
  vi.stubGlobal('cancelAnimationFrame', () => (frames = []))
  stage = document.createElement('div')
  bar = document.createElement('div')
  document.body.append(stage, bar)
})
afterEach(() => {
  viewer?.dispose()
  viewer = undefined
  stage.remove()
  bar.remove()
  vi.unstubAllGlobals()
})

describe('ReplayViewer', () => {
  test('lit le raid tout seul, HUD compris, et annonce l’issue à la fin', () => {
    start()
    expect(get('.replay-title').textContent).toBe('Ton raid contre Alice')
    expect(get('.replay-result').hidden).toBe(true)
    play(3)
    expect(tickOf()).toBeGreaterThan(0)
    play(200)
    expect(tickOf()).toBe(result.ticks)
    expect(get('.replay-result').textContent).toBe('Trésor atteint')
    expect(get('.hp-text').textContent).toContain(`${result.hp} /`)
    // Pas de commandes de jeu pendant un visionnage.
    expect(document.querySelector('.skills, .touch-controls')).toBeNull()
  })

  test('les commandes pilotent la lecture', () => {
    start()
    play(5)
    get('.replay-play').click()
    const tick = tickOf()
    play(5)
    expect(tickOf()).toBe(tick)
    get('.replay-restart').click()
    play(1)
    expect(tickOf()).toBeLessThan(tick)
  })

  test('l’attaquant ne peut pas voir tout le château', () => {
    start()
    expect(document.querySelector('.replay-camera')).toBeNull()
    expect(get<HTMLElement>('.fog-of-war').hidden).toBe(false)
  })

  test('le défenseur passe en vue d’ensemble : caméra plus haute, sans brouillard, puis revient', () => {
    start({ role: 'defender' })
    play(1)
    const close = rendered.camera!.position.y
    get('.replay-camera').click()
    play(1)
    expect(rendered.camera!.position.y).toBeGreaterThan(close)
    expect(get<HTMLElement>('.fog-of-war').hidden).toBe(true)
    get('.replay-camera').click()
    play(1)
    expect(rendered.camera!.position.y).toBeCloseTo(close)
    expect(get<HTMLElement>('.fog-of-war').hidden).toBe(false)
  })

  test('un résultat différent de celui enregistré est signalé', () => {
    start({ result: { ...result, hash: result.hash + 1 } })
    play(200)
    expect(get('.replay-result').textContent).toContain('recharge la page')
  })

  test('le héros animé suit la lecture : il bouge en lecture, se fige en pause', async () => {
    await loadHero(replay.hero ?? DEFAULT_HERO, readModel)
    start()
    const refs = (viewer as unknown as { refs: SceneRefs }).refs
    expect(refs.heroView).not.toBeNull()
    expect(refs.heroBody).toBeNull()
    const hand = () => {
      refs.hero.updateMatrixWorld(true)
      return refs.hero.getObjectByName('hand_r')!.getWorldPosition(new Vector3()).sub(refs.hero.position)
    }
    play(5)
    get('.replay-play').click()
    play(1)
    const paused = hand()
    play(5)
    expect(hand().distanceTo(paused)).toBe(0)
    get('.replay-play').click()
    play(3)
    expect(hand().distanceTo(paused)).toBeGreaterThan(0)
    forgetHeroes()
  })

  test('dispose retire tout et arrête la boucle', () => {
    start().dispose()
    expect(stage.children).toHaveLength(0)
    expect(bar.children).toHaveLength(0)
    expect(frames).toHaveLength(0)
  })
})

describe('textes du replay', () => {
  test('le titre et l’issue se lisent du point de vue de celui qui regarde', () => {
    expect(replayTitle(raid({ role: 'defender' }))).toBe('Raid de Bob contre ton château')
    expect(replayOutcome('defender', 'won')).toEqual({ text: 'Ton trésor a été pillé', tone: 'bad' })
    expect(replayOutcome('defender', 'dead')).toEqual({ text: 'L’attaquant est tombé', tone: 'good' })
    expect(replayOutcome('defender', 'timeout').tone).toBe('good')
    expect(replayOutcome('attacker', 'dead')).toEqual({ text: 'Ton héros est tombé', tone: 'bad' })
    expect(replayOutcome('attacker', 'timeout')).toEqual({ text: 'Temps écoulé', tone: 'bad' })
  })
})

describe('cadrage de la vue d’ensemble', () => {
  // Grille de 6 × 5 dont seul un coin est ouvert.
  const walls = Array.from({ length: 30 }, (_, i) => ![7, 8, 13, 14].includes(i))

  test('seules les salles comptent, avec leur mur d’enceinte', () => {
    expect(floorBounds({ width: 6, height: 5, walls })).toEqual({ x: 0, y: 0, width: 4, height: 4 })
  })

  test('sans aucun sol, on garde toute la grille', () => {
    expect(floorBounds({ width: 6, height: 5, walls: walls.map(() => true) })).toEqual({ x: 0, y: 0, width: 6, height: 5 })
  })

  test('la caméra est plus proche que pour la grille entière, et les salles restent à l’écran', () => {
    const big = { width: 33, height: 19, walls: Array.from({ length: 33 * 19 }, (_, i) => !(i % 33 >= 23 && i % 33 <= 30 && Math.floor(i / 33) >= 13 && Math.floor(i / 33) <= 17)) }
    const close = new PerspectiveCamera(40, 1.6, 0.1, 500)
    const whole = new PerspectiveCamera(40, 1.6, 0.1, 500)
    fitOverviewCamera(close, big, 1.6)
    fitCamera(whole, big, 1.6)
    expect(close.position.y).toBeLessThan(whole.position.y)
    for (const [x, z] of [[23, 13], [31, 13], [23, 18], [31, 18]] as const) {
      const p = new Vector3(x, 0, z).project(close)
      expect(Math.abs(p.x)).toBeLessThanOrEqual(0.93)
      expect(Math.abs(p.y)).toBeLessThanOrEqual(0.93)
    }
  })
})
